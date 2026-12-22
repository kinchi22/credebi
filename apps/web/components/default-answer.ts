export const UNAVAILABLE = 'unavailable';

export type FailedRepeat = 'keeps' | 'replaces';

export type HeldAnswer<Asked, Answer> = {
  readonly asked: Asked;
  readonly answer: Answer | typeof UNAVAILABLE;
  readonly missedRefreshes: number;
};

export function afterFailedAsk<Asked, Answer>(
  held: HeldAnswer<Asked, Answer> | undefined,
  asked: Asked,
  failedRepeat: FailedRepeat,
): HeldAnswer<Asked, Answer> {
  if (failedRepeat === 'keeps' && held !== undefined && held.asked === asked && held.answer !== UNAVAILABLE) {
    return { ...held, missedRefreshes: held.missedRefreshes + 1 };
  }
  return { asked, answer: UNAVAILABLE, missedRefreshes: 0 };
}
