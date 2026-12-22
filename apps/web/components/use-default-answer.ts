import { useEffect, useMemo, useState } from 'react';
import { afterFailedAsk, type FailedRepeat, type HeldAnswer, UNAVAILABLE } from './default-answer';
import { useBrowserToday } from './use-browser-today';

export { UNAVAILABLE };

export type DefaultAnswer<Asked, Answer> = {
  readonly asked: Asked | undefined;
  readonly todayKey: string;
  readonly answer: Answer | typeof UNAVAILABLE | undefined;
  readonly missedRefreshes: number;
};

export function useDefaultAnswer<Asked, Answer>(
  askedOf: (today: string) => Asked,
  ask: (asked: Asked) => Promise<Answer>,
  revision = 0,
  failedRepeat: FailedRepeat = 'replaces',
): DefaultAnswer<Asked, Answer> {
  const today = useBrowserToday();
  const asked = useMemo(
    () => (today === undefined ? undefined : askedOf(today)),
    [today, askedOf],
  );
  const [held, setHeld] = useState<HeldAnswer<Asked, Answer>>();

  useEffect(() => {
    if (asked === undefined) {
      return undefined;
    }
    let current = true;
    ask(asked).then(
      (found) => {
        if (current) {
          setHeld({ asked, answer: found, missedRefreshes: 0 });
        }
      },
      () => {
        if (current) {
          setHeld((earlier) => afterFailedAsk(earlier, asked, failedRepeat));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [asked, ask, revision, failedRepeat]);

  return {
    asked,
    todayKey: today ?? 'today-unknown',
    answer: held?.answer,
    missedRefreshes: held?.missedRefreshes ?? 0,
  };
}
