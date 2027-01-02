import { type SearchCriteriaInput } from '@repo/contracts';
import { useEffect, useState } from 'react';
import { type AccountTrendAnswer } from '../server/account-trend';
import { type Shown } from '../server/report-outcome';
import { heldForRender, type HeldTrend } from './account-trend-figures';

export type TrendFigures = {
  readonly figures: AccountTrendAnswer | undefined;
  readonly retry: () => void;
};

export type TrendFiguresAsked = {
  readonly renderId: string;
  readonly expanded: boolean;
  readonly answer: Shown<AccountTrendAnswer> | undefined;
  readonly criteria: SearchCriteriaInput;
  readonly read: (criteria: SearchCriteriaInput) => Promise<AccountTrendAnswer>;
};

export function useAccountTrendFigures({ renderId, expanded, answer, criteria, read }: TrendFiguresAsked): TrendFigures {
  const [held, setHeld] = useState<HeldTrend<AccountTrendAnswer>>();
  const current = heldForRender(held, renderId, expanded);
  if (current !== held) {
    setHeld(current);
  }
  const wanted = expanded && answer === undefined && current === undefined;

  useEffect(() => {
    if (!wanted) {
      return undefined;
    }
    let asking = true;
    const settle = (found: AccountTrendAnswer): void => {
      if (asking) {
        setHeld({ renderId, answer: found });
      }
    };
    read(criteria).then(settle, () => {
      settle({ outcome: 'unavailable' });
    });
    return () => {
      asking = false;
    };
  }, [wanted, renderId, criteria, read]);

  const retry = (): void => {
    setHeld(undefined);
  };
  return { figures: answer ?? current?.answer, retry };
}
