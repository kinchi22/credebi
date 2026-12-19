import { type PostedEntry } from '@repo/contracts';
import { duringComposition, type ComposingKey } from './composition';

export type EntryKey = PostedEntry['id'];

export type SelectionKey = Pick<KeyboardEvent, 'defaultPrevented'> & ComposingKey;

export type Clickable = { readonly closest: (selector: string) => unknown };

const OWN_CONTROLS = 'a, button, input, textarea, select, dialog';

export type Selection = {
  readonly selected: ReadonlySet<EntryKey>;
  readonly rangeStart: EntryKey | undefined;
};

export const noSelection: Selection = { selected: new Set(), rangeStart: undefined };

export function selectionAmong(selection: Selection, loaded: readonly PostedEntry[]): Selection {
  const loadedIds = new Set(loaded.map((entry) => entry.id));
  const gone = new Set([...selection.selected].filter((id) => !loadedIds.has(id)));
  return gone.size === 0 ? selection : selectionWithout(selection, gone);
}

export function selectionAfterToggle(selection: Selection, id: EntryKey): Selection {
  const selected = new Set(selection.selected);
  if (selected.delete(id)) return { selected, rangeStart: undefined };
  return { selected: selected.add(id), rangeStart: id };
}

export function selectionAfterRange(selection: Selection, loaded: readonly PostedEntry[], id: EntryKey): Selection {
  const ends = [selection.rangeStart, id];
  const marked = loaded.map((entry) => ends.includes(entry.id));
  const span = loaded.slice(marked.indexOf(true), marked.lastIndexOf(true) + 1);
  const selected = new Set([...selection.selected, id, ...span.map((entry) => entry.id)]);
  return { selected, rangeStart: id };
}

export const selectionAfterAll = (selection: Selection, loaded: readonly PostedEntry[]): Selection => ({
  selected: new Set(loaded.map((entry) => entry.id)),
  rangeStart: selection.rangeStart,
});

export function selectionWithout(selection: Selection, removed: ReadonlySet<EntryKey>): Selection {
  const selected = new Set([...selection.selected].filter((id) => !removed.has(id)));
  return { selected, rangeStart: [...selected].find((id) => id === selection.rangeStart) };
}

export type SpaceKey = Pick<KeyboardEvent, 'key' | 'shiftKey' | 'repeat'>;

export const shiftOfSpace = (event: SpaceKey, recorded: boolean | null): boolean | null =>
  event.key === ' ' && !event.repeat ? event.shiftKey : recorded;

export const rangeOfActivation = (shiftOfSpaceKeydown: boolean | null, click: object): boolean =>
  shiftOfSpaceKeydown ?? ('shiftKey' in click && click.shiftKey === true);

export const startsSelection = (target: Clickable): boolean => target.closest(OWN_CONTROLS) === null;

export const leavesOnEscape = (event: SelectionKey, dialogOpen: boolean): boolean =>
  event.key === 'Escape' && !event.defaultPrevented && !dialogOpen && duringComposition(event, false) === 'none';
