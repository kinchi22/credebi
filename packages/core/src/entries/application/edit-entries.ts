import {
  err,
  ok,
  type DomainError,
  type EntryId,
  type RefusedEntry,
  type Result,
} from '@repo/contracts';
import { isInactiveRefusal } from '../../accounts/domain/active-period';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { makeCorrection, type Correction } from '../domain/correction';
import { editedDraft, isBothSidesRefusal, type EntriesChange } from '../domain/entries-change';
import { checkedMemo, checkedTitle, entryNotFound } from '../domain/entry';
import { checkReversible } from '../domain/reversal';
import { type EntryRepository } from '../ports/entry-repository';
import { type UnitOfWork } from '../ports/unit-of-work';
import { entriesRefusal, isEntriesRefusal, type EntriesRefusal } from './entries-refusal';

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
    const distinct = [...new Set(ids)].toSorted();

    const planned = async (transactional: EntryRepository): Promise<Result<readonly Correction[], DomainError>> => {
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
          refused.push({ id, error: entryNotFound(id).error });
          continue;
        }
        const { entry, reversed } = found;
        const reversible = checkReversible(entry, reversed);
        if (!reversible.ok) {
          refused.push({ id, error: reversible.error });
          continue;
        }
        const edit = editedDraft(entry, change);
        if (!edit.ok) {
          refused.push({ id, error: edit.error, meetsOnBothSides: isBothSidesRefusal(edit.error) });
          continue;
        }
        const draft = edit.value;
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
          const { error } = correction;
          refused.push({ id, error, inactive: isInactiveRefusal(error) ? error.inactive : undefined });
        }
      }
      if (refused.length > 0) {
        return err(entriesRefusal(refused, 'edited'));
      }
      return ok(corrections);
    };

    const edited = await unitOfWork.run(async (transactional): Promise<Result<number, DomainError>> => {
      const corrections = await planned(transactional);
      if (!corrections.ok) {
        return corrections;
      }
      const saved = await transactional.saveCorrections(userId.value, corrections.value);
      return saved.ok ? ok(corrections.value.length) : saved;
    });
    if (edited.ok || edited.error.code !== 'CONFLICT' || isEntriesRefusal(edited.error)) {
      return edited;
    }
    const reread = await unitOfWork.run(planned);
    return reread.ok ? edited : reread;
  };
}
