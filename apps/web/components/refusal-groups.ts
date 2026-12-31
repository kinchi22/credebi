import { type EntryId, type PostedEntry, type RefusedEntries } from '@repo/contracts';
import { isGone } from '@repo/core/entries';
import { listedNames } from './entry-name';

export type RefusalGroup = { readonly names: readonly string[] } & (
  | { readonly kind: 'gone' | 'bothSides' | 'other' }
  | { readonly kind: 'inactive'; readonly account: string; readonly day: string | undefined }
);

type Refused = RefusedEntries['refused'];

const idsOf = (refused: Refused): ReadonlySet<EntryId> => new Set(refused.map(({ id }) => id));

export const goneIds = (refused: Refused): ReadonlySet<EntryId> => idsOf(refused.filter(({ code }) => isGone(code)));

export function refusalGroups(
  entries: readonly PostedEntry[],
  refused: Refused,
  newDay: string | undefined,
): readonly RefusalGroup[] {
  const namesIn = (held: Refused): readonly string[] => listedNames(entries, idsOf(held));
  const accounts = new Set(refused.flatMap(({ inactive }) => inactive ?? []));
  const gone = namesIn(refused.filter(({ code }) => isGone(code)));
  const bothSides = namesIn(refused.filter(({ meetsOnBothSides }) => meetsOnBothSides));
  const other = namesIn(
    refused.filter(
      ({ code, inactive, meetsOnBothSides }) => !isGone(code) && inactive === undefined && !meetsOnBothSides,
    ),
  );
  const groups: readonly RefusalGroup[] = [
    { kind: 'gone', names: gone },
    ...[...accounts].map((account) => ({
      kind: 'inactive' as const,
      account,
      day: newDay,
      names: namesIn(refused.filter(({ inactive }) => inactive?.includes(account))),
    })),
    { kind: 'bothSides', names: bothSides },
    { kind: 'other', names: other },
  ];
  return groups.filter(({ names }) => names.length > 0);
}
