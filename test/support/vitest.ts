// SPDX-License-Identifier: AGPL-3.0-only
// The part of vitest's API these tests use, on node:test and node:assert, so `node --test` runs them with no install.
// describe and it (with .each, .skip, .skipIf and .concurrent), the hooks, expect with the matchers below and .not,
// .rejects and .resolves, expect.arrayContaining and expect.stringMatching, and vi.setConfig (a no-op: node:test has
// no default timeout). Equality follows vitest's toEqual: keys whose value is undefined are ignored.
import { AssertionError } from 'node:assert';
import * as nt from 'node:test';
import { format } from 'node:util';

type Fn = () => unknown;
type Opts = { skip?: boolean; concurrency?: number | boolean; timeout?: number };

/** A test name with vitest's printf placeholders filled from one row of an .each table. */
function title(name: string, row: unknown[], i: number): string {
  let k = 0;
  return name.replace(/%[sdifjo#%]/g, (p) => {
    if (p === '%%') return '%';
    if (p === '%#') return String(i);
    const v = row[k++];
    return p === '%j' || p === '%o' ? JSON.stringify(v) : p === '%s' ? fmt(v) : String(v);
  });
}
const fmt = (v: unknown) => (typeof v === 'string' ? v : format('%o', v));

const rowOf = (r: unknown) => (Array.isArray(r) ? r : [r]);
const timeoutOf = (t: unknown) => (typeof t === 'number' ? { timeout: t } : {});

/** vitest takes (name, fn), (name, fn, timeout) and (name, options, fn). */
function args(base: Opts, b: unknown, c: unknown): [Opts, Fn] {
  if (typeof b === 'function') return [{ ...base, ...timeoutOf(c) }, b as Fn];
  return [{ ...base, ...(b as Opts) }, c as Fn];
}

function makeDescribe(base: Opts) {
  const d = (name: string, b: unknown, c?: unknown) => {
    const [o, fn] = args(base, b, c);
    return nt.describe(name, o, fn as () => void);
  };
  d.each = (rows: unknown[]) => (name: string, fn: (...a: unknown[]) => unknown) => {
    const register = () => {
      for (const [i, r] of rows.entries())
        nt.describe(title(name, rowOf(r), i), base, () => {
          fn(...rowOf(r));
        });
    };
    if (base.concurrency) return nt.describe('', base, register);
    register();
  };
  return d;
}
function makeIt(base: Opts) {
  const t = (name: string, b: unknown, c?: unknown) => {
    const [o, fn] = args(base, b, c);
    return nt.it(name, o, fn as () => void);
  };
  t.each = (rows: unknown[]) => (name: string, fn: (...a: unknown[]) => unknown, timeout?: number) => {
    for (const [i, r] of rows.entries())
      nt.it(
        title(name, rowOf(r), i),
        { ...base, ...timeoutOf(timeout) },
        () => fn(...rowOf(r)) as Promise<void>,
      );
  };
  return t;
}

type DescribeApi = ReturnType<typeof makeDescribe> & {
  skip: ReturnType<typeof makeDescribe>;
  skipIf: (c: unknown) => ReturnType<typeof makeDescribe>;
  runIf: (c: unknown) => ReturnType<typeof makeDescribe>;
  concurrent: ReturnType<typeof makeDescribe>;
};
type ItApi = ReturnType<typeof makeIt> & {
  skip: ReturnType<typeof makeIt>;
  skipIf: (c: unknown) => ReturnType<typeof makeIt>;
  runIf: (c: unknown) => ReturnType<typeof makeIt>;
  concurrent: ReturnType<typeof makeIt>;
};

export const describe = Object.assign(makeDescribe({}), {
  skip: makeDescribe({ skip: true }),
  skipIf: (c: unknown) => makeDescribe({ skip: !!c }),
  runIf: (c: unknown) => makeDescribe({ skip: !c }),
  concurrent: makeDescribe({ concurrency: 4 }),
}) as DescribeApi;
export const it = Object.assign(makeIt({}), {
  skip: makeIt({ skip: true }),
  skipIf: (c: unknown) => makeIt({ skip: !!c }),
  runIf: (c: unknown) => makeIt({ skip: !c }),
  concurrent: makeIt({}),
}) as ItApi;
export const test = it;
export const beforeAll = (fn: Fn) => nt.before(fn as () => void);
export const afterAll = (fn: Fn) => nt.after(fn as () => void);
export const beforeEach = (fn: Fn) => nt.beforeEach(fn as () => void);
export const afterEach = (fn: Fn) => nt.afterEach(fn as () => void);
export const vi = { setConfig: (_: unknown) => {} };

// ---------------------------------------------------------------------------------------------------------------------
// expect
// ---------------------------------------------------------------------------------------------------------------------

class Asymmetric {
  test: (v: unknown) => boolean;
  label: string;
  constructor(test: (v: unknown) => boolean, label: string) {
    this.test = test;
    this.label = label;
  }
  toJSON() {
    return this.label;
  }
}

function equals(a: unknown, b: unknown, partial = false): boolean {
  if (b instanceof Asymmetric) return b.test(a);
  if (a instanceof Asymmetric) return a.test(b);
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (a instanceof RegExp || b instanceof RegExp) return String(a) === String(b);
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((x, i) => equals(x, b[i], partial));
  }
  if (ArrayBuffer.isView(a) && ArrayBuffer.isView(b))
    return Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(
      Buffer.from(b.buffer, b.byteOffset, b.byteLength),
    );
  if (a instanceof Map && b instanceof Map)
    return a.size === b.size && [...a].every(([k, v]) => b.has(k) && equals(v, b.get(k), partial));
  if (a instanceof Set && b instanceof Set) return a.size === b.size && [...a].every((v) => b.has(v));
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const keys = (o: Record<string, unknown>) => Object.keys(o).filter((k) => o[k] !== undefined);
  const bk = keys(bo);
  if (partial) return bk.every((k) => k in ao && equals(ao[k], bo[k], true));
  const ak = keys(ao);
  return ak.length === bk.length && bk.every((k) => equals(ao[k], bo[k]));
}

const show = (v: unknown) => format('%o', v).slice(0, 2000);

function matchers(actual: unknown, negate: boolean, msg?: string) {
  const check = (pass: boolean, what: string, expected?: unknown) => {
    if (pass !== negate) return;
    throw new AssertionError({
      message: `${msg ? `${msg}: ` : ''}expected ${show(actual)} ${negate ? 'not ' : ''}${what}${expected === undefined ? '' : ` ${show(expected)}`}`,
      actual,
      expected,
      operator: what,
    });
  };
  const num = () => actual as number;
  return {
    toBe: (e: unknown) => check(Object.is(actual, e), 'to be', e),
    toEqual: (e: unknown) => check(equals(actual, e), 'to equal', e),
    toStrictEqual: (e: unknown) => check(equals(actual, e), 'to equal', e),
    toMatchObject: (e: unknown) => check(equals(actual, e, true), 'to match object', e),
    toContain: (e: unknown) =>
      check(
        typeof actual === 'string'
          ? actual.includes(e as string)
          : Array.isArray(actual) || actual instanceof Set
            ? [...(actual as Iterable<unknown>)].includes(e)
            : false,
        'to contain',
        e,
      ),
    toContainEqual: (e: unknown) =>
      check(
        [...(actual as Iterable<unknown>)].some((x) => equals(x, e)),
        'to contain equal',
        e,
      ),
    toMatch: (e: RegExp | string) =>
      check(
        typeof e === 'string'
          ? String(actual).includes(e)
          : new RegExp(e.source, e.flags.replace('g', '')).test(String(actual)),
        'to match',
        e,
      ),
    toHaveLength: (n: number) => check((actual as { length: number })?.length === n, 'to have length', n),
    toHaveProperty: (path: string, ...v: unknown[]) => {
      let o: unknown = actual;
      let has = true;
      for (const k of path.split('.')) {
        if (o == null || !(k in Object(o))) {
          has = false;
          break;
        }
        o = (o as Record<string, unknown>)[k];
      }
      check(has && (v.length === 0 || equals(o, v[0])), `to have property ${path}`, v[0]);
    },
    toBeGreaterThan: (n: number) => check(num() > n, 'to be greater than', n),
    toBeGreaterThanOrEqual: (n: number) => check(num() >= n, 'to be at least', n),
    toBeLessThan: (n: number) => check(num() < n, 'to be less than', n),
    toBeLessThanOrEqual: (n: number) => check(num() <= n, 'to be at most', n),
    toBeCloseTo: (n: number, digits = 2) =>
      check(Math.abs(num() - n) < 10 ** -digits / 2, `to be close to (${digits} digits)`, n),
    toBeTruthy: () => check(!!actual, 'to be truthy'),
    toBeFalsy: () => check(!actual, 'to be falsy'),
    toBeDefined: () => check(actual !== undefined, 'to be defined'),
    toBeUndefined: () => check(actual === undefined, 'to be undefined'),
    toBeNull: () => check(actual === null, 'to be null'),
    toBeNaN: () => check(Number.isNaN(actual), 'to be NaN'),
    toBeInstanceOf: (c: new (...a: never[]) => unknown) =>
      check(actual instanceof c, 'to be an instance of', c.name),
    toThrow: (e?: RegExp | string) => {
      let threw = false;
      let err: unknown;
      try {
        (actual as () => unknown)();
      } catch (x) {
        threw = true;
        err = x;
      }
      const text = err instanceof Error ? err.message : String(err);
      check(
        threw && (e === undefined || (typeof e === 'string' ? text.includes(e) : e.test(text))),
        'to throw',
        e,
      );
    },
  };
}

type M = ReturnType<typeof matchers>;
type Async = { [K in keyof M]: (...a: Parameters<M[K]>) => Promise<void> };

function expectFn(actual: unknown, msg?: string) {
  const base = matchers(actual, false, msg) as M & {
    not: M;
    rejects: Async & { not: Async };
    resolves: Async & { not: Async };
  };
  base.not = matchers(actual, true, msg);
  const settle = (rejects: boolean, negate: boolean) =>
    new Proxy({} as Async, {
      get:
        (_, name: string) =>
        async (...args: unknown[]) => {
          let value: unknown;
          let rejected = false;
          try {
            value = await (actual as Promise<unknown>);
          } catch (e) {
            rejected = true;
            value = e;
          }
          if (rejected !== rejects)
            throw new AssertionError({
              message: `${msg ? `${msg}: ` : ''}expected the promise to ${rejects ? 'reject' : 'resolve'}, it ${rejected ? 'rejected' : 'resolved'} with ${show(value)}`,
            });
          // A rejection's toThrow looks at the error itself.
          const subject =
            rejects && name === 'toThrow'
              ? () => {
                  throw value;
                }
              : value;
          (matchers(subject, negate, msg) as unknown as Record<string, (...a: unknown[]) => void>)[name]!(
            ...args,
          );
        },
    });
  base.rejects = Object.assign(settle(true, false), { not: settle(true, true) });
  base.resolves = Object.assign(settle(false, false), { not: settle(false, true) });
  return base;
}

export const expect = Object.assign(expectFn, {
  arrayContaining: (items: unknown[]) =>
    new Asymmetric(
      (v) => Array.isArray(v) && items.every((i) => v.some((x) => equals(x, i))),
      `ArrayContaining ${show(items)}`,
    ),
  stringMatching: (re: RegExp | string) =>
    new Asymmetric(
      (v) => typeof v === 'string' && (typeof re === 'string' ? v.includes(re) : re.test(v)),
      `StringMatching ${String(re)}`,
    ),
  objectContaining: (o: object) => new Asymmetric((v) => equals(v, o, true), `ObjectContaining ${show(o)}`),
  any: (c: unknown) =>
    new Asymmetric(
      (v) =>
        c === String
          ? typeof v === 'string'
          : c === Number
            ? typeof v === 'number'
            : v instanceof (c as new () => unknown),
      'Any',
    ),
});
