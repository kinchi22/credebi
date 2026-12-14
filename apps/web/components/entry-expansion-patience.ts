export const TRANSITION_PATIENCE_MS = 300;

export type RunningTransition = {
  readonly finished: Promise<unknown>;
  readonly skipTransition: () => void;
};

export type PatientTransition = {
  readonly start: (update: () => void) => RunningTransition;
  readonly apply: () => void;
  readonly wait: (run: () => void, ms: number) => () => void;
  readonly done: () => void;
};

export function applyWithinPatience({ start, apply, wait, done }: PatientTransition): void {
  let applied = false;
  const applyOnce = (): void => {
    if (applied) return;
    applied = true;
    apply();
  };
  const transition = start(applyOnce);
  const stopWaiting = wait(() => {
    if (applied) return;
    transition.skipTransition();
    applyOnce();
  }, TRANSITION_PATIENCE_MS);
  transition.finished
    .catch(() => undefined)
    .finally(() => {
      stopWaiting();
      done();
    });
}
