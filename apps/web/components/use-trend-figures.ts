import { type SearchCriteriaInput } from '@repo/contracts';
import { useEffect, useState } from 'react';
import { type AccountTrendAnswer } from '../server/account-trend';
import { type Shown } from '../server/report-outcome';
import { heldForRender, type HeldTrend } from './trend-figures';

export type TrendFigures = {
  readonly figures: AccountTrendAnswer | undefined;
  readonly retry: () => void;
};

export type TrendFiguresAsked = {
  readonly render: string;
  readonly expanded: boolean;
  readonly answer: Shown<AccountTrendAnswer> | undefined;
  readonly criteria: SearchCriteriaInput;
  readonly read: (criteria: SearchCriteriaInput) => Promise<AccountTrendAnswer>;
};

export function useTrendFigures({ render, expanded, answer, criteria, read }: TrendFiguresAsked): TrendFigures {
  const [held, setHeld] = useState<HeldTrend<AccountTrendAnswer>>();
  const current = heldForRender(held, render, expanded);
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
        setHeld({ render, answer: found });
      }
    };
    read(criteria).then(settle, () => {
      settle({ outcome: 'unavailable' });
    });
    return () => {
      asking = false;
    };
  }, [wanted, render, criteria, read]);

  const retry = (): void => {
    setHeld(undefined);
  };
  return { figures: answer ?? current?.answer, retry };
}
