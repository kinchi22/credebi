export type ServedState = {
  readonly justArrived: boolean;
  readonly missedRefreshes: number;
};

export type PagedReload<Item> =
  | { readonly kind: 'reread'; readonly through: Item }
  | { readonly kind: 'show-served' }
  | { readonly kind: 'stay-empty' };

export function reloadOf<Item>(shown: readonly Item[], served: ServedState): PagedReload<Item> {
  const through = shown.at(-1);
  if (through !== undefined) {
    return { kind: 'reread', through };
  }
  const servedAreCurrent = served.justArrived && served.missedRefreshes === 0;
  return { kind: servedAreCurrent ? 'show-served' : 'stay-empty' };
}
