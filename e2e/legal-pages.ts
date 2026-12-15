import { expect, type Locator, type Page } from '@playwright/test';
import { documentLanguage, languageSwitch, type Language } from './language';
import { PRIVACY_PATH, PRIVACY_URL, TERMS_PATH, TERMS_URL } from './routes';

export type LegalPage = 'privacy' | 'terms';

export const LEGAL_PAGES: readonly LegalPage[] = ['privacy', 'terms'];

export const LEGAL_PATH: Readonly<Record<LegalPage, string>> = { privacy: PRIVACY_PATH, terms: TERMS_PATH };

export const LEGAL_URL: Readonly<Record<LegalPage, RegExp>> = { privacy: PRIVACY_URL, terms: TERMS_URL };

export const LEGAL_TITLE: Readonly<Record<Language, Readonly<Record<LegalPage, string>>>> = {
  en: { privacy: 'Privacy policy', terms: 'Terms of service' },
  ko: { privacy: '\uAC1C\uC778\uC815\uBCF4 \uCC98\uB9AC\uBC29\uCE68', terms: '\uC774\uC6A9\uC57D\uAD00' },
  ja: {
    privacy: '\u30D7\u30E9\u30A4\u30D0\u30B7\u30FC\u30DD\u30EA\u30B7\u30FC',
    terms: '\u5229\u7528\u898F\u7D04',
  },
};

export const AGREEMENT: Readonly<Record<Language, RegExp>> = {
  en: /agree/i,
  ko: /\uB3D9\uC758/,
  ja: /\u540C\u610F/,
};

export const legalLink = (scope: Locator | Page, language: Language, which: LegalPage): Locator =>
  scope.getByRole('link', { name: LEGAL_TITLE[language][which], exact: true });

export const legalHeading = (page: Page, language: Language, which: LegalPage): Locator =>
  page.getByRole('heading', { level: 1, name: LEGAL_TITLE[language][which], exact: true });

export const effectiveDate = (page: Page): Locator =>
  page.getByRole('main').locator('time[datetime]');

export const agreementNotice = (page: Page, language: Language): Locator =>
  page
    .getByText(AGREEMENT[language])
    .filter({ has: legalLink(page, language, 'privacy') })
    .filter({ has: legalLink(page, language, 'terms') });

export async function expectLegalPageIn(page: Page, language: Language, which: LegalPage): Promise<void> {
  await expect(page).toHaveURL(LEGAL_URL[which]);
  await expect(documentLanguage(page)).toHaveAttribute('lang', language);
  await expect(legalHeading(page, language, which)).toBeVisible();
}

export async function expectEffectiveDate(page: Page): Promise<void> {
  await expect(effectiveDate(page)).toHaveCount(1);
  await expect(effectiveDate(page)).toBeVisible();
  await expect(effectiveDate(page)).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/);
  await expect(effectiveDate(page)).not.toBeEmpty();
}

export async function expectLanguageSwitchShown(page: Page, language: Language): Promise<void> {
  await expect(languageSwitch(page, language)).toBeVisible();
}
