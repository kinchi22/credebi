import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import { budgetPath, budgetTable, JUNE, planAddress, saveButton } from './budget';
import { expectVisuallyHidden } from './amount-expressions';
import { entrySearchForm, type Heading, openEntryForm, submitTwoLineEntry, twoLine, ENTRY_FORM_NAMES } from './entries';
import { COLD_VISIT_TODAY, ENTRY_LOG } from './entry-surfaces';
import { documentLanguage, type Language } from './language';
import { ENTRY_SEARCH_PAGE, PAGES, type Seeded } from './progressive-pages';
import { type FaultSection, type Faults, injectFaults } from './section-faults';
import { busySections, SECTION_NOT_LOADED, sectionError, statusSaying, tryAgain } from './section-states';
import { stallNavigations, waitUntilHydrated, type StalledNavigations } from './search-pending';
import { headingOf } from './select-entries';
import { BOOKS_OPEN, signIn } from './session';
import { HANGUL, JAPANESE } from './typed-text';

export type FailureRoute = 'output' | 'boundary';

export type RetrySection = {
  readonly id: FaultSection;
  readonly page: string;
  readonly failure: FailureRoute;
  readonly names: Readonly<Record<Language, string>>;
  readonly address: (page: Page) => Promise<string>;
  readonly content: (page: Page, seeded: Seeded) => Locator;
};

export const LABELS: Readonly<Record<Language, string>> = {
  en: 'Try again',
  ko: '\uB2E4\uC2DC \uC2DC\uB3C4',
  ja: '\u3082\u3046\u4E00\u5EA6\u8A66\u3059',
};

const SCRIPTS = { ko: HANGUL, ja: JAPANESE } as const;

export const loadingName = (language: Language, name: string): RegExp =>
  language === 'en' ? new RegExp(`^(?=.*\\bloading\\b)(?=.*${name})`, 'i') : new RegExp(name);

function listed(id: FaultSection): Pick<RetrySection, 'id' | 'page' | 'address' | 'content'> {
  for (const view of PAGES) {
    const section = view.sections.find((each) => each.id === id);
    if (section !== undefined) {
      return { id, page: view.name, address: () => Promise.resolve(view.path), content: section.content };
    }
  }
  throw new Error(`${id} is not on a listed page`);
}

const BUDGET_NAMES = { en: 'Budget', ko: '\uC608\uC0B0', ja: '\u4E88\u7B97' } as const;

export const SECTIONS = {
  entryForm: {
    ...listed('entries.form'),
    failure: 'output',
    names: { en: ENTRY_FORM_NAMES.en.form, ko: ENTRY_FORM_NAMES.ko.form, ja: ENTRY_FORM_NAMES.ja.form },
  },
  entryList: {
    ...listed('entries.list'),
    failure: 'output',
    names: { en: 'Entries', ko: '\uAC70\uB798 \uB0B4\uC5ED', ja: '\u4ED5\u8A33' },
  },
  entryFormMode: {
    ...listed('settings.entry-form-mode'),
    failure: 'boundary',
    names: { en: 'Entry form mode', ko: '\uAC70\uB798 \uC785\uB825 \uBC29\uC2DD', ja: '\u4ED5\u8A33\u306E\u5165\u529B\u65B9\u5F0F' },
  },
  accounts: {
    ...listed('settings.accounts'),
    failure: 'boundary',
    names: { en: 'Accounts', ko: '\uACC4\uC815', ja: '\u52D8\u5B9A\u79D1\u76EE' },
  },
  language: {
    ...listed('settings.language'),
    failure: 'boundary',
    names: { en: 'Language', ko: '\uC5B8\uC5B4', ja: '\u8A00\u8A9E' },
  },
  connections: {
    ...listed('settings.connections'),
    failure: 'boundary',
    names: { en: 'Connections', ko: '\uC5F0\uACB0', ja: '\u63A5\u7D9A' },
  },
  deletion: {
    ...listed('settings.deletion'),
    failure: 'boundary',
    names: { en: 'Delete your data', ko: '\uB0B4 \uB370\uC774\uD130 \uC0AD\uC81C', ja: '\u30C7\u30FC\u30BF\u306E\u524A\u9664' },
  },
  searchForm: {
    id: 'entry-search.form',
    page: 'Entry search',
    failure: 'output',
    names: { en: 'Search entries', ko: '\uAC70\uB798 \uAC80\uC0C9', ja: '\u4ED5\u8A33\u691C\u7D22' },
    address: () => Promise.resolve(ENTRY_SEARCH_PAGE.path),
    content: (page) => entrySearchForm(page),
  },
  searchResults: {
    ...listed('entry-search.results'),
    failure: 'output',
    names: { en: 'Results', ko: '\uACB0\uACFC', ja: '\u7D50\u679C' },
  },
  incomeStatement: {
    ...listed('income-statement.report'),
    failure: 'output',
    names: { en: 'Income statement', ko: '\uC190\uC775\uACC4\uC0B0\uC11C', ja: '\u640D\u76CA\u8A08\u7B97\u66F8' },
  },
  incomeStatementTrend: {
    ...listed('income-statement-trend.report'),
    failure: 'output',
    names: { en: 'Income statement trend', ko: '\uC190\uC775 \uCD94\uC774', ja: '\u640D\u76CA\u306E\u63A8\u79FB' },
  },
  assetsAndLiabilities: {
    ...listed('assets-and-liabilities.report'),
    failure: 'output',
    names: { en: 'Assets and liabilities', ko: '\uC790\uC0B0\u00B7\uBD80\uCC44', ja: '\u8CC7\u7523\u30FB\u8CA0\u50B5' },
  },
  trend: {
    ...listed('assets-and-liabilities-trend.chart'),
    failure: 'output',
    names: { en: 'Assets and liabilities trend', ko: '\uC790\uC0B0\u00B7\uBD80\uCC44 \uCD94\uC774', ja: '\u8CC7\u7523\u30FB\u8CA0\u50B5\u306E\u63A8\u79FB' },
  },
  budgetReport: {
    id: 'budget.report',
    page: 'Budget',
    failure: 'output',
    names: BUDGET_NAMES,
    address: () => Promise.resolve(budgetPath(JUNE)),
    content: (page) => budgetTable(page, 'Summary'),
  },
  budgetPlan: {
    id: 'budget.plan',
    page: 'Budget plan',
    failure: 'output',
    names: BUDGET_NAMES,
    address: (page) => planAddress(page, JUNE),
    content: (page) => saveButton(page),
  },
} satisfies Record<string, RetrySection>;

export const EVERY_SECTION: readonly RetrySection[] = Object.values(SECTIONS);

const main = (page: Page): Locator => page.getByRole('main');

export const pendingButton = (page: Page, section: RetrySection, language: Language = 'en'): Locator =>
  main(page).getByRole('button', { name: loadingName(language, section.names[language]), disabled: true });

export async function openFailed(
  page: Page,
  sections: readonly RetrySection[],
  language: Language = 'en',
): Promise<Faults> {
  const [first] = sections;
  if (first === undefined) throw new Error('a section must fail');
  const address = await first.address(page);
  const faults = await injectFaults(page, Object.fromEntries(sections.map((section) => [section.id, 'fail'])));
  await page.goto(address);
  const buttons = tryAgain(page, LABELS[language]);
  await expect(sectionError(page)).toHaveCount(sections.length);
  await expect(buttons).toHaveCount(sections.length);
  await expect(busySections(page)).toHaveCount(0);
  for (const button of await buttons.all()) await waitUntilHydrated(page, button);
  return faults;
}

export async function openMissedWhileEmpty(
  page: Page,
): Promise<{ readonly faults: Faults; readonly posted: Heading }> {
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  const form = await openEntryForm(page, 'Two-line mode');
  await expect(ENTRY_LOG.empty(page)).toBeVisible();
  const faults = await injectFaults(page, { 'entries.list': 'fail' });
  const posted = { ...headingOf(randomUUID(), 'Posted'), day: COLD_VISIT_TODAY };
  await submitTwoLineEntry(form, twoLine(posted));
  await expect(sectionError(page)).toBeVisible();
  return { faults, posted };
}

export const holdRefresh = (page: Page): Promise<StalledNavigations> =>
  stallNavigations(page, { view: { pathWithoutQuery: new URL(page.url()).pathname } });

export type Activation = 'click' | 'Enter' | 'Space';

export const ACTIVATIONS: readonly Activation[] = ['click', 'Enter', 'Space'];

export async function activate(button: Locator, activation: Activation): Promise<void> {
  if (activation === 'click') {
    await button.click();
    return;
  }
  await button.focus();
  await button.page().keyboard.press(activation);
}

export async function expectPendingRetry(page: Page, section: RetrySection, language: Language = 'en'): Promise<void> {
  const button = pendingButton(page, section, language);
  const message = loadingName(language, section.names[language]);
  const status = statusSaying(page, message);
  const alert = sectionError(page).filter({
    has: page.getByRole('heading', { name: section.names[language], exact: true }),
  });
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await expect(button).not.toHaveAttribute('disabled');
  await expect(status).toHaveText(message);
  await expectVisuallyHidden(status);
  await expect(alert).toBeVisible();
  await expect(documentLanguage(page)).toHaveAttribute('lang', language);
  if (language === 'en') await expect(alert).toContainText(SECTION_NOT_LOADED);
  else await expect(alert.getByRole('paragraph')).toHaveText(SCRIPTS[language]);
  await expect(alert.getByRole('status')).toHaveCount(0);
  await expect(alert.getByRole('button')).toHaveCount(0);
}
