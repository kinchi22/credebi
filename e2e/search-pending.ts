import { expect, type Locator, type Page, type Request, type Route } from '@playwright/test';
import { fromMonth, toMonth, trendRangePath } from './assets-and-liabilities-trend';
import { dated, reportDate } from './assets-and-liabilities';
import { INVALID_DAY, INVALID_MONTH } from './day-input';
import { presetChoice, openPicker, reveal } from './date-presets';
import { fromField, toField } from './entry-search';
import { entrySearchForm } from './entries';
import { periodFrom, periodTo } from './income-statement';
import { fromMonth as incomeFromMonth, incomeTrendPath, toMonth as incomeToMonth } from './income-statement-trend';
import { type Language } from './language';
import { REPORT_PAGES, type ReportPageView } from './progressive-pages';
import { ENTRY_SEARCH_PATH, INCOME_STATEMENT_PATH, rangePath } from './routes';
import { selectTab } from './tabs';
import { expectFormTakesInput } from './loading-indicator';

export type PendingScreen = {
  readonly view: ReportPageView;
  readonly labels: Readonly<Record<Language, string>>;
  readonly pendingNames: Readonly<Record<Language, string>>;
  readonly enterField: (page: Page) => Locator;
  readonly refusingField: (page: Page) => Locator;
  readonly invalid: string;
  readonly refusedText: string;
  readonly fields: Readonly<Record<string, (page: Page) => Locator>>;
  readonly refused: { readonly submitted: string } | { readonly opened: string };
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
  refusingField: fromField,
  invalid: INVALID_DAY,
  refusedText: '202609',
  fields: { from: fromField, to: toField },
  refused: { submitted: rangePath(ENTRY_SEARCH_PATH, '2026-06-30', '2026-06-01') },
  hasPresets: true,
};

export const PENDING_SCREENS: readonly PendingScreen[] = [
  ENTRY_SEARCH_PENDING,
  {
    view: viewNamed('Income statement'),
    labels: SHOW,
    pendingNames: LOADING,
    enterField: periodTo,
    refusingField: periodFrom,
    invalid: INVALID_DAY,
    refusedText: '',
    fields: { from: periodFrom, to: periodTo },
    refused: { submitted: rangePath(INCOME_STATEMENT_PATH, '2026-06-30', '2026-06-01') },
    hasPresets: true,
  },
  {
    view: viewNamed('Income statement trend'),
    labels: SHOW,
    pendingNames: LOADING,
    enterField: incomeToMonth,
    refusingField: incomeFromMonth,
    invalid: INVALID_MONTH,
    refusedText: '',
    fields: { from: incomeFromMonth, to: incomeToMonth },
    refused: { submitted: incomeTrendPath('2026-06', '2026-04') },
    hasPresets: true,
  },
  {
    view: viewNamed('Assets and liabilities'),
    labels: SHOW,
    pendingNames: LOADING,
    enterField: reportDate,
    refusingField: reportDate,
    invalid: INVALID_DAY,
    refusedText: '',
    fields: { date: reportDate },
    refused: { opened: dated('2026-02-30') },
    hasPresets: false,
  },
  {
    view: viewNamed('Assets and liabilities trend'),
    labels: SHOW,
    pendingNames: LOADING,
    enterField: toMonth,
    refusingField: fromMonth,
    invalid: INVALID_MONTH,
    refusedText: '',
    fields: { from: fromMonth, to: toMonth },
    refused: { submitted: trendRangePath('2026-06', '2026-04') },
    hasPresets: true,
  },
];

export const LATE_FRAMES = 30;

export const searchForm = (page: Page): Locator => page.getByRole('main').getByRole('form');

export const submitButton = (page: Page): Locator => searchForm(page).locator('button[type="submit"]');

export async function waitUntilHydrated(page: Page, target: Locator = submitButton(page)): Promise<void> {
  await expect
    .poll(() => target.evaluate((button: object) => Object.keys(button).some((key) => key.startsWith('__reactProps'))))
    .toBe(true);
}

export async function openHydrated(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await waitUntilHydrated(page);
  await expectFormTakesInput(searchForm(page));
}

async function clickCentre(target: Locator): Promise<void> {
  const box = await target.boundingBox();
  if (box === null) throw new Error('what is clicked must be on screen');
  await target.page().mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

export async function press(target: Locator): Promise<void> {
  await target.click({ trial: true });
  await clickCentre(target);
}

export async function pressAgain(target: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  await clickCentre(target);
}

export async function pressEnter(field: Locator): Promise<void> {
  await field.focus();
  await field.page().keyboard.press('Enter');
}

export async function submitQuery(page: Page, screen: PendingScreen, path: string): Promise<void> {
  const query = new URL(path, 'http://app').searchParams;
  for (const [name, field] of Object.entries(screen.fields)) {
    await field(page).fill(query.get(name) ?? '');
  }
  await press(submitButton(page));
}

export async function chooseMonthPreset(page: Page, name: string): Promise<void> {
  const dialog = await openPicker(page);
  await selectTab(dialog, 'Month');
  await reveal(dialog, 'Month', name);
  await press(presetChoice(dialog, name));
  await expect(dialog).toBeHidden();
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

type Drawn = {
  readonly parentElement: Drawn | null;
  readonly tagName: string;
};

type Strength = { readonly opacity: string; readonly filter: string; readonly stroke: string; readonly strokeOpacity: string };

type Faded = { readonly querySelectorAll: (selector: string) => ArrayLike<Drawn> };

function fadingOf(button: Faded): string[] {
  const view = globalThis as unknown as { getComputedStyle(element: Drawn): Strength };
  const translucent = /\/\s*0?\.\d|rgba\([^)]*,\s*0?(\.\d+)?\)$/;
  const found: string[] = [];
  for (const path of Array.from(button.querySelectorAll('svg path[d="M12 3a9 9 0 1 0 9 9"]'))) {
    const { stroke, strokeOpacity } = view.getComputedStyle(path);
    if (strokeOpacity !== '1' || translucent.test(stroke)) found.push(`stroke ${stroke} at ${strokeOpacity}`);
    for (let node: Drawn | null = path; node !== null && (node as unknown) !== button; node = node.parentElement) {
      const { opacity, filter } = view.getComputedStyle(node);
      if (opacity !== '1' || filter !== 'none') found.push(`${node.tagName}: opacity ${opacity}, filter ${filter}`);
    }
  }
  return found;
}

export const shownOn = (button: Locator, label: string): Promise<Shown> => button.evaluate(shownIn, label);

type Turning = {
  readonly getAnimations: (options: { subtree: boolean }) => readonly {
    readonly animationName?: string;
    readonly playState: string;
    readonly effect: { readonly getTiming: () => { readonly duration?: unknown } } | null;
  }[];
};

export const turns = (button: Locator): Promise<unknown[]> =>
  button.evaluate((element: Turning) =>
    element
      .getAnimations({ subtree: true })
      .filter((each) => each.animationName !== undefined && each.playState === 'running')
      .map((each) => each.effect?.getTiming().duration),
  );

export async function expectPendingLook(button: Locator, label: string): Promise<void> {
  await expect.poll(() => shownOn(button, label)).toEqual({ label: false, icon: true });
  await expect(button).toHaveCSS('opacity', '1');
  await expect.poll(() => button.evaluate(fadingOf)).toEqual([]);
}

export async function expectPending(page: Page, screen: PendingScreen, language: Language = 'en'): Promise<void> {
  const button = submitButton(page);
  await expect(button).toBeDisabled();
  await expectPendingLook(button, screen.labels[language]);
}

export async function expectReady(page: Page, screen: PendingScreen): Promise<void> {
  const button = submitButton(page);
  await expect(button).toBeEnabled();
  await expect(button).toHaveAccessibleName(screen.labels.en);
  await expect.poll(() => shownOn(button, screen.labels.en)).toEqual({ label: true, icon: false });
  await expect(searchForm(page).getByRole('status').filter({ hasText: screen.pendingNames.en })).toHaveCount(0);
}

export const isNavigation = (request: Request, path: string): boolean => {
  const headers = request.headers();
  return (
    new URL(request.url()).pathname === path &&
    request.method() === 'GET' &&
    headers['next-router-prefetch'] === undefined &&
    headers['next-router-segment-prefetch'] === undefined &&
    (request.resourceType() === 'document' || headers['rsc'] !== undefined)
  );
};

export type StalledNavigations = {
  readonly sent: () => number;
  readonly release: () => Promise<void>;
};

export type NavigatingScreen = { readonly view: Pick<ReportPageView, 'pathWithoutQuery'> };

export function watchNavigationUrls(page: Page, screen: NavigatingScreen): () => readonly URL[] {
  const path = screen.view.pathWithoutQuery;
  const sent: URL[] = [];
  page.on('request', (request) => {
    if (isNavigation(request, path)) sent.push(new URL(request.url()));
  });
  return () => [...sent];
}

export function watchNavigations(page: Page, screen: NavigatingScreen): () => number {
  const sent = watchNavigationUrls(page, screen);
  return () => sent().length;
}

const answer = async (route: Route): Promise<void> => {
  await route.fulfill({ response: await route.fetch() });
};

export async function stallNavigations(
  page: Page,
  screen: NavigatingScreen,
  { only = Number.POSITIVE_INFINITY }: { readonly only?: number } = {},
): Promise<StalledNavigations> {
  const path = screen.view.pathWithoutQuery;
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
      if (route.request().resourceType() === 'document') {
        await route.fulfill({ status: 204 });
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
