import { describe, expect, it } from 'vitest';
import { afterFailedAsk, type HeldAnswer, UNAVAILABLE } from './default-answer';

type Range = { readonly from: string };

const today: Range = { from: '2026-06-01' };
const tomorrow: Range = { from: '2026-06-02' };

const answered: HeldAnswer<Range, string> = { asked: today, answer: 'the Entries', missedRefreshes: 0 };

describe('a default answer after asking fails', () => {
  it('is unavailable when nothing was answered before', () => {
    expect(afterFailedAsk(undefined, today, 'keeps')).toEqual({
      asked: today,
      answer: UNAVAILABLE,
      missedRefreshes: 0,
    });
  });

  it('keeps the answer to the same question and counts each missed refresh', () => {
    const once = afterFailedAsk(answered, today, 'keeps');

    expect(once).toEqual({ asked: today, answer: 'the Entries', missedRefreshes: 1 });
    expect(afterFailedAsk(once, today, 'keeps')).toEqual({ asked: today, answer: 'the Entries', missedRefreshes: 2 });
  });

  it('drops the answer to an earlier question', () => {
    expect(afterFailedAsk(answered, tomorrow, 'keeps')).toEqual({
      asked: tomorrow,
      answer: UNAVAILABLE,
      missedRefreshes: 0,
    });
  });

  it('stays unavailable when the same question was never answered', () => {
    const unavailable = afterFailedAsk<Range, string>(undefined, today, 'keeps');

    expect(afterFailedAsk(unavailable, today, 'keeps')).toEqual(unavailable);
  });

  it('drops the answer when the caller replaces it on failure', () => {
    expect(afterFailedAsk(answered, today, 'replaces')).toEqual({
      asked: today,
      answer: UNAVAILABLE,
      missedRefreshes: 0,
    });
  });
});
