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

export type AwaitedStepFocus = {
  readonly expect: (focus: StepFocus, shown: string) => void;
  readonly forget: () => void;
  readonly claim: (place: string) => StepFocus | undefined;
};

export function createStepFocus(): AwaitedStepFocus {
  let awaited: StepFocus | undefined;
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

export const STEP_FOCUS = createStepFocus();
