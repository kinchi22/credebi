import { type SearchCriteriaInput } from '@repo/contracts';
import { useEffect, useState } from 'react';
import { type AccountTrendAnswer } from '../server/account-trend';
import { heldForRender, type HeldTrend } from './unsaved-trend';

export type UnsavedTrend = {
  readonly fetched: AccountTrendAnswer | undefined;
  readonly retry: () => void;
};

export function useUnsavedTrend(
  wanted: boolean,
  criteria: SearchCriteriaInput,
  read: (criteria: SearchCriteriaInput) => Promise<AccountTrendAnswer>,
): UnsavedTrend {
  const [held, setHeld] = useState<HeldTrend<SearchCriteriaInput, AccountTrendAnswer>>();
  const [attempt, setAttempt] = useState(0);
  const current = heldForRender(held, wanted, criteria);
  if (current !== held) {
    setHeld(current);
  }

  useEffect(() => {
    if (!wanted) {
      return undefined;
    }
    let asking = true;
    const settle = (answer: AccountTrendAnswer): void => {
      if (asking) {
        setHeld({ criteria, answer });
      }
    };
    read(criteria).then(settle, () => {
      settle({ outcome: 'unavailable' });
    });
    return () => {
      asking = false;
    };
  }, [wanted, attempt, criteria, read]);

  const retry = (): void => {
    setHeld(undefined);
    setAttempt((count) => count + 1);
  };
  return { fetched: current?.answer, retry };
}
