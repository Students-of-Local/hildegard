// SPDX-License-Identifier: AGPL-3.0-only

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { start } from './server.mjs';

test('reserve the last place, restart, export a calendar and cancel as the owner', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'inkfield-'));
  const options = { file: join(dir, 'proof.sqlite'), capacity: 1 };
  let app = await start(options);
  t.after(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const request = (cookie, method = 'GET', body, path = '/api/booking', origin = app.origin) =>
    fetch(app.origin + path, {
      method,
      headers: { cookie, origin, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const guests = await Promise.all(
    ['', ''].map(async (v) => {
      const r = await request(v);
      assert.equal((await r.json()).booking, null);
      assert.match(r.headers.get('set-cookie'), /HttpOnly/);
      return r.headers.get('set-cookie').split(';')[0];
    }),
  );
  const data = { day: '2027-06-19' };
  const second = await start(options);
  const results = await Promise.all([
    request(guests[0], 'POST', data),
    fetch(second.origin + '/api/booking', {
      method: 'POST',
      headers: { cookie: guests[1], origin: second.origin, 'content-type': 'application/json' },
      body: JSON.stringify(data),
    }),
  ]);
  await second.close();
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const i = results.findIndex((r) => r.ok);
  const { booking } = await results[i].json();
  const owner = guests[i],
    other = guests[1 - i];
  await app.close();
  app = await start(options);
  assert.deepEqual((await (await request(owner)).json()).booking, booking);
  assert.deepEqual((await (await request(owner, 'POST', data)).json()).booking, booking);
  assert.equal((await (await request(other)).json()).booking, null);
  const calendar = '/api/booking/' + booking.id + '/calendar.ics';
  assert.equal((await request(other, 'GET', undefined, calendar)).status, 404);
  const event = await request(owner, 'GET', undefined, calendar);
  assert.match(event.headers.get('content-type'), /^text\/calendar/);
  const lines = (await event.text()).split('\r\n');
  for (const line of [
    'BEGIN:VEVENT',
    'UID:' + booking.id + '@inkfield.example',
    'DTSTART:20270619T140000Z',
    'DTEND:20270619T160000Z',
    'END:VEVENT',
  ])
    assert.ok(lines.includes(line));
  const id = { id: booking.id };
  assert.equal((await request(other, 'DELETE', id)).status, 404);
  assert.equal((await request(owner, 'DELETE', id, undefined, 'https://example.org')).status, 403);
  assert.equal((await request(owner, 'DELETE', id)).status, 200);
  assert.equal((await request(owner, 'GET', undefined, calendar)).status, 404);
  for (const bad of [
    { day: '2027-06-20' },
    { ...data, owner },
    { ...data, amount: 1 },
    { day: 'x'.repeat(513) },
  ])
    assert.equal((await request(other, 'POST', bad)).status, 400);
  assert.equal((await request(other, 'POST', data)).status, 200);
  for (const path of ['/server.mjs', '/proof.sqlite', '/ui/index.html', '/providers/index.mjs'])
    assert.equal((await fetch(app.origin + path)).status, 404);
  assert.equal((await fetch(app.origin + '/fr/')).url, app.origin + '/en/');
});
