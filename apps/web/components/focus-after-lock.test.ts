import { describe, expect, it } from 'vitest';
import { focusAfterLock, focusLost, type Lockable } from './focus-after-lock';

const control = (isConnected: boolean, disabled: boolean): Lockable => ({
  isConnected,
  matches: (selector) => selector === ':disabled' && disabled,
});

const FALLBACK = control(true, false);

describe('focusAfterLock', () => {
  it('gives focus back to the control that had it once it can take it', () => {
    const held = control(true, false);

    expect(focusAfterLock(held, FALLBACK)).toBe(held);
  });

  it.each([
    ['still locked', control(true, true)],
    ['gone', control(false, false)],
  ])('gives focus to the fallback while that control is %s', (_, held) => {
    expect(focusAfterLock(held, FALLBACK)).toBe(FALLBACK);
  });

  it('moves no focus when nothing had it', () => {
    expect(focusAfterLock(null, FALLBACK)).toBeNull();
  });
});

describe('focusLost', () => {
  const dialog = { contains: (target: string) => target === 'dialog' || target === 'keep' };

  it.each([
    ['nowhere', null],
    ['on the body', 'body'],
    ['on the closing dialog', 'dialog'],
    ['inside the closing dialog', 'keep'],
  ])('is true with focus %s', (_, focused) => {
    expect(focusLost(focused, 'body', dialog)).toBe(true);
  });

  it.each([
    ['there is a dialog', dialog],
    ['there is none', null],
  ])('is false with focus on a control of the page while %s', (_, closing) => {
    expect(focusLost('cancel', 'body', closing)).toBe(false);
  });
});
