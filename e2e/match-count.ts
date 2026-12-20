import { expect, type Locator, type Page } from '@playwright/test';
import { boxOf } from './accounts';
import { type Language } from './language';

const RESULTS_NAME: Readonly<Record<Language, string>> = {
  en: 'Results',
  ko: '\uACB0\uACFC',
  ja: '\u7D50\u679C',
};

const UNIT: Readonly<Record<Language, string>> = {
  en: ' entr(?:y|ies)',
  ko: '\uAC74',
  ja: '\u4EF6',
};

const shownAs = (language: Language): RegExp => new RegExp(`^[\\d,]+${UNIT[language]}$`);

export const resultsIn = (page: Page, language: Language = 'en'): Locator =>
  page.getByRole('region', { name: RESULTS_NAME[language], exact: true });

const matchCount = (page: Page, language: Language = 'en'): Locator =>
  resultsIn(page, language).getByText(shownAs(language));

const anyMatchCount = (page: Page): Locator => page.getByRole('main').getByText(shownAs('en'));

export async function expectMatchCount(page: Page, text: string, language: Language = 'en'): Promise<void> {
  await expect(matchCount(page, language)).toHaveText(text);
}

export async function expectNoMatchCount(page: Page): Promise<void> {
  await expect(anyMatchCount(page)).toHaveCount(0);
}

export async function expectBesideResultsHeading(page: Page): Promise<void> {
  const heading = resultsIn(page).getByRole('heading', { name: 'Results', exact: true });
  await expect(resultsIn(page)).toHaveAccessibleName('Results');
  await expect(heading).toHaveCount(1);
  await expect(heading).not.toContainText(/entr/i);
  const title = await boxOf(heading, 'the Results heading');
  const count = await boxOf(matchCount(page), 'the Match count');
  const gap = count.x - (title.x + title.width);
  expect(gap, 'the Match count follows the heading by about 8px').toBeGreaterThanOrEqual(6);
  expect(gap, 'the Match count follows the heading by about 8px').toBeLessThanOrEqual(10);
  const offset = Math.abs(title.y + title.height / 2 - (count.y + count.height / 2));
  expect(offset, 'the Match count is on the heading row').toBeLessThanOrEqual(Math.max(title.height, count.height) / 2);
}

export async function expectPlainText(page: Page): Promise<void> {
  const live = await matchCount(page).evaluate(
    (element: { closest: (selector: string) => unknown }) => element.closest('[aria-live], [role="status"], [role="alert"], [role="log"]') !== null,
  );
  expect(live, 'the Match count is not announced as a live region').toBe(false);
}

const DISAGREED = '__matchCountDisagreed';

export async function watchCountAgainstEntries(page: Page): Promise<void> {
  await page.evaluate(`(() => {
    window[${JSON.stringify(DISAGREED)}] = false;
    const check = () => {
      const rows = document.querySelectorAll('[data-testid="entry"]').length;
      if (rows === 0) return;
      const text = document.querySelector('main')?.textContent ?? '';
      const counts = Array.from(text.matchAll(/Results\\s*([\\d,]+)\\s+entr(?:y|ies)/g));
      const only = counts.length === 1 ? counts[0] : undefined;
      if (only === undefined || Number.parseInt((only[1] ?? '').replace(/,/g, ''), 10) !== rows) {
        window[${JSON.stringify(DISAGREED)}] = true;
      }
    };
    new MutationObserver(check).observe(document.body, { subtree: true, childList: true, characterData: true });
  })()`);
}

export async function expectCountAndEntriesNeverDisagreed(page: Page): Promise<void> {
  expect(await page.evaluate(`window[${JSON.stringify(DISAGREED)}]`)).toBe(false);
}

const FIRST_SHOWN = '__matchCountWhenFirstShown';

export async function watchCountWhenFirstShown(page: Page, memo: string): Promise<void> {
  await page.evaluate(`(() => {
    window[${JSON.stringify(FIRST_SHOWN)}] = null;
    new MutationObserver(() => {
      if (window[${JSON.stringify(FIRST_SHOWN)}] !== null) return;
      const rows = Array.from(document.querySelectorAll('[data-testid="entry"]'));
      if (!rows.some((row) => (row.textContent ?? '').includes(${JSON.stringify(memo)}))) return;
      const text = document.querySelector('main')?.textContent ?? '';
      const count = /Results\\s*([\\d,]+\\s+entr(?:y|ies))/.exec(text);
      window[${JSON.stringify(FIRST_SHOWN)}] = { count: count?.[1] ?? '', rows: rows.length };
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  })()`);
}

export async function expectCountWhenFirstShown(page: Page, count: string, rows: number): Promise<void> {
  await expect.poll(() => page.evaluate(`window[${JSON.stringify(FIRST_SHOWN)}]`)).toEqual({ count, rows });
}
