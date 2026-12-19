import { type PostedEntry } from '@repo/contracts';
import { duringComposition, type ComposingKey } from './composition';

export type EntryKey = PostedEntry['id'];

export type SelectionKey = Pick<KeyboardEvent, 'defaultPrevented'> & ComposingKey;

export type Clickable = { readonly closest: (selector: string) => unknown };

const OWN_CONTROLS = 'a, button, input, textarea, select, dialog';

export const selectionAmong = (selected: ReadonlySet<EntryKey>, loaded: readonly PostedEntry[]): ReadonlySet<EntryKey> =>
  new Set(loaded.filter((entry) => selected.has(entry.id)).map((entry) => entry.id));

export function selectionAfterToggle(selected: ReadonlySet<EntryKey>, id: EntryKey): ReadonlySet<EntryKey> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export function selectionAfterRange(
  selected: ReadonlySet<EntryKey>,
  loaded: readonly PostedEntry[],
  from: EntryKey | undefined,
  to: EntryKey,
): ReadonlySet<EntryKey> {
  const start = loaded.findIndex((entry) => entry.id === from);
  const end = loaded.findIndex((entry) => entry.id === to);
  if (start === -1 || end === -1) return new Set(selected).add(to);
  const next = new Set(selected);
  for (const entry of loaded.slice(Math.min(start, end), Math.max(start, end) + 1)) next.add(entry.id);
  return next;
}

export const allSelected = (loaded: readonly PostedEntry[]): ReadonlySet<EntryKey> =>
  new Set(loaded.map((entry) => entry.id));

export const startsSelection = (target: Clickable): boolean => target.closest(OWN_CONTROLS) === null;

export const leavesOnEscape = (event: SelectionKey, dialogOpen: boolean): boolean =>
  event.key === 'Escape' && !event.defaultPrevented && !dialogOpen && duringComposition(event, false) === 'none';
