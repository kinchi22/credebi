import { type PostedEntry } from '@repo/contracts';
import { duringComposition, type ComposingKey } from './composition';

export type EntryKey = PostedEntry['id'];

export type SelectionKey = Pick<KeyboardEvent, 'defaultPrevented'> & ComposingKey;

export type Clickable = { readonly closest: (selector: string) => unknown };

const OWN_CONTROLS = 'a, button, input, textarea, select, dialog';

export type Selection = {
  readonly selected: ReadonlySet<EntryKey>;
  readonly rangeStart: EntryKey | undefined;
  readonly rangeDeselects: boolean;
};

export const noSelection: Selection = { selected: new Set(), rangeStart: undefined, rangeDeselects: false };

const selectionOf = (selected: ReadonlySet<EntryKey>, rangeStart: EntryKey, rangeDeselects: boolean): Selection =>
  selected.size === 0 ? noSelection : { selected, rangeStart, rangeDeselects };

export function selectionAmong(selection: Selection, loaded: readonly PostedEntry[]): Selection {
  const loadedIds = new Set(loaded.map((entry) => entry.id));
  const gone = new Set([...selection.selected].filter((id) => !loadedIds.has(id)));
  const { rangeStart } = selection;
  const startGone = rangeStart !== undefined && !loadedIds.has(rangeStart) && !selection.selected.has(rangeStart);
  if (gone.size === 0 && !startGone) return selection;
  const kept = selectionWithout(selection, gone);
  return startGone ? { selected: kept.selected, rangeStart: undefined, rangeDeselects: false } : kept;
}

export function selectionAfterToggle(selection: Selection, id: EntryKey): Selection {
  const selected = new Set(selection.selected);
  if (selected.delete(id)) return selectionOf(selected, id, true);
  return selectionOf(selected.add(id), id, false);
}

export function selectionAfterRange(selection: Selection, loaded: readonly PostedEntry[], id: EntryKey): Selection {
  const { rangeStart } = selection;
  const startLoaded = loaded.some((entry) => entry.id === rangeStart);
  if (!startLoaded && selection.rangeDeselects) return selectionOf(new Set([...selection.selected, id]), id, false);
  const ends = [rangeStart, id];
  const marked = loaded.map((entry) => ends.includes(entry.id));
  const span = new Set([id, ...loaded.slice(marked.indexOf(true), marked.lastIndexOf(true) + 1).map((entry) => entry.id)]);
  if (selection.rangeDeselects) {
    return selectionOf(new Set([...selection.selected].filter((selectedId) => !span.has(selectedId))), id, true);
  }
  return selectionOf(new Set([...selection.selected, ...span]), id, false);
}

export const selectionAfterAll = (selection: Selection, loaded: readonly PostedEntry[]): Selection => ({
  ...selection,
  selected: new Set(loaded.map((entry) => entry.id)),
});

export function selectionWithout(selection: Selection, removed: ReadonlySet<EntryKey>): Selection {
  const selected = new Set([...selection.selected].filter((id) => !removed.has(id)));
  if (selected.size === 0) return noSelection;
  const keepsStart = selection.rangeDeselects || [...selected].some((id) => id === selection.rangeStart);
  return { ...selection, selected, rangeStart: keepsStart ? selection.rangeStart : undefined };
}

export type SpaceKey = Pick<KeyboardEvent, 'key' | 'shiftKey' | 'repeat'>;

export const shiftOfSpace = (event: SpaceKey, recorded: boolean | null): boolean | null =>
  event.key === ' ' && !event.repeat ? event.shiftKey : recorded;

export const rangeOfActivation = (shiftOfSpaceKeydown: boolean | null, click: object): boolean =>
  shiftOfSpaceKeydown ?? ('shiftKey' in click && click.shiftKey === true);

export const startsSelection = (target: Clickable): boolean => target.closest(OWN_CONTROLS) === null;

export const leavesOnEscape = (event: SelectionKey, dialogOpen: boolean): boolean =>
  event.key === 'Escape' && !event.defaultPrevented && !dialogOpen && duringComposition(event, false) === 'none';
