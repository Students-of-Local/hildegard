// SPDX-License-Identifier: AGPL-3.0-only

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { createProviders } from './index.mjs';
import { account, payment } from './pages.mjs';

const origin = 'http://127.0.0.1:8080';
const fake = (prefix) => [prefix, 'test', 'fixture'].join('_');
const stripe = {
  publishableKey: fake('pk'),
  secretKey: fake('rk'),
  webhookSecret: ['whsec', 'fixture'].join('_'),
};
const clerk = {
  publishableKey: ['pk', 'test', Buffer.from('demo.clerk.accounts.dev$').toString('base64')].join('_'),
  secretKey: fake('sk'),
};
const sign = (raw) => createHmac('sha256', stripe.webhookSecret).update(raw).digest('hex');

test('owner, raw webhook, retries and durable unique admission', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'inkfield-'));
  let db,
    api,
    session,
    count = 0;
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true });
  });
  const auth = {
    authenticateRequest(req, options) {
      assert.deepEqual(options.authorizedParties, [origin]);
      const userId = req.headers.get('authorization');
      return { isAuthenticated: !!userId, toAuth: () => ({ userId }) };
    },
  };
  const payments = {
    webhooks: {
      constructEvent(raw, signature, secret) {
        if (!Buffer.isBuffer(raw) || secret !== stripe.webhookSecret || signature !== sign(raw))
          throw Error();
        return JSON.parse(raw);
      },
    },
    checkout: {
      sessions: {
        create(params, opts) {
          assert.equal(params.line_items[0].price_data.unit_amount, 8500);
          assert.equal(params.ui_mode, 'elements');
          assert.ok(opts.idempotencyKey);
          session = {
            livemode: false,
            id: 'cs_' + ++count,
            client_secret: 'fixture',
            status: 'open',
            metadata: params.metadata,
            mode: 'payment',
            amount_total: 8500,
            currency: 'usd',
          };
          return session;
        },
        retrieve: () => session,
        expire: (id) => ({ id, status: 'expired' }),
      },
    },
  };
  function restart() {
    db?.close();
    db = new DatabaseSync(join(dir, 'db'));
    db.exec(
      "CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY,owner TEXT,day TEXT); INSERT OR IGNORE INTO bookings VALUES('a','owner','2027-06-12')",
    );
    api = createProviders({ db, origin, clerk, stripe }, { auth, payments });
  }
  restart();
  assert.match(api.csp, /connect-src [^;]*https:\/\/\*\.protect\.clerk\.com:\*/);
  assert.throws(() => createProviders({ db, origin, stripe: { ...stripe, secretKey: 'invalid' } }));
  async function request(url, user = 'owner', body = '', signature, from = origin) {
    const req = Object.assign(Readable.from([Buffer.from(body)]), {
      url,
      method: url.includes('/checkout/') || signature ? 'POST' : 'GET',
      headers: { origin: from, authorization: user, 'stripe-signature': signature },
    });
    const res = {
      writeHead(code) {
        this.code = code;
      },
      end(value) {
        this.body = value;
      },
    };
    assert.equal(await api.handle(req, res, new URL(url, origin)), true);
    return res;
  }
  const start = '/checkout/session?id=a&amount=1';
  assert.equal((await request(start, null)).code, 401);
  assert.equal((await request(start, 'other')).code, 404);
  assert.equal((await request(start, 'owner', '', null, 'https://other.invalid')).code, 403);
  const { sessions } = payments.checkout;
  const create = sessions.create;
  const lost = Promise.withResolvers();
  const started = Promise.withResolvers();
  sessions.create = (_, opts) => {
    started.resolve(opts.idempotencyKey);
    return lost.promise;
  };
  const first = request(start);
  const attempt = await started.promise;
  assert.equal((await request(start)).code, 409);
  lost.reject(Error('lost response'));
  assert.equal((await first).code, 503);
  assert.equal(api.guard('a'), true);
  sessions.create = (params, opts) => {
    assert.equal(opts.idempotencyKey, attempt);
    return create(params, opts);
  };
  assert.equal((await request(start)).code, 200);
  sessions.create = create;
  assert.equal((await request(start)).code, 200);
  assert.equal(count, 1);
  assert.ok(api.guard('a'));
  assert.equal((await request('/checkout/cancel?id=a')).code, 200);
  assert.equal(api.guard('a'), false);
  async function hook(type, paid = false, patch = {}, tamper = false) {
    const raw = JSON.stringify(
      {
        id: 'evt_' + ++event,
        livemode: false,
        type: 'checkout.session.' + type,
        data: { object: { ...session, payment_status: paid ? 'paid' : 'unpaid', ...patch } },
      },
      null,
      2,
    );
    return (await request('/stripe/webhook', null, raw + (tamper ? ' ' : ''), sign(raw))).code;
  }
  let event = 0;
  await request(start);
  db.exec(
    "INSERT INTO bookings VALUES('b','second','2027-06-19'); INSERT INTO orders(booking,attempt,session,state) VALUES('b','another','cs_b','open')",
  );
  const writes = () => db.prepare('SELECT total_changes() AS n').get().n;
  const before = writes();
  assert.equal(await hook('completed', true, {}, true), 400);
  assert.equal(await hook('completed', true, { amount_total: 1 }), 400);
  assert.equal(await hook('completed', true, { currency: 'eur' }), 400);
  assert.equal(await hook('completed', true, { metadata: { booking: 'b' } }), 200);
  assert.equal(await hook('completed', true, { livemode: true }), 400);
  await hook('completed', true, { id: 'cs_1' });
  assert.equal(writes(), before);
  assert.equal(api.paymentState('a'), 'open');
  assert.equal(api.paymentState('b'), 'open');
  session.status = 'complete';
  assert.equal((await request(start)).code, 409);
  assert.equal(api.paymentState('a'), 'pending');
  assert.equal((await request(start)).code, 409);
  await hook('async_payment_failed');
  assert.equal(api.guard('a'), false);
  await request(start);
  await hook('completed');
  assert.equal(api.paymentState('a'), 'pending');
  await hook('async_payment_succeeded', true);
  restart();
  assert.equal(api.paymentState('a'), 'paid');
  await hook('completed', true);
  assert.equal(await hook('completed', true, { id: 'cs_another' }), 200);
  assert.equal(await hook('completed', true, { metadata: { booking: 'b' } }), 200);
  assert.equal(await hook('completed', true, { currency: 'eur' }), 400);
  await hook('async_payment_failed');
  assert.equal(writes(), 0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM orders WHERE state='paid'").get().n, 1);
  assert.equal((await request(start)).code, 409);
  assert.match((await request('/checkout')).body, /Payment confirmed/);
  assert.match((await request('/sign-up')).body, /account.js/);
  assert.equal(createProviders({ db, origin, fallbackIdentity: () => null }).guard('a'), true);
});

test('a stalled Clerk verification cannot authenticate as a guest', async (t) => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const auth = { authenticateRequest: () => new Promise(() => {}) };
  const api = createProviders({ db, origin, clerk, fallbackIdentity: () => 'guest' }, { auth });
  t.mock.method(globalThis, 'setTimeout', (callback, ms) => {
    assert.equal(ms, 10000);
    queueMicrotask(callback);
  });
  await assert.rejects(api.identity({ headers: {}, method: 'GET', url: '/api/booking' }), /timed out/);
});

test('decline leaves a usable payment form', async () => {
  const pay = {},
    cancel = {},
    status = {},
    form = { dataset: { id: 'a' }, querySelectorAll: () => [pay, cancel] };
  const element = () => ({ mount() {} });
  const actions = { confirm: async () => ({ type: 'error', error: { message: 'Declined' } }) };
  const sdk = {
    createContactDetailsElement: element,
    createPaymentElement: element,
    loadActions: async () => ({ type: 'success', actions }),
  };
  runInNewContext(`(${payment})('fixture')`, {
    AbortSignal,
    Stripe: () => ({ initCheckoutElementsSdk: () => sdk }),
    document: { querySelector: (s) => (s === 'form' ? form : status) },
    fetch: async () => Response.json({ clientSecret: 'fixture' }),
  });
  for (let i = 0; i < 2; i++) await form.onsubmit({ preventDefault() {}, currentTarget: form });
  assert.equal(status.textContent, 'Declined');
  assert.equal(pay.disabled, false);
});

test('Clerk actions load and sign-out requires an explicit confirmation', async () => {
  const actions = [];
  let button;
  const target = {
    append: (b) => {
      button = b;
    },
  };
  for (const pathname of ['/sign-up', '/sign-in', '/sign-out']) {
    const scripts = [];
    await runInNewContext(`(${account})('example.invalid','fixture')`, {
      setTimeout,
      clearTimeout,
      document: {
        querySelector: (s) => (s === '#account' ? target : {}),
        createElement: () => ({ dataset: {} }),
        head: {
          append: (s) => {
            scripts.push(s);
            s.onload();
          },
        },
      },
      window: {},
      location: { pathname },
      Clerk: {
        load: async () => {},
        mountSignIn: () => actions.push('in'),
        mountSignUp: () => actions.push('up'),
        signOut: async () => actions.push('out'),
      },
    });
    assert.deepEqual(
      scripts.map((s) => s.src),
      [
        'https://example.invalid/npm/@clerk/ui@1.47.5/dist/ui.browser.js',
        'https://example.invalid/npm/@clerk/clerk-js@6.50.4/dist/clerk.browser.js',
      ],
    );
    assert.equal(scripts[1].dataset.clerkPublishableKey, 'fixture');
  }
  assert.deepEqual(actions, ['up', 'in']);
  await button.onclick();
  assert.deepEqual(actions, ['up', 'in', 'out']);
});
