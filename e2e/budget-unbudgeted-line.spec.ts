import { expect, test, type Page } from '@playwright/test';
import { bottom, BOOKS_OPEN, boxOf } from './accounts';
import { MOST_MONTHS, monthsFrom } from './assets-and-liabilities-trend';
import {
  budgetPath,
  budgetTable,
  expectFigure,
  main,
  periodForm,
  planBudget,
  planButton,
  rightEdge,
  signInForBudget,
} from './budget';
import { added, entryOn, memoOf, postEntries } from './entries';
import { expectTogglesByKeys, openHelpTip } from './help-tip';
import { foodIn, INITIAL_CHART } from './initial-chart';
import { signUpAfterChoosing, type Language } from './language';
import { touchScroll } from './scroll-input';
import {
  expectWarning,
  openWarningTip,
  spendIn,
  tipExplanation,
  tipPanel,
  tipStatus,
  warningLine,
  warningTip,
} from './unbudgeted-months';
import { expectWithinPhone, PHONE, WIDE } from './viewport';

const SHORTENED_MONTHS = ['2025-01', '2025-02', '2025-04', '2025-06', '2025-08', '2025-09', '2025-10'] as const;

const SHORTENED_LINE = 'Jan\u2013Feb 2025, Apr 2025, Jun 2025 and 3 more months';

const everyOtherMonth = monthsFrom(BOOKS_OPEN.slice(0, 7), MOST_MONTHS).filter((_, index) => index % 2 === 0);

const EVERY_OTHER_LINE = 'Jan 2000, Mar 2000, May 2000 and 297 more months';

const WITHIN_PANEL_PADDING = 24;

const gapAboveSummary = async (page: Page): Promise<number> =>
  (await boxOf(budgetTable(page, 'Summary'), 'the Summary')).y -
  bottom(await boxOf(periodForm(page), 'the period form'));

type Box = {
  readonly scrollTop: number;
  readonly scrollHeight: number;
  readonly clientHeight: number;
  readonly querySelectorAll: (selector: string) => Iterable<Box>;
};

type ScrollOffsets = { readonly top: number; readonly left: number };

const scrollOffsets = (panel: Box): ScrollOffsets | null => {
  const { getComputedStyle } = globalThis as unknown as {
    readonly getComputedStyle: (element: Box) => { readonly overflowY: string };
  };
  const list = [panel, ...panel.querySelectorAll('*')].find(
    (each) => ['auto', 'scroll'].includes(getComputedStyle(each).overflowY) && each.scrollHeight > each.clientHeight,
  );
  return list === undefined ? null : { top: list.scrollTop, left: list.scrollHeight - list.clientHeight - list.scrollTop };
};

test('writes out three ranges in full, consecutive months joined', async ({ page }) => {
  await signInForBudget(page);
  await spendIn(page, ['2025-01', '2025-02', '2025-03', '2025-05', '2025-07', '2025-08']);

  await page.goto(budgetPath('2025-01', '2025-12'));

  await expectWarning(page, 'Jan\u2013Mar 2025, May 2025, Jul\u2013Aug 2025');
});

test('names the year on both ends of a range across years', async ({ page }) => {
  await signInForBudget(page);
  await spendIn(page, ['2025-11', '2025-12', '2026-01', '2026-02']);

  await page.goto(budgetPath('2025-01', '2026-12'));

  await expectWarning(page, 'Nov 2025\u2013Feb 2026');
});

test('shortens more than three ranges to the first three and the number of months left out', async ({ page }) => {
  await signInForBudget(page);
  await spendIn(page, SHORTENED_MONTHS);

  await page.goto(budgetPath('2025-01', '2025-12'));
  await expectWarning(page, SHORTENED_LINE);

  await page.goto(budgetPath('2025-02', '2025-08'));
  await expectWarning(page, 'Feb 2025, Apr 2025, Jun 2025 and 1 more month');
});

test('lists every range in the Help tip of a shortened line, after the explanation', async ({ page }) => {
  await signInForBudget(page);
  await spendIn(page, SHORTENED_MONTHS);
  await page.goto(budgetPath('2025-01', '2025-12'));

  const shown = await openWarningTip(page, SHORTENED_LINE);

  await expect(shown).toContainText(
    /(?:actual|budget)[\s\S]*Jan\u2013Feb 2025[\s\S]*Apr 2025[\s\S]*Jun 2025[\s\S]*Aug\u2013Oct 2025/i,
  );
});

test('gives the explanation alone in the Help tip of a line written out, opening and closing by keyboard', async ({ page }) => {
  await signInForBudget(page);
  await spendIn(page, ['2025-05']);
  await page.goto(budgetPath('2025-05'));
  await expectWarning(page, 'May 2025');

  await expectTogglesByKeys(
    warningTip(page, 'May 2025'),
    tipExplanation(page),
    page.getByRole('heading', { level: 1 }),
  );

  const shown = await openWarningTip(page, 'May 2025');
  await expect(shown).not.toContainText('2025');
});

test.describe('on a touch phone', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  test('scrolls a long list inside the Help tip by pointer, keyboard and touch, keeping it within the screen at 390px', async ({ page }) => {
    test.slow();
    await signInForBudget(page);
    await spendIn(page, everyOtherMonth);
    await page.goto(budgetPath('2000-01', '2049-12'));
    await expectWarning(page, EVERY_OTHER_LINE);
    await expectWithinPhone(page, warningLine(page));
    const tip = warningTip(page, EVERY_OTHER_LINE);

    const shown = await openWarningTip(page, EVERY_OTHER_LINE);
    await expect(shown).toContainText('Nov 2049');
    const panel = tipPanel(page);
    await expectWithinPhone(page, panel);
    expect((await boxOf(panel, 'the Help tip panel')).height).toBeLessThan(PHONE.height);

    const scrolled = (): Promise<ScrollOffsets | null> => panel.evaluate(scrollOffsets);
    const reopenByKeyboard = async (): Promise<void> => {
      await page.keyboard.press('Escape');
      await expect(tipExplanation(page)).toBeHidden();
      await page.mouse.move(1, 1);
      await tip.focus();
      await page.keyboard.press('Enter');
      await expect(tipExplanation(page)).toBeVisible();
      expect((await scrolled())?.top).toBe(0);
    };
    expect((await scrolled())?.top).toBe(0);

    await panel.hover();
    await page.mouse.wheel(0, 100_000);
    await expect.poll(async () => (await scrolled())?.left).toBeLessThan(1);

    await reopenByKeyboard();
    await page.keyboard.press('Tab');
    await page.keyboard.press('End');
    await expect.poll(async () => (await scrolled())?.left).toBeLessThan(1);

    await reopenByKeyboard();
    await panel.scrollIntoViewIfNeeded();
    const box = await boxOf(panel, 'the Help tip panel');
    const middle = { x: box.x + box.width / 2, y: (box.y + Math.min(bottom(box), PHONE.height)) / 2 };
    await touchScroll(page, middle, box.height / 3);
    await expect.poll(async () => (await scrolled())?.top).toBeGreaterThan(0);
  });
});

test('stands the line before the Summary, keeping no space for it when no month is Unbudgeted', async ({ page }) => {
  test.slow();
  await signInForBudget(page);
  await page.goto(budgetPath('2025-05', '2025-06'));
  await expectFigure(budgetTable(page, 'Summary'), 'Total expenses', 'Actual', '0');
  const without = await gapAboveSummary(page);

  await spendIn(page, ['2025-05']);
  await page.goto(budgetPath('2025-05', '2025-06'));
  await expectWarning(page, 'May 2025');

  const line = await boxOf(warningLine(page), 'the line');
  expect(line.y).toBeGreaterThanOrEqual(bottom(await boxOf(periodForm(page), 'the period form')));
  expect(bottom(line)).toBeLessThanOrEqual((await boxOf(budgetTable(page, 'Summary'), 'the Summary')).y);
  const read = await main(page).ariaSnapshot();
  expect(read.indexOf('Months without a budget: ')).toBeLessThan(read.indexOf('table "Summary"'));
  expect(await gapAboveSummary(page)).toBeGreaterThan(without);

  await planBudget(page, '2025-05', { Food: '100' });
  await page.goto(budgetPath('2025-05', '2025-06'));
  await expectFigure(budgetTable(page, 'Summary'), 'Total expenses', 'Budget', '100');
  expect(await gapAboveSummary(page)).toBeCloseTo(without, 0);
});

test('stands the line of a single month with Plan budget, on its row at a wide width and within the screen at 390px', async ({ page }) => {
  await signInForBudget(page);
  await spendIn(page, ['2025-05']);
  await page.setViewportSize(WIDE);
  await page.goto(budgetPath('2025-05'));
  await expectWarning(page, 'May 2025');

  const line = await boxOf(warningLine(page), 'the line');
  const button = await boxOf(planButton(page), 'Plan budget');
  const middle = line.y + line.height / 2;
  expect(middle).toBeGreaterThan(button.y);
  expect(middle).toBeLessThan(bottom(button));
  expect(rightEdge(line)).toBeLessThanOrEqual(button.x);
  const fromLeft = line.x - (await boxOf(page.getByRole('heading', { level: 1 }), 'the heading')).x;
  expect(Math.abs(fromLeft), 'the line starts at the left of the row').toBeLessThanOrEqual(WITHIN_PANEL_PADDING);

  await page.setViewportSize(PHONE);
  await expectWithinPhone(page, warningLine(page));
  const narrow = await boxOf(warningLine(page), 'the line');
  const below = await boxOf(planButton(page), 'Plan budget');
  expect(rightEdge(narrow) <= below.x || bottom(narrow) <= below.y).toBe(true);
  await openWarningTip(page, 'May 2025');
  await expectWithinPhone(page, tipPanel(page));
});

type Wording = {
  readonly about: (line: string) => string;
  readonly explanation: RegExp;
  readonly across: string;
  readonly after: string;
  readonly example: string;
  readonly years: string;
  readonly single: string;
  readonly shortened: string;
  readonly listed: readonly string[];
};

const WORDINGS: Readonly<Record<Exclude<Language, 'en'>, Wording>> = {
  ko: {
    about: (line) => `${line} \uC124\uBA85`,
    explanation: /\uC608\uC0B0\uC744 \uC124\uC815\uD558\uC9C0 \uC54A\uC740 \uB2EC\uC740 \uC608\uC0B0\uC744 0\uC73C\uB85C \uC9D1\uACC4\uD558\uBA70, \uC2E4\uC801\uC740 \uD569\uACC4\uC5D0 \uD3EC\uD568\uD569\uB2C8\uB2E4\./,
    across: '\uC608\uC0B0\uC774 \uC5C6\uB294 \uB2EC: 2025\uB144 11\uC6D4~2026\uB144 2\uC6D4',
    after: '\uC608\uC0B0\uC774 \uC5C6\uB294 \uB2EC: 2025\uB144 11\uC6D4~2026\uB144 2\uC6D4, 5\uC6D4',
    example: '\uC608\uC0B0\uC774 \uC5C6\uB294 \uB2EC: 2027\uB144 1\uC6D4~3\uC6D4, 5\uC6D4',
    years: '\uC608\uC0B0\uC774 \uC5C6\uB294 \uB2EC: 2029\uB144 12\uC6D4, 2030\uB144 2\uC6D4',
    single: '\uC608\uC0B0\uC774 \uC5C6\uB294 \uB2EC: 2029\uB144 12\uC6D4',
    shortened: '\uC608\uC0B0\uC774 \uC5C6\uB294 \uB2EC: 2028\uB144 1\uC6D4~2\uC6D4, 4\uC6D4, 6\uC6D4 \uC678 3\uAC1C\uC6D4',
    listed: ['1\uC6D4~2\uC6D4', '4\uC6D4', '6\uC6D4', '8\uC6D4~10\uC6D4'],
  },
  ja: {
    about: (line) => `${line}\u306B\u3064\u3044\u3066`,
    explanation: /\u4E88\u7B97\u3092\u8A2D\u5B9A\u3057\u3066\u3044\u306A\u3044\u6708\u306F\u3001\u4E88\u7B97\u30920\u3068\u3057\u3066\u96C6\u8A08\u3057\u3001\u5B9F\u7E3E\u306F\u5408\u8A08\u306B\u542B\u3081\u307E\u3059\u3002/,
    across: '\u4E88\u7B97\u672A\u8A2D\u5B9A\u306E\u6708\uFF1A2025\u5E7411\u6708\u301C2026\u5E742\u6708',
    after: '\u4E88\u7B97\u672A\u8A2D\u5B9A\u306E\u6708\uFF1A2025\u5E7411\u6708\u301C2026\u5E742\u6708\u30015\u6708',
    example: '\u4E88\u7B97\u672A\u8A2D\u5B9A\u306E\u6708\uFF1A2027\u5E741\u6708\u301C3\u6708\u30015\u6708',
    years: '\u4E88\u7B97\u672A\u8A2D\u5B9A\u306E\u6708\uFF1A2029\u5E7412\u6708\u30012030\u5E742\u6708',
    single: '\u4E88\u7B97\u672A\u8A2D\u5B9A\u306E\u6708\uFF1A2029\u5E7412\u6708',
    shortened: '\u4E88\u7B97\u672A\u8A2D\u5B9A\u306E\u6708\uFF1A2028\u5E741\u6708\u301C2\u6708\u30014\u6708\u30016\u6708 \u307B\u304B3\u304B\u6708',
    listed: ['1\u6708\u301C2\u6708', '4\u6708', '6\u6708', '8\u6708\u301C10\u6708'],
  },
};

for (const language of ['ko', 'ja'] as const) {
  test(`words the warning and its Help tip in ${language}, within the screen at 390px`, async ({ page }) => {
    test.slow();
    const { about, explanation, across, after, example, years, single, shortened, listed } = WORDINGS[language];
    await signUpAfterChoosing(page, language, BOOKS_OPEN);
    const [cash] = INITIAL_CHART[language].Assets;
    if (cash?.kind !== 'group') throw new Error('the initial assets open with a group');
    const food = added(foodIn(language));
    const from = added(cash.members[0]?.name ?? '');
    const months = [
      '2025-11', '2025-12', '2026-01', '2026-02', '2026-05',
      '2027-01', '2027-02', '2027-03', '2027-05',
      '2028-01', '2028-02', '2028-04', '2028-06', '2028-08', '2028-09', '2028-10',
      '2029-12', '2030-02',
    ];
    await postEntries(page, months.map((month) => entryOn(`${month}-10`, memoOf('Spent'), food, from, '100')), 10);

    for (const [first, to, line] of [
      ['2025-11', '2026-02', across],
      ['2025-11', '2026-05', after],
      ['2027-01', '2027-12', example],
      ['2029-01', '2030-12', years],
      ['2028-01', '2028-12', shortened],
    ] as const) {
      await page.goto(budgetPath(first, to));
      await expect(main(page).getByText(line, { exact: true })).toBeVisible();
    }

    await page.setViewportSize(PHONE);
    await expectWithinPhone(page, main(page).getByText(shortened, { exact: true }));
    const button = main(page).getByRole('button', { name: about(shortened), exact: true });
    await openHelpTip(button, tipExplanation(page, explanation));
    for (const range of listed) {
      await expect(tipStatus(page, explanation)).toContainText(range);
    }
    await expectWithinPhone(page, tipPanel(page, explanation));

    await page.goto(budgetPath('2029-12'));
    const alone = main(page).getByText(single, { exact: true });
    await expect(alone).toBeVisible();
    await expectWithinPhone(page, alone);
  });
}
