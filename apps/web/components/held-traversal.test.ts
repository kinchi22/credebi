import { describe, expect, it } from 'vitest';
import { leftWhileSaving, poppedEntry, type Place } from './held-traversal';

const PLAN: Place = { url: 'https://credebi.test/budget/plan?month=2026-06', index: 3 };
const at = (path: string, index: number | undefined): Place => ({ url: `https://credebi.test${path}`, index });
const BEFORE = at('/budget?month=2026-06', 2);
const PASS = { answer: 'pass' };

describe('poppedEntry', () => {
  it.each([
    ['back', BEFORE, -1],
    ['forward', at('/entries', 4), 1],
    ['a jump of several entries', at('/entries', 0), -3],
    ['another month of the same page', at('/budget/plan?month=2026-05', 1), -2],
  ])('returns from %s, remembering how far it moved', (_, here, moved) => {
    expect(poppedEntry(undefined, PLAN, here, true)).toEqual({ answer: 'return', moved });
  });

  it('asks on arriving back, with how far to go on', () => {
    expect(poppedEntry(-3, PLAN, PLAN, true)).toEqual({ answer: 'ask', moved: -3 });
  });

  it('passes a traversal while nothing is held', () => {
    expect(poppedEntry(undefined, PLAN, BEFORE, false)).toEqual(PASS);
  });

  it('passes a traversal before any place was held', () => {
    expect(poppedEntry(undefined, undefined, BEFORE, true)).toEqual(PASS);
  });

  it('passes a move within the held page', () => {
    expect(poppedEntry(undefined, PLAN, at('/budget/plan?month=2026-06#top', 4), true)).toEqual(PASS);
  });

  it.each([
    ['held', { ...PLAN, index: undefined }, BEFORE],
    ['arrived at', PLAN, { ...BEFORE, index: undefined }],
  ])('passes when the place %s has no entry to measure from', (_, held, here) => {
    expect(poppedEntry(undefined, held, here, true)).toEqual(PASS);
  });
});

describe('leftWhileSaving', () => {
  const START = 'https://credebi.test/budget/plan?month=2026-06';

  it.each([
    ['the User asked to leave, still on the page', true, START],
    ['the address is another page', false, 'https://credebi.test/budget?month=2026-06'],
  ])('is true when %s', (_, asked, now) => {
    expect(leftWhileSaving(asked, START, now)).toBe(true);
  });

  it.each([
    ['the address is unchanged', START],
    ['only a fragment was added', `${START}#top`],
  ])('is false when nothing asked to leave and %s', (_, now) => {
    expect(leftWhileSaving(false, START, now)).toBe(false);
  });
});
