export type Identified = { readonly id: string };

export const selectionAmong = (selected: ReadonlySet<string>, loaded: readonly Identified[]): ReadonlySet<string> =>
  new Set(loaded.filter((entry) => selected.has(entry.id)).map((entry) => entry.id));

export function selectionAfterToggle(selected: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export const allSelected = (loaded: readonly Identified[]): ReadonlySet<string> => new Set(loaded.map((entry) => entry.id));
