import { type DomainErrorCode } from '@repo/contracts';

export type MoveChange =
  | { readonly outcome: 'saved' }
  | { readonly outcome: 'rejected'; readonly code: DomainErrorCode };

export const UNMOVED: MoveChange = { outcome: 'rejected', code: 'DEPENDENCY_UNAVAILABLE' };

export const settledMove = <Move>(
  save: (move: Move) => Promise<MoveChange>,
  move: Move,
): Promise<MoveChange> =>
  save(move).then(
    (change) => change,
    () => UNMOVED,
  );

export const refusalOf = (change: MoveChange): DomainErrorCode | undefined =>
  change.outcome === 'rejected' ? change.code : undefined;
