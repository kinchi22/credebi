import { describe, expect, it } from 'vitest';
import { createStepFocus, type StepFocus } from './step-focus';

const SHOWN = '/income-statement 2026-04-01 2026-04-30';

const PRESSED: StepFocus = { place: '/income-statement 2026-05-01 2026-05-31', direction: 'next', options: { focusVisible: false } };

describe('createStepFocus', () => {
  it('gives the press to the range it was made for', () => {
    const focus = createStepFocus();
    focus.expect(PRESSED, SHOWN);

    expect(focus.claim(PRESSED.place)).toEqual(PRESSED);
  });

  it('gives a press out once', () => {
    const focus = createStepFocus();
    focus.expect(PRESSED, SHOWN);
    focus.claim(PRESSED.place);

    expect(focus.claim(PRESSED.place)).toBeUndefined();
  });

  it('drops a press once another range is shown instead', () => {
    const focus = createStepFocus();
    focus.expect(PRESSED, SHOWN);

    expect(focus.claim('/income-statement 2026-01-01 2026-01-31')).toBeUndefined();
    expect(focus.claim(PRESSED.place)).toBeUndefined();
  });

  it('waits for no new form after a press back to the range already shown', () => {
    const focus = createStepFocus();
    focus.expect({ ...PRESSED, place: SHOWN }, SHOWN);

    expect(focus.claim(SHOWN)).toBeUndefined();
  });

  it('drops the press before one that goes back to the range already shown', () => {
    const focus = createStepFocus();
    focus.expect(PRESSED, SHOWN);
    focus.expect({ ...PRESSED, place: SHOWN, direction: 'previous' }, SHOWN);

    expect(focus.claim(PRESSED.place)).toBeUndefined();
  });

  it('forgets a press the User has moved on from', () => {
    const focus = createStepFocus();
    focus.expect(PRESSED, SHOWN);
    focus.forget();

    expect(focus.claim(PRESSED.place)).toBeUndefined();
  });

  it('has nothing to give before a press', () => {
    expect(createStepFocus().claim(PRESSED.place)).toBeUndefined();
  });
});
