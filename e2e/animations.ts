import { type Page } from '@playwright/test';

export type SlideFrom = 'right' | 'left' | 'none';

const SLID_AT_LEAST_PX = 8;

export const VIEW_TRANSITION_ANIMATION =
  "(animation) => String(animation.effect && animation.effect.pseudoElement).startsWith('::view-transition')";

const SLIDING = `(animation) => {
  const target = animation.effect && animation.effect.target;
  if (!(target instanceof Element)) return false;
  const panel = target.closest('[role="tabpanel"]');
  if (panel === null || panel.getClientRects().length === 0) return false;
  return animation.effect.getKeyframes().some((keyframe) => 'transform' in keyframe || 'translate' in keyframe);
}`;

const NO_SAMPLING = '() => {}';

const SAMPLING_PANELS = `() => {
  const left = (element) => (element === null ? Number.NaN : element.getBoundingClientRect().left);
  for (const panel of document.querySelectorAll('[role="tabpanel"]')) {
    if (panel.getClientRects().length === 0) continue;
    if (window.tabpanelLefts[panel.id] === undefined) window.tabpanelLefts[panel.id] = [];
    window.tabpanelLefts[panel.id].push([left(panel), left(panel.firstElementChild)]);
  }
}`;

async function install(page: Page, counted: string, sampling: string): Promise<void> {
  await page.evaluate(`(() => {
    window.animationsSeen = 0;
    window.tabpanelLefts = {};
    const seen = new WeakSet();
    const counted = ${counted};
    const sample = ${sampling};
    const look = () => {
      for (const animation of document.getAnimations()) {
        if (seen.has(animation)) continue;
        seen.add(animation);
        if (counted(animation)) window.animationsSeen += 1;
      }
      sample();
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  })()`);
}

export const recordAnimations = (page: Page, counted: string): Promise<void> =>
  install(page, counted, NO_SAMPLING);

export const recordSlides = (page: Page): Promise<void> => install(page, SLIDING, SAMPLING_PANELS);

export const resetAnimations = async (page: Page): Promise<void> => {
  await page.evaluate('(() => { window.animationsSeen = 0; window.tabpanelLefts = {}; })()');
};

export const animationsSeen = async (page: Page): Promise<number> =>
  Number(await page.evaluate('window.animationsSeen'));

const ANIMATIONS_READ_UP_TO = 500;

export const TOGGLED = 'data-toggled';

export const ON_SCREEN_BELOW = `(element, lowest) => {
  const box = element.getBoundingClientRect();
  return box.height > 0 && box.bottom > 0 && box.top >= lowest && box.top < window.innerHeight;
}`;

const NAMED_SUBJECTS = '[data-testid="entry"], [data-testid="entry-line"]';

export async function recordTransitionGroups(page: Page): Promise<void> {
  await page.evaluate(`(() => {
    const fresh = () => ({
      started: false,
      finished: false,
      names: new Set(),
      below: new Set(),
      animated: 0,
      read: false,
      sliding: new Set(),
      unmarked: false,
    });
    if (window.transitionRecord) {
      Object.assign(window.transitionRecord, fresh());
      return;
    }
    const record = fresh();
    window.transitionRecord = record;
    const named = () => [...document.querySelectorAll(${JSON.stringify(NAMED_SUBJECTS)}), document.documentElement]
      .map((element) => [element, getComputedStyle(element).viewTransitionName])
      .filter(([, name]) => name !== 'none');
    const onScreenBelow = ${ON_SCREEN_BELOW};
    const sample = () => {
      const toggled = document.querySelector('[${TOGGLED}]');
      if (!toggled) record.unmarked = true;
      const limit = toggled ? toggled.getBoundingClientRect().bottom : Number.POSITIVE_INFINITY;
      for (const [element, name] of named()) {
        record.names.add(name);
        if (element.getAttribute('data-testid') !== 'entry') continue;
        if (onScreenBelow(element, limit)) record.below.add('::view-transition-group(' + name + ')');
      }
    };
    const slides = (animation) =>
      new Set(animation.effect.getKeyframes().map((keyframe) => String(keyframe.transform))).size > 1;
    const read = () => {
      if (record.names.size > ${String(ANIMATIONS_READ_UP_TO)}) return;
      record.read = true;
      for (const animation of document.getAnimations()) {
        const pseudo = String(animation.effect && animation.effect.pseudoElement);
        if (!pseudo.startsWith('::view-transition')) continue;
        record.animated += 1;
        if (pseudo.startsWith('::view-transition-group(') && slides(animation)) record.sliding.add(pseudo);
      }
    };
    const around = (update) => async () => {
      sample();
      if (update !== undefined) await update();
      sample();
    };
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (argument) => {
      const transition =
        typeof argument === 'function'
          ? start(around(argument))
          : start({ ...argument, update: around(argument && argument.update) });
      record.started = true;
      transition.ready.then(read, () => {});
      transition.finished.then(() => { record.finished = true; }, () => { record.finished = true; });
      return transition;
    };
  })()`);
}

const recorded = async (page: Page, expression: string): Promise<number> =>
  Number(await page.evaluate(`((record) => ${expression})(window.transitionRecord)`));

export const transitionStarted = async (page: Page): Promise<boolean> =>
  (await recorded(page, 'record.started ? 1 : 0')) === 1;

export const transitionFinished = async (page: Page): Promise<boolean> =>
  (await recorded(page, 'record.finished ? 1 : 0')) === 1;

export const namedForTransition = (page: Page): Promise<number> => recorded(page, 'record.names.size');

export const animationsRead = async (page: Page): Promise<boolean> =>
  (await recorded(page, 'record.read ? 1 : 0')) === 1;

export const transitionAnimations = (page: Page): Promise<number> => recorded(page, 'record.animated');

export async function belowThatSlid(page: Page): Promise<{ readonly below: number; readonly slid: number }> {
  if ((await recorded(page, 'record.unmarked ? 1 : 0')) === 1) {
    throw new Error(`No Entry carries ${TOGGLED}, so the Entries below it cannot be told from the rest`);
  }
  return {
    below: await recorded(page, 'record.below.size'),
    slid: await recorded(page, '[...record.below].filter((name) => record.sliding.has(name)).length'),
  };
}

export const incomingFrom = async (page: Page): Promise<SlideFrom> => {
  const largest = Number(
    await page.evaluate(`(() => {
      const shown = [...document.querySelectorAll('[role="tabpanel"]')].find(
        (panel) => panel.getClientRects().length > 0,
      );
      const samples = shown === undefined ? [] : window.tabpanelLefts[shown.id] ?? [];
      const resting = samples.at(-1);
      let largest = 0;
      for (const sample of samples) {
        for (const [index, left] of sample.entries()) {
          const offset = left - resting[index];
          if (Math.abs(offset) > Math.abs(largest)) largest = offset;
        }
      }
      return largest;
    })()`),
  );
  if (Math.abs(largest) < SLID_AT_LEAST_PX) return 'none';
  return largest > 0 ? 'right' : 'left';
};
