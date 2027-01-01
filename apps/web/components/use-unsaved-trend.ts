import { type SearchCriteriaInput } from '@repo/contracts';
import { useEffect, useState } from 'react';
import { type AccountTrendAnswer } from '../server/account-trend';

export type UnsavedTrend = {
  readonly fetched: AccountTrendAnswer | undefined;
  readonly retry: () => void;
};

export function useUnsavedTrend(
  wanted: boolean,
  criteria: SearchCriteriaInput,
  read: (criteria: SearchCriteriaInput) => Promise<AccountTrendAnswer>,
): UnsavedTrend {
  const [fetched, setFetched] = useState<AccountTrendAnswer>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!wanted) {
      return undefined;
    }
    let current = true;
    const settle = (answer: AccountTrendAnswer): void => {
      if (current) {
        setFetched(answer);
      }
    };
    read(criteria).then(settle, () => {
      settle({ outcome: 'unavailable' });
    });
    return () => {
      current = false;
    };
  }, [wanted, attempt, criteria, read]);

  const retry = (): void => {
    setFetched(undefined);
    setAttempt((count) => count + 1);
  };
  return { fetched, retry };
}
