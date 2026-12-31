import { type TrendUnit } from '@repo/contracts';
import { type PeriodDirection } from '@repo/core/entries';

export type StepFocus = {
  readonly place: string;
  readonly direction: PeriodDirection;
  readonly options: FocusOptions;
};

export function placeOf(screen: string, query: Iterable<readonly [string, unknown]>): string {
  const params = new URLSearchParams(Array.from(query, ([name, value]) => [name, String(value)]));
  return `${screen}?${params.toString()}`;
}

export type UnitFocus = {
  readonly place: string;
  readonly unit: TrendUnit;
  readonly options: FocusOptions;
};

export type AwaitedFocus<Focus extends { readonly place: string }> = {
  readonly expect: (focus: Focus, shown: string) => void;
  readonly forget: () => void;
  readonly claim: (place: string) => Focus | undefined;
};

export function createAwaitedFocus<Focus extends { readonly place: string }>(): AwaitedFocus<Focus> {
  let awaited: Focus | undefined;
  return {
    expect: (focus, shown) => {
      awaited = focus.place === shown ? undefined : focus;
    },
    forget: () => {
      awaited = undefined;
    },
    claim: (place) => {
      const held = awaited;
      awaited = undefined;
      return held?.place === place ? held : undefined;
    },
  };
}

export const STEP_FOCUS = createAwaitedFocus<StepFocus>();

export const UNIT_FOCUS = createAwaitedFocus<UnitFocus>();
