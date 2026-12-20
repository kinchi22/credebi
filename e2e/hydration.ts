import { type Locator, type Page, type Route } from '@playwright/test';

const SCRIPTS = '**/_next/static/**/*.js';

export const SHOWN_AFTER_MS = 300;

export type HeldScripts = { readonly release: () => Promise<void> };

export async function holdScripts(page: Page): Promise<HeldScripts> {
  const held: Route[] = [];
  const hold = (route: Route): void => {
    held.push(route);
  };
  await page.route(SCRIPTS, hold);
  return {
    release: async () => {
      await page.unroute(SCRIPTS, hold);
      await Promise.all(held.splice(0).map((route) => route.continue()));
    },
  };
}

export const loadingStatus = (scope: Page | Locator): Locator =>
  scope.getByRole('status').filter({ hasText: 'Loading\u2026' });

export const loadingIndicator = (scope: Page | Locator): Locator =>
  scope.getByTestId('loading-indicator');

export async function msBetweenFirstPaintAndIndicator(page: Page): Promise<number> {
  return page.evaluate<number>(`new Promise((resolve) => {
    const paint = performance.getEntriesByName('first-contentful-paint')[0];
    const from = paint === undefined ? 0 : paint.startTime;
    const look = () => {
      const element = document.querySelector('[data-testid="loading-indicator"]');
      if (element !== null && Number(getComputedStyle(element).opacity) > 0) resolve(performance.now() - from);
      else requestAnimationFrame(look);
    };
    look();
  })`);
}

export async function typeWhereClicked(page: Page, field: Locator, text: string): Promise<void> {
  await field.click({ force: true });
  await page.keyboard.type(text);
}
