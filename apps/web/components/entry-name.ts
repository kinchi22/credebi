import { type EntryId, type PostedEntry } from '@repo/contracts';

const nameOf = (entry: PostedEntry): string =>
  `${entry.entryDate} ${entry.title === '' ? entry.memo : entry.title}`;

export const namesOf = (entries: readonly PostedEntry[], ids: ReadonlySet<EntryId>): string =>
  entries
    .filter((entry) => ids.has(entry.id))
    .map(nameOf)
    .join(', ');
