import {
  domainError,
  err,
  ok,
  type DomainError,
  type EntryId,
  type RefusedEntry,
  type Result,
} from '@repo/contracts';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { checkReversible, makeReversal } from '../domain/reversal';
import { type UnitOfWork } from '../ports/unit-of-work';

export type DeleteEntriesDependencies = {
  readonly unitOfWork: UnitOfWork;
  readonly newEntryId: () => EntryId;
  readonly now: () => Date;
};

export type EntriesRefusal = DomainError & { readonly refused: readonly RefusedEntry[] };

export type DeleteEntriesError = DomainError | EntriesRefusal;

export type DeleteEntries = (
  auth: AuthContext,
  ids: readonly EntryId[],
) => Promise<Result<void, DeleteEntriesError>>;

const refusalOf = (refused: readonly RefusedEntry[]): EntriesRefusal => ({
  ...domainError('CONFLICT', `${String(refused.length)} of the entries cannot be deleted.`),
  refused,
});

export const isEntriesRefusal = (error: DeleteEntriesError): error is EntriesRefusal =>
  'refused' in error;

export function createDeleteEntries({
  unitOfWork,
  newEntryId,
  now,
}: DeleteEntriesDependencies): DeleteEntries {
  return async (auth, ids) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    const distinct = [...new Set(ids)];

    return unitOfWork.run(async (transactional): Promise<Result<void, DomainError>> => {
      const reversible = [];
      const refused: RefusedEntry[] = [];
      for (const id of distinct) {
        const found = await transactional.find(userId.value, id);
        if (!found.ok) {
          if (found.error.code !== 'NOT_FOUND') {
            return found;
          }
          refused.push({ id, error: found.error });
          continue;
        }
        const checked = checkReversible(found.value.entry, found.value.reversed);
        if (checked.ok) {
          reversible.push(found.value.entry);
        } else {
          refused.push({ id, error: checked.error });
        }
      }
      if (refused.length > 0) {
        return err(refusalOf(refused));
      }

      const stamped = now();
      for (const entry of reversible) {
        const saved = await transactional.saveReversal(
          userId.value,
          makeReversal(entry, { id: newEntryId(), createdAt: stamped, enteredAt: stamped }),
        );
        if (!saved.ok) {
          return saved.error.code === 'CONFLICT'
            ? err(refusalOf([{ id: entry.id, error: saved.error }]))
            : saved;
        }
      }
      return ok(undefined);
    });
  };
}
