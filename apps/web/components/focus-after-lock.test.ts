import { describe, expect, it } from 'vitest';
import { focusAfterLock, type Lockable } from './focus-after-lock';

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
