import { type AccountOutput, type EntryId, type PostedEntry } from '@repo/contracts';
import { isActiveOn } from '@repo/core/accounts';

export type TextChange = { readonly mode: 'keep' | 'set' | 'clear'; readonly text: string };

export type BulkChange = {
  readonly day: string;
  readonly dayUnusable: boolean;
  readonly title: TextChange;
  readonly memo: TextChange;
  readonly from: string;
  readonly to: string;
};

export const UNCHANGED_TEXT: TextChange = { mode: 'keep', text: '' };

export const NO_CHANGE: BulkChange = {
  day: '',
  dayUnusable: false,
  title: UNCHANGED_TEXT,
  memo: UNCHANGED_TEXT,
  from: '',
  to: '',
};

const textAfter = ({ mode, text }: TextChange, own: string): string => {
  if (mode === 'clear') return '';
  return mode === 'set' && text.trim() !== '' ? text.trim() : own;
};

const editedEntry = (entry: PostedEntry, change: BulkChange): PostedEntry => ({
  ...entry,
  entryDate: change.day === '' ? entry.entryDate : change.day,
  title: textAfter(change.title, entry.title),
  memo: textAfter(change.memo, entry.memo),
  lines:
    change.from === '' || change.to === ''
      ? entry.lines
      : entry.lines.map((line) => (line.account === change.from ? { ...line, account: change.to as typeof line.account } : line)),
});

const differs = (before: PostedEntry, after: PostedEntry): boolean =>
  before.entryDate !== after.entryDate ||
  before.title !== after.title ||
  before.memo !== after.memo ||
  before.lines.some((line, index) => line.account !== after.lines[index]?.account);

const onBothSides = (entry: PostedEntry, account: string): boolean =>
  new Set(entry.lines.filter((line) => line.account === account).map((line) => line.side)).size === 2;

export const changedBy = (entries: readonly PostedEntry[], change: BulkChange): readonly PostedEntry[] =>
  entries.filter((entry) => differs(entry, editedEntry(entry, change)));

export type InvalidEntry = { readonly entry: PostedEntry; readonly reason: string };

export function invalidAfter(
  entries: readonly PostedEntry[],
  change: BulkChange,
  accounts: readonly AccountOutput[],
): readonly InvalidEntry[] {
  return changedBy(entries, change).flatMap((entry) => {
    const after = editedEntry(entry, change);
    const inactive = accounts.filter(
      (account) => after.lines.some((line) => line.account === account.id) && !isActiveOn(account, after.entryDate),
    );
    const reasons = inactive.map((account) => `${account.name} is not active on ${change.day === '' ? "the entry's date" : after.entryDate}`);
    if (change.to !== '' && onBothSides(after, change.to) && !onBothSides(entry, change.to)) {
      const name = accounts.find((account) => account.id === change.to)?.name ?? '';
      reasons.push(`${name} would be both the debit and the credit account`);
    }
    return reasons.map((reason) => ({ entry, reason }));
  });
}

export type Refusal =
  | { readonly kind: 'refused'; readonly invalid: readonly InvalidEntry[]; readonly gone: readonly PostedEntry[] }
  | { readonly kind: 'failed' }
  | { readonly kind: 'tooLong'; readonly message: string };

export const entryName = (entry: PostedEntry): string =>
  `${entry.entryDate} ${entry.title === '' ? entry.memo : entry.title}`;

export type NamedAccount = { readonly account: AccountOutput; readonly entries: number };

export const accountsNamedBy = (
  entries: readonly PostedEntry[],
  accounts: readonly AccountOutput[],
): readonly NamedAccount[] =>
  accounts
    .map((account) => ({
      account,
      entries: entries.filter((entry) => entry.lines.some((line) => line.account === account.id)).length,
    }))
    .filter(({ entries: count }) => count > 0);

export const nowIn = (entries: readonly PostedEntry[], read: (entry: PostedEntry) => string, noun: string): string => {
  const values = new Set(entries.map(read));
  const [only] = values;
  if (values.size !== 1 || only === undefined) return `${String(values.size)} different ${noun}`;
  return only === '' ? 'empty on all' : `${only} on all`;
};

export type GoneIds = ReadonlySet<EntryId>;
