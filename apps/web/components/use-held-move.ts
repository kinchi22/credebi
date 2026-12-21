'use client';

import { type DomainErrorCode } from '@repo/contracts';
import { useOptimistic, useState, useTransition } from 'react';
import { refusalOf, settledMove, type MoveChange } from './held-move';

export function useHeldMove<Shown, Move>(
  current: Shown,
  apply: (shown: Shown, move: Move) => Shown,
  save: (move: Move) => Promise<MoveChange>,
): {
  readonly shown: Shown;
  readonly held: boolean;
  readonly refusal: DomainErrorCode | undefined;
  readonly move: (move: Move) => void;
  readonly clearRefusal: () => void;
} {
  const [shown, showMove] = useOptimistic<Shown, Move>(current, apply);
  const [held, startMove] = useTransition();
  const [refusal, setRefusal] = useState<DomainErrorCode>();

  return {
    shown,
    held,
    refusal,
    move: (input) => {
      setRefusal(undefined);
      startMove(async () => {
        showMove(input);
        setRefusal(refusalOf(await settledMove(save, input)));
      });
    },
    clearRefusal: () => {
      setRefusal(undefined);
    },
  };
}
