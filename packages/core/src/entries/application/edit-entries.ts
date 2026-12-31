import {
  domainError,
  err,
  ok,
  type DomainError,
  type EntryId,
  type RefusedEntry,
  type Result,
} from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { makeCorrection, type Correction } from '../domain/correction';
import { editedDraft, type EntriesChange } from '../domain/entries-change';
import { checkedMemo, checkedTitle } from '../domain/entry';
import { checkReversible } from '../domain/reversal';
import { type UnitOfWork } from '../ports/unit-of-work';
import { type EntriesRefusal } from './delete-entries';

export type EditEntriesDependencies = {
  readonly accounts: AccountRepository;
  readonly unitOfWork: UnitOfWork;
  readonly newEntryId: () => EntryId;
  readonly now: () => Date;
};

export type EditEntriesError = DomainError | EntriesRefusal;

export type EditEntries = (
  auth: AuthContext,
  ids: readonly EntryId[],
  change: EntriesChange,
) => Promise<Result<number, EditEntriesError>>;

const refusalOf = (refused: readonly RefusedEntry[]): EntriesRefusal => ({
  ...domainError('CONFLICT', `${String(refused.length)} of the entries cannot be edited.`),
  refused,
});

export function createEditEntries({
  accounts,
  unitOfWork,
  newEntryId,
  now,
}: EditEntriesDependencies): EditEntries {
  return async (auth, ids, change) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    const title = change.title === undefined ? undefined : checkedTitle(change.title);
    if (title?.ok === false) {
      return title;
    }
    const memo = change.memo === undefined ? undefined : checkedMemo(change.memo);
    if (memo?.ok === false) {
      return memo;
    }
    const chart = await accounts.readChart(userId.value);
    if (!chart.ok) {
      return chart;
    }
    const distinct = [...new Set(ids)];

    return unitOfWork.run(async (transactional): Promise<Result<number, DomainError>> => {
      const corrections: Correction[] = [];
      const refused: RefusedEntry[] = [];
      const stamped = now();
      const read = await transactional.findMany(userId.value, distinct);
      if (!read.ok) {
        return read;
      }
      const held = new Map(read.value.map((found) => [found.entry.id, found]));
      for (const id of distinct) {
        const found = held.get(id);
        if (found === undefined) {
          refused.push({ id, error: domainError('NOT_FOUND', `No entry ${id} is visible to this User.`) });
          continue;
        }
        const { entry, reversed } = found;
        const reversible = checkReversible(entry, reversed);
        if (!reversible.ok) {
          refused.push({ id, error: reversible.error });
          continue;
        }
        const draft = editedDraft(entry, change);
        if (draft === undefined) {
          continue;
        }
        const correction = makeCorrection(
          entry,
          draft,
          { reversal: newEntryId(), replacement: newEntryId() },
          stamped,
          chart.value.accounts,
        );
        if (correction.ok) {
          corrections.push(correction.value);
        } else {
          refused.push({ id, error: correction.error });
        }
      }
      if (refused.length > 0) {
        return err(refusalOf(refused));
      }

      const saved = await transactional.saveCorrections(userId.value, corrections);
      return saved.ok ? ok(corrections.length) : saved;
    });
  };
}
