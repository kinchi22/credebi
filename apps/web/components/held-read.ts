export type SectionRead<Data> = { readonly outcome: 'read'; readonly data: Data } | { readonly outcome: 'missed' };

export type HeldRead<Data> = {
  readonly read: SectionRead<Data>;
  readonly data: Data | undefined;
  readonly missedRefreshes: number;
};

export function heldAfter<Data>(held: HeldRead<Data> | undefined, read: SectionRead<Data>): HeldRead<Data> {
  if (held?.read === read) {
    return held;
  }
  if (read.outcome === 'read') {
    return { read, data: read.data, missedRefreshes: 0 };
  }
  return { read, data: held?.data, missedRefreshes: (held?.missedRefreshes ?? 0) + 1 };
}
