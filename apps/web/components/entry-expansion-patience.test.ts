import { describe, expect, it, vi } from 'vitest';
import { applyWithinPatience, TRANSITION_PATIENCE_MS } from './entry-expansion-patience';

function harness() {
  const log: string[] = [];
  let update: (() => void) | undefined;
  let timer: (() => void) | undefined;
  let waitedMs = 0;
  let finish: () => void = () => undefined;
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const cancel = vi.fn(() => {
    timer = undefined;
  });
  applyWithinPatience({
    start: (callback) => {
      update = callback;
      return { finished, skipTransition: () => log.push('skipped') };
    },
    apply: () => log.push('applied'),
    wait: (run, ms) => {
      timer = run;
      waitedMs = ms;
      return cancel;
    },
    done: () => log.push('done'),
  });
  return {
    log,
    cancel,
    runUpdate: () => update?.(),
    fireTimer: () => timer?.(),
    waitedMs: () => waitedMs,
    finish,
  };
}

describe('applyWithinPatience', () => {
  it('lets a transition that starts in time animate, without skipping it', async () => {
    const run = harness();
    run.runUpdate();
    run.fireTimer();
    run.finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(run.log).toEqual(['applied', 'done']);
    expect(run.cancel).toHaveBeenCalledTimes(1);
  });

  it('skips a stalled transition and applies the change once at the end of the patience', () => {
    const run = harness();
    expect(run.log).toEqual([]);
    run.fireTimer();
    expect(run.waitedMs()).toBe(TRANSITION_PATIENCE_MS);
    expect(run.log).toEqual(['applied', 'skipped']);
  });

  it('applies the change only once when the stalled transition runs its update afterwards', () => {
    const run = harness();
    run.fireTimer();
    run.runUpdate();
    run.runUpdate();
    expect(run.log).toEqual(['applied', 'skipped']);
  });

  it('clears the names when the transition finishes even if it was skipped', async () => {
    const run = harness();
    run.fireTimer();
    run.finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(run.log).toEqual(['applied', 'skipped', 'done']);
  });

  it('still applies the change when skipping the stalled transition throws', () => {
    const log: string[] = [];
    let timer: (() => void) | undefined;
    applyWithinPatience({
      start: () => ({
        finished: new Promise(() => undefined),
        skipTransition: () => {
          throw new Error('cannot skip');
        },
      }),
      apply: () => log.push('applied'),
      wait: (run) => {
        timer = run;
        return () => undefined;
      },
      done: () => log.push('done'),
    });
    expect(() => timer?.()).not.toThrow();
    expect(log).toEqual(['applied', 'done']);
  });

  it('applies the change when a transition ends without ever running its update', async () => {
    const run = harness();
    run.finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(run.log).toEqual(['applied', 'done']);
  });

  it('applies the change when starting a transition throws', () => {
    const log: string[] = [];
    applyWithinPatience({
      start: () => {
        throw new Error('no transition');
      },
      apply: () => log.push('applied'),
      wait: () => () => log.push('cancelled'),
      done: () => log.push('done'),
    });
    expect(log).toEqual(['cancelled', 'applied', 'done']);
  });
});
