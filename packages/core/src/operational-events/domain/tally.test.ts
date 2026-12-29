import { describe, expect, it } from 'vitest';
import { CATALOG, OPERATIONAL_EVENT_NAMES, type OperationalEventName } from './catalog';
import { createTally, type Tally } from './tally';

const MINUTE = 60_000;
const EVENT = 'Database unreachable';

describe('createTally', () => {
  it('reports the third occurrence in a window with its count', () => {
    const tally = createTally();

    expect(tally.record(EVENT, 0)).toBeUndefined();
    expect(tally.record(EVENT, MINUTE)).toBeUndefined();
    expect(tally.record(EVENT, 2 * MINUTE)).toEqual({ event: EVENT, count: 3, suppressed: 0 });
  });

  it('drops an occurrence once it is as old as the window', () => {
    const tally = createTally();

    tally.record(EVENT, 0);
    tally.record(EVENT, MINUTE);

    expect(tally.record(EVENT, 5 * MINUTE)).toBeUndefined();
    expect(tally.record(EVENT, 5 * MINUTE + 1)).toEqual({ event: EVENT, count: 3, suppressed: 0 });
  });

  it('keeps an occurrence just inside the window', () => {
    const tally = createTally();

    tally.record(EVENT, 0);
    tally.record(EVENT, MINUTE);

    expect(tally.record(EVENT, 5 * MINUTE - 1)).toEqual({ event: EVENT, count: 3, suppressed: 0 });
  });

  it('counts a fresh window after reporting', () => {
    const tally = createTally();
    for (const at of [0, 1, 2]) tally.record(EVENT, at);

    expect(tally.record(EVENT, 60 * MINUTE + 2)).toBeUndefined();
    expect(tally.record(EVENT, 60 * MINUTE + 3)).toBeUndefined();
    expect(tally.record(EVENT, 60 * MINUTE + 4)).toEqual({ event: EVENT, count: 3, suppressed: 0 });
  });

  it('reports again the first time the window is met after the hour, with the number suppressed', () => {
    const tally = createTally();
    for (const at of [0, 1, 2]) tally.record(EVENT, at);
    for (const at of [10 * MINUTE, 20 * MINUTE]) tally.record(EVENT, at);
    for (const at of [58 * MINUTE, 59 * MINUTE]) tally.record(EVENT, at);

    expect(tally.record(EVENT, 62 * MINUTE + 2)).toEqual({ event: EVENT, count: 3, suppressed: 4 });
  });

  it('stays quiet until the hour from the attempt has passed, and reports at its end', () => {
    const tally = createTally();
    for (const at of [0, 0, 0]) tally.record(EVENT, at);
    tally.record(EVENT, 60 * MINUTE - 2);

    expect(tally.record(EVENT, 60 * MINUTE - 1)).toBeUndefined();
    expect(tally.record(EVENT, 60 * MINUTE)).toEqual({ event: EVENT, count: 3, suppressed: 2 });
  });

  it('reports the first occurrence when the caller lowers the threshold to one', () => {
    const tally = createTally();

    expect(tally.record(EVENT, 0, 1)).toEqual({ event: EVENT, count: 1, suppressed: 0 });
    expect(tally.record(EVENT, MINUTE, 1)).toBeUndefined();
  });

  it('waits for the twentieth refusal within ten minutes', () => {
    const tally = createTally();
    const refusals = 'Authentication refusals';

    for (let index = 0; index < 19; index += 1) {
      expect(tally.record(refusals, index * 1000)).toBeUndefined();
    }
    expect(tally.record(refusals, 19_000)).toEqual({ event: refusals, count: 20, suppressed: 0 });
  });
});

describe('suppression', () => {
  const HOUR = 60 * MINUTE;

  function occur(tally: Tally, event: OperationalEventName, at: number) {
    const earlier = Array.from({ length: CATALOG[event].threshold - 1 }, () => tally.record(event, at));
    return [...earlier, tally.record(event, at)].at(-1);
  }

  it.each(OPERATIONAL_EVENT_NAMES.filter((name) => name !== 'User registered'))(
    'holds %s back for exactly an hour',
    (event) => {
      const tally = createTally();

      expect(occur(tally, event, 0)).toMatchObject({ event });
      expect(occur(tally, event, HOUR - 1)).toBeUndefined();
      expect(tally.record(event, HOUR)).toMatchObject({ event });
    },
  );

  it.each([
    ['at the same instant', 0],
    ['after the clock steps back', -1],
    ['after the clock steps back an hour', -HOUR],
  ])('never holds User registered back, %s', (_case, step) => {
    const tally = createTally();
    const registered = { event: 'User registered', count: 1, suppressed: 0 };

    expect(tally.record('User registered', HOUR)).toEqual(registered);
    expect(tally.record('User registered', HOUR + step)).toEqual(registered);
  });
});
