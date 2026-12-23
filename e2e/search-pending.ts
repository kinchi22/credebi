import { expect, type Locator, type Page, type Request, type Route } from '@playwright/test';
import { showTrend, fromMonth, toMonth } from './assets-and-liabilities-trend';
import { reportDate } from './assets-and-liabilities';
import { INVALID_DAY, INVALID_MONTH } from './day-input';
import { fromField, search } from './entry-search';
import { entrySearchForm } from './entries';
import { periodFrom, periodTo, showStatement } from './income-statement';
import { type Language } from './language';
import { REPORT_PAGES, type ReportPageView } from './progressive-pages';

export type PendingScreen = {
  readonly view: ReportPageView;
  readonly labels: Readonly<Record<Language, string>>;
  readonly pendingNames: Readonly<Record<Language, string>>;
  readonly enterField: (page: Page) => Locator;
  readonly requiredField: (page: Page) => Locator;
  readonly invalid: string;
  readonly reversed?: (page: Page) => Promise<void>;
  readonly refusedPath?: string;
  readonly hasPresets: boolean;
};

const SEARCHING: Readonly<Record<Language, string>> = {
  en: 'Searching...',
  ko: '\uAC80\uC0C9 \uC911...',
  ja: '\u691C\u7D22\u4E2D...',
};

const LOADING: Readonly<Record<Language, string>> = {
  en: 'Loading...',
  ko: '\uC870\uD68C \uC911...',
  ja: '\u8AAD\u307F\u8FBC\u307F\u4E2D...',
};

const SEARCH: Readonly<Record<Language, string>> = { en: 'Search', ko: '\uAC80\uC0C9', ja: '\u691C\u7D22' };

const SHOW: Readonly<Record<Language, string>> = { en: 'Show', ko: '\uC870\uD68C', ja: '\u8868\u793A' };

function viewNamed(name: string): ReportPageView {
  const view = REPORT_PAGES.find((each) => each.name === name);
  if (view === undefined) throw new Error(`${name} is not one of the report pages`);
  return view;
}

export const ENTRY_SEARCH_PENDING: PendingScreen = {
  view: viewNamed('Entry search'),
  labels: SEARCH,
  pendingNames: SEARCHING,
  enterField: (page) => entrySearchForm(page).getByLabel('Memo', { exact: true }),
  requiredField: fromField,
  invalid: INVALID_DAY,
  reversed: (page) => search(page, { from: '2026-06-30', to: '2026-06-01' }),
  hasPresets: true,
};

export const PENDING_SCREENS: readonly PendingScreen[] = [
  ENTRY_SEARCH_PENDING,
  {
    view: viewNamed('Income statement'),
    labels: SHOW,
    pendingNames: LOADING,
    enterField: periodTo,
    requiredField: periodFrom,
    invalid: INVALID_DAY,
    reversed: (page) => showStatement(page, '2026-06-30', '2026-06-01'),
    hasPresets: true,
  },
  {
    view: viewNamed('Assets and liabilities'),
    labels: SHOW,
    pendingNames: LOADING,
    enterField: reportDate,
    requiredField: reportDate,
    invalid: INVALID_DAY,
    refusedPath: '/assets-and-liabilities?date=2026-02-30',
    hasPresets: false,
  },
  {
    view: viewNamed('Assets and liabilities trend'),
    labels: SHOW,
    pendingNames: LOADING,
    enterField: toMonth,
    requiredField: fromMonth,
    invalid: INVALID_MONTH,
    reversed: (page) => showTrend(page, '2026-06', '2026-04'),
    hasPresets: true,
  },
];

export const searchForm = (page: Page): Locator => page.getByRole('main').getByRole('form');

export const submitButton = (page: Page): Locator => searchForm(page).locator('button[type="submit"]');

export async function waitUntilHydrated(page: Page): Promise<void> {
  await expect
    .poll(() =>
      submitButton(page).evaluate((button: object) => Object.keys(button).some((key) => key.startsWith('__reactProps'))),
    )
    .toBe(true);
}

export async function openHydrated(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await waitUntilHydrated(page);
}

type Shown = { readonly label: boolean; readonly icon: boolean };

type Rendered = {
  readonly checkVisibility: (options: { opacityProperty: boolean; visibilityProperty: boolean }) => boolean;
};

type ButtonNode = Rendered & {
  readonly childNodes: ArrayLike<ButtonNode>;
  readonly nodeType: number;
  readonly textContent: string | null;
  readonly parentElement: Rendered | null;
  readonly querySelectorAll: (selector: string) => ArrayLike<Rendered & { getBoundingClientRect: () => { width: number } }>;
};

function shownIn(button: ButtonNode, label: string): Shown {
  const visible = { opacityProperty: true, visibilityProperty: true };
  const textShown = (node: ButtonNode): boolean => {
    if (node.nodeType === 3) {
      return node.textContent?.trim() === label && (node.parentElement?.checkVisibility(visible) ?? false);
    }
    return Array.from(node.childNodes).some(textShown);
  };
  const icons = Array.from(button.querySelectorAll('svg:has(path[d="M12 3a9 9 0 1 0 9 9"])'));
  return {
    label: textShown(button),
    icon: icons.some((icon) => icon.checkVisibility(visible) && icon.getBoundingClientRect().width === 24),
  };
}

const shownOn = (button: Locator, label: string): Promise<Shown> => button.evaluate(shownIn, label);

export async function expectPending(page: Page, screen: PendingScreen, language: Language = 'en'): Promise<void> {
  const button = submitButton(page);
  await expect(button).toBeDisabled();
  await expect.poll(() => shownOn(button, screen.labels[language])).toEqual({ label: false, icon: true });
  await expect(button).toHaveCSS('opacity', '1');
}

export async function expectReady(page: Page, screen: PendingScreen, language: Language = 'en'): Promise<void> {
  const button = submitButton(page);
  await expect(button).toBeEnabled();
  await expect(button).toHaveAccessibleName(screen.labels[language]);
  await expect.poll(() => shownOn(button, screen.labels[language])).toEqual({ label: true, icon: false });
  await expect(searchForm(page).getByRole('status').filter({ hasText: screen.pendingNames[language] })).toHaveCount(0);
}

const isNavigation = (request: Request, path: string): boolean => {
  const headers = request.headers();
  return (
    new URL(request.url()).pathname === path &&
    request.method() === 'GET' &&
    headers['next-router-prefetch'] === undefined &&
    headers['next-router-segment-prefetch'] === undefined &&
    (request.resourceType() === 'document' || headers['rsc'] !== undefined)
  );
};

export type HeldNavigations = {
  readonly sent: () => number;
  readonly release: () => Promise<void>;
};

const answer = async (route: Route): Promise<void> => {
  await route.fulfill({ response: await route.fetch() });
};

export async function holdNavigations(
  page: Page,
  screen: PendingScreen,
  { only = Number.POSITIVE_INFINITY }: { readonly only?: number } = {},
): Promise<HeldNavigations> {
  const path = new URL(screen.view.pathWithoutQuery, 'http://app').pathname;
  const held: Route[] = [];
  let sent = 0;
  let open = false;
  await page.route(
    (url) => url.pathname === path,
    async (route) => {
      if (!isNavigation(route.request(), path)) {
        await route.fallback();
        return;
      }
      sent += 1;
      if (open || sent > only) {
        await route.fallback();
        return;
      }
      held.push(route);
    },
  );
  return {
    sent: () => sent,
    release: async () => {
      open = true;
      await Promise.all(held.splice(0).map((route) => answer(route).catch(() => undefined)));
    },
  };
}
