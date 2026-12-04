// SPDX-License-Identifier: AGPL-3.0-only
// The test helper (test/support/vitest.ts) fails when it should: a matcher that always passed would pass every test.
import { describe, expect, it } from './support/vitest.ts';

const fails = (f: () => unknown) => expect(f).toThrow();

describe('the vitest stand-in', () => {
  it('passes and fails each matcher, and .not turns each around', () => {
    expect(1).toBe(1);
    fails(() => expect(1).toBe(2));
    fails(() => expect(1).not.toBe(1));
    expect({ a: 1, b: undefined }).toEqual({ a: 1 });
    fails(() => expect({ a: 1 }).toEqual({ a: 2 }));
    fails(() => expect([1, 2]).toEqual([1, 2, 3]));
    expect({ a: 1, b: { c: 2, d: 3 } }).toMatchObject({ b: { c: 2 } });
    fails(() => expect({ a: 1 }).toMatchObject({ b: 1 }));
    expect('abc').toContain('b');
    expect([1, 2]).toContain(2);
    fails(() => expect([1, 2]).toContain(3));
    expect('abc').toMatch(/B/i);
    fails(() => expect('abc').toMatch(/d/));
    expect([1, 2, 3]).toHaveLength(3);
    fails(() => expect([1]).toHaveLength(2));
    expect(0.123).toBeCloseTo(0.12, 2);
    fails(() => expect(0.2).toBeCloseTo(0.1, 2));
    expect(2).toBeGreaterThan(1);
    fails(() => expect(1).toBeGreaterThan(1));
    expect(1).toBeLessThanOrEqual(1);
    fails(() => expect(2).toBeLessThanOrEqual(1));
    expect(undefined).toBeUndefined();
    fails(() => expect(undefined).toBeDefined());
    expect({ a: { b: 1 } }).toHaveProperty('a.b', 1);
    fails(() => expect({ a: {} }).toHaveProperty('a.b'));
    fails(() => expect(() => {}).toThrow());
    expect(() => {
      throw new Error('boom');
    }).toThrow(/boo/);
  });

  it('matches asymmetric matchers inside equality', () => {
    expect([3, 1, 2]).toEqual(expect.arrayContaining([1, 2]));
    fails(() => expect([1]).toEqual(expect.arrayContaining([2])));
    expect({ s: 'x-17' }).toEqual({ s: expect.stringMatching(/\d+/) });
    fails(() => expect({ s: 'x' }).toEqual({ s: expect.stringMatching(/\d/) }));
  });

  it('settles promises with .rejects and .resolves', async () => {
    await expect(Promise.reject(new Error('no'))).rejects.toThrow();
    await expect(Promise.resolve(3)).resolves.toBe(3);
    let threw = false;
    try {
      await expect(Promise.resolve(1)).rejects.toThrow();
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });

  it.each([
    [1, 2, 3],
    [2, 3, 5],
  ])('adds %s and %s to %s', (a, b, sum) => {
    expect((a as number) + (b as number)).toBe(sum);
  });

  describe('describe.concurrent.each', () => {
    let active = 0;
    let maxActive = 0;
    let release!: () => void;
    const bothEntered = new Promise<void>((resolve) => {
      release = resolve;
    });
    describe.concurrent.each([1, 2, 3])('row %s', () => {
      it('overlaps with sibling rows', async () => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        if (active >= 2) release();
        await Promise.race([bothEntered, new Promise((r) => setTimeout(r, 2000))]);
        active -= 1;
      });
    });
    it('ran more than one row at a time', () => {
      expect(maxActive).toBeGreaterThan(1);
    });
  });
});
