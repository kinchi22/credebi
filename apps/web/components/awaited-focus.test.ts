import { describe, expect, it } from 'vitest';
import { createAwaitedFocus, placeOf, type StepFocus } from './awaited-focus';

const SHOWN = '/income-statement 2026-04-01 2026-04-30';

const PRESSED: StepFocus = { place: '/income-statement 2026-05-01 2026-05-31', direction: 'next', options: { focusVisible: false } };

describe('createAwaitedFocus', () => {
  it('gives the press to the range it was made for', () => {
    const focus = createAwaitedFocus<StepFocus>();
    focus.expect(PRESSED, SHOWN);

    expect(focus.claim(PRESSED.place)).toEqual(PRESSED);
  });

  it('gives a press out once', () => {
    const focus = createAwaitedFocus<StepFocus>();
    focus.expect(PRESSED, SHOWN);
    focus.claim(PRESSED.place);

    expect(focus.claim(PRESSED.place)).toBeUndefined();
  });

  it('drops a press once another range is shown instead', () => {
    const focus = createAwaitedFocus<StepFocus>();
    focus.expect(PRESSED, SHOWN);

    expect(focus.claim('/income-statement 2026-01-01 2026-01-31')).toBeUndefined();
    expect(focus.claim(PRESSED.place)).toBeUndefined();
  });

  it('waits for no new form after a press back to the range already shown', () => {
    const focus = createAwaitedFocus<StepFocus>();
    focus.expect({ ...PRESSED, place: SHOWN }, SHOWN);

    expect(focus.claim(SHOWN)).toBeUndefined();
  });

  it('drops the press before one that goes back to the range already shown', () => {
    const focus = createAwaitedFocus<StepFocus>();
    focus.expect(PRESSED, SHOWN);
    focus.expect({ ...PRESSED, place: SHOWN, direction: 'previous' }, SHOWN);

    expect(focus.claim(PRESSED.place)).toBeUndefined();
  });

  it('forgets a press the User has moved on from', () => {
    const focus = createAwaitedFocus<StepFocus>();
    focus.expect(PRESSED, SHOWN);
    focus.forget();

    expect(focus.claim(PRESSED.place)).toBeUndefined();
  });

  it('has nothing to give before a press', () => {
    expect(createAwaitedFocus<StepFocus>().claim(PRESSED.place)).toBeUndefined();
  });
});

describe('placeOf', () => {
  const url = new URLSearchParams('from=2026-05-01&to=2026-05-31&memo=rent+due&account=');

  it('is the same for the fields a form submits as for the URL they make', () => {
    const fields: readonly (readonly [string, string])[] = [
      ['from', '2026-05-01'],
      ['to', '2026-05-31'],
      ['memo', 'rent due'],
      ['account', ''],
    ];

    expect(placeOf('/entries/search', fields)).toBe(placeOf('/entries/search', url));
  });

  it.each([
    ['another screen', '/income-statement', url.toString()],
    ['another memo', '/entries/search', 'from=2026-05-01&to=2026-05-31&memo=rent&account='],
    ['a parameter more', '/entries/search', `${url.toString()}&preset=month%3A2026%3A5`],
    ['a parameter less', '/entries/search', 'from=2026-05-01&to=2026-05-31'],
    ['no query', '/entries/search', ''],
  ])('differs for %s', (_, screen, query) => {
    expect(placeOf(screen, new URLSearchParams(query))).not.toBe(placeOf('/entries/search', url));
  });
});
