'use client';


import { type DomainErrorCode } from '@repo/contracts';
import { useOptimistic, useState, useTransition } from 'react';

export type MoveChange =
  | { readonly outcome: 'saved' }
  | { readonly outcome: 'rejected'; readonly code: DomainErrorCode };

const UNMOVED: MoveChange = { outcome: 'rejected', code: 'DEPENDENCY_UNAVAILABLE' };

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
        const change = await save(input).then(
          (moved) => moved,
          () => UNMOVED,
        );
        if (change.outcome === 'rejected') {
          setRefusal(change.code);
        }
      });
    },
    clearRefusal: () => {
      setRefusal(undefined);
    },
  };
}
