import { type PostedEntry, type RefusedEntries } from '@repo/contracts';
import { isGone } from '@repo/core/entries';
import { listedNames } from './entry-name';

export type RefusalGroup = {
  readonly inactive: string | undefined;
  readonly names: readonly string[];
};

export function refusalGroups(
  entries: readonly PostedEntry[],
  refused: RefusedEntries['refused'],
): readonly RefusalGroup[] {
  const gone = refused.filter(({ code }) => isGone(code));
  const accounts = new Set(refused.flatMap(({ inactive }) => (inactive === undefined ? [] : [inactive])));
  const group = (inactive: string | undefined, held: RefusedEntries['refused']): RefusalGroup => ({
    inactive,
    names: listedNames(entries, new Set(held.map(({ id }) => id))),
  });
  return [
    ...(gone.length === 0 ? [] : [group(undefined, gone)]),
    ...[...accounts].map((account) =>
      group(account, refused.filter(({ inactive }) => inactive === account)),
    ),
  ];
}
