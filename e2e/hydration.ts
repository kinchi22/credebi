import { type Locator, type Page, type Route } from '@playwright/test';
import { type Language } from './language';

const SCRIPTS = '**/_next/static/**/*.js';

export const SHOWN_AFTER_MS = 300;

export const FRAME_MS = 17;

export const FRAMES_OF_SLACK = 2;

export const INDICATOR_LATEST_MS = 800;

export const HELD_MESSAGE: Readonly<Record<Language, string>> = {
  en: 'Loading\u2026',
  ko: '\uBD88\uB7EC\uC624\uB294 \uC911\u2026',
  ja: '\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026',
};

export type HeldScripts = { readonly release: () => Promise<void> };

export async function holdScripts(page: Page): Promise<HeldScripts> {
  const heldRoutes: Route[] = [];
  let released = false;
  const keep = async (route: Route): Promise<void> => {
    if (released) await route.continue();
    else heldRoutes.push(route);
  };
  await page.route(SCRIPTS, keep);
  return {
    release: async () => {
      released = true;
      await Promise.all(heldRoutes.splice(0).map((route) => route.continue()));
      await page.unroute(SCRIPTS, keep);
    },
  };
}

export const loadingStatus = (page: Page, language: Language = 'en'): Locator =>
  page.getByRole('status').filter({ hasText: HELD_MESSAGE[language] });

export type FrameTimes = {
  readonly formNotShown: number | null;
  readonly formShown: number | null;
  readonly indicatorVisible: number | null;
  readonly indicatorStartTime: number | null;
};

export async function watchFrames(page: Page, formName: string): Promise<void> {
  await page.addInitScript(`(() => {
    const times = { formNotShown: null, formShown: null, indicatorVisible: null, indicatorStartTime: null };
    window.__frameTimes = times;
    const nameOf = (form) =>
      form.getAttribute('aria-label') ??
      (form.getAttribute('aria-labelledby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
        .trim();
    const look = (now) => {
      const form = [...document.querySelectorAll('form')].find((each) => nameOf(each) === ${JSON.stringify(formName)});
      if (times.formShown === null) {
        if (form !== undefined && form.getClientRects().length > 0) times.formShown = now;
        else times.formNotShown = now;
      }
      const indicator = document.querySelector('[data-testid="loading-indicator"]');
      if (
        times.indicatorVisible === null &&
        indicator !== null &&
        indicator.getClientRects().length > 0 &&
        indicator.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        Number(getComputedStyle(indicator).opacity) > 0
      ) {
        times.indicatorVisible = now;
        times.indicatorStartTime = indicator.getAnimations()[0]?.startTime ?? null;
      }
      if (times.indicatorVisible === null && now < 30000) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  })()`);
}

export const frameTimes = (page: Page): Promise<FrameTimes> => page.evaluate<FrameTimes>('window.__frameTimes');

export const indicatorLooks = (page: Page): Promise<string> =>
  page.evaluate<string>(`(() => {
    const indicator = document.querySelector('[data-testid="loading-indicator"]');
    if (indicator === null) return '';
    return [indicator, ...indicator.querySelectorAll('*')]
      .map((each) => { const style = getComputedStyle(each); return style.transform + '|' + style.rotate; })
      .join(',');
  })()`);

export async function typeWhereClicked(page: Page, field: Locator, text: string): Promise<void> {
  await field.click({ force: true });
  await page.keyboard.type(text);
}

export const statusesInsideInert = (page: Page, language: Language = 'en'): Promise<number> =>
  page.evaluate<number>(`[...document.querySelectorAll('[role="status"], output')]
    .filter((each) => (each.textContent ?? '').includes(${JSON.stringify(HELD_MESSAGE[language])}))
    .filter((each) => each.closest('[inert]') !== null).length`);

export const indicatorShowing = (page: Page): Promise<boolean> =>
  page.evaluate<boolean>(`(() => {
    const indicator = document.querySelector('[data-testid="loading-indicator"]');
    return (
      indicator !== null &&
      indicator.getClientRects().length > 0 &&
      indicator.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      Number(getComputedStyle(indicator).opacity) > 0
    );
  })()`);

export const iconShowing = (page: Page): Promise<boolean> =>
  page.evaluate<boolean>(`(() => {
    const indicator = document.querySelector('[data-testid="loading-indicator"]');
    if (indicator === null) return false;
    return [...indicator.querySelectorAll('*')].some(
      (each) =>
        each.getClientRects().length > 0 &&
        each.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        Number(getComputedStyle(each).opacity) > 0,
    );
  })()`);
