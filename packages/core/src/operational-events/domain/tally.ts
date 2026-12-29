import { CATALOG, type OperationalEventName } from './catalog';

export type Occurrence = {
  readonly event: OperationalEventName;
  readonly count: number;
  readonly suppressed: number;
};

export type Tally = {
  readonly record: (event: OperationalEventName, at: number, threshold?: number) => Occurrence | undefined;
};

type State = {
  hits: number[];
  suppressedUntil: number;
  suppressed: number;
};

export function createTally(): Tally {
  const states = new Map<OperationalEventName, State>();

  return {
    record: (event, at, override) => {
      const { threshold: cataloged, windowMs, suppressionMs } = CATALOG[event];
      const threshold = override ?? cataloged;
      const state = states.get(event) ?? {
        hits: new Array<number>(),
        suppressedUntil: 0,
        suppressed: 0,
      };
      states.set(event, state);

      state.hits = [...state.hits.filter((hit) => at - hit < windowMs), at];

      if (suppressionMs > 0 && at < state.suppressedUntil) {
        state.suppressed += 1;
        return undefined;
      }
      if (state.hits.length < threshold) return undefined;

      const occurrence = { event, count: state.hits.length, suppressed: state.suppressed };
      state.hits.length = 0;
      state.suppressed = 0;
      state.suppressedUntil = at + suppressionMs;
      return occurrence;
    },
  };
}
