import { describe, expect, it } from 'vitest';
import { leavesTo, staysInThisTab } from './link-click';

const plain = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

describe('staysInThisTab', () => {
  it('is true for a plain primary click', () => {
    expect(staysInThisTab(plain)).toBe(true);
  });

  it.each([
    ['another button', { ...plain, button: 1 }],
    ['the meta key', { ...plain, metaKey: true }],
    ['the control key', { ...plain, ctrlKey: true }],
    ['the shift key', { ...plain, shiftKey: true }],
    ['the alt key', { ...plain, altKey: true }],
  ])('is false with %s', (_name, click) => {
    expect(staysInThisTab(click)).toBe(false);
  });
});

describe('leavesTo', () => {
  const current = 'https://app.example/entries';

  it('is false for the page being shown', () => {
    expect(leavesTo('/entries', current)).toBe(false);
  });

  it('is true for another path', () => {
    expect(leavesTo('/settings', current)).toBe(true);
  });

  it('is true for the same path with another query', () => {
    expect(leavesTo('/entries?account=1', current)).toBe(true);
  });

  it('is true for another origin with the same path', () => {
    expect(leavesTo('https://other.example/entries', current)).toBe(true);
  });
});
