import { type PostedEntry } from '@repo/contracts';

export const nameOf = (entry: PostedEntry): string =>
  `${entry.entryDate} ${entry.title === '' ? entry.memo : entry.title}`;
