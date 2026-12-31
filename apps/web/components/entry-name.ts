import { type EntryId, type PostedEntry } from '@repo/contracts';

const nameOf = (entry: PostedEntry): string =>
  `${entry.entryDate} ${entry.title === '' ? entry.memo : entry.title}`;

export const listedNames = (entries: readonly PostedEntry[], ids: ReadonlySet<EntryId>): readonly string[] =>
  entries.filter((entry) => ids.has(entry.id)).map(nameOf);

export const namesOf = (entries: readonly PostedEntry[], ids: ReadonlySet<EntryId>): string =>
  listedNames(entries, ids).join(', ');
