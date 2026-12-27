import { expect, test, type Page } from '@playwright/test';
import { boxOf, grip } from './accounts';
import { paintedAt } from './account-row-actions';
import { colourOf } from './colour';
import {
  openList,
  rowMenuButton,
  saveTemplates,
  templateRow,
  templateTitle,
  uniqueTitle,
} from './entry-templates';
import { expectBadgedRow, expectWholeRowTint, titleLines } from './frequent-list-rows';
import { chooseLanguageAtSettings, type Language } from './language';
import {
  FREQUENT_TAB,
  monthly,
  openTab,
  recurring,
  RECURRING_TAB,
  saveRecurring,
  startOn,
  TABS,
  WARNING,
  yearly,
} from './recurring-entries';
import { textStyle } from './shares';
import { tabOf } from './tabs';
import { expectNoSidewaysScroll, PHONE } from './viewport';

const PARKED = { x: 2, y: 2 } as const;

const WRAPPING = 'WWWWWWWW MMMMMMMM WWWWWWWW MMMMMMMM ww';

async function saveTwoOn(page: Page, tab: (typeof TABS)[number]): Promise<readonly [string, string]> {
  const titles = [uniqueTitle('Pointed'), uniqueTitle('Other')] as const;
  await startOn(page);
  if (tab === FREQUENT_TAB) {
    await saveTemplates(page, 'Two-line mode', titles.map((title) => recurring(title)));
  } else {
    await saveRecurring(page, recurring(titles[0]), monthly('2026-12-15'));
    await saveRecurring(page, recurring(titles[1]), monthly('2026-12-20'));
  }
  return titles;
}

for (const tab of TABS) {
  const parts = tab === FREQUENT_TAB ? (['grip', 'Title', 'menu'] as const) : (['Title', 'menu'] as const);

  test(`tints the whole row on ${tab}, and no other row, under a pointer on its ${parts.join(' or its ')}`, async ({ page }) => {
    test.slow();
    const [pointed, other] = await saveTwoOn(page, tab);
    const list = await openTab(page, tab);
    const at = { grip: grip(list, pointed), Title: templateTitle(list, pointed), menu: rowMenuButton(list, pointed) };

    await page.mouse.move(PARKED.x, PARKED.y);
    for (const title of [pointed, other]) await expectWholeRowTint(templateRow(list, title), false, `${title} at rest`);

    for (const part of parts) {
      await test.step(`the pointer on the ${part}`, async () => {
        await page.mouse.move(PARKED.x, PARKED.y);
        await at[part].hover();
        await expectWholeRowTint(templateRow(list, pointed), true, `the whole row is tinted from its ${part}`);
        await expectWholeRowTint(templateRow(list, other), false, 'the other row is not tinted');
      });
    }
  });
}

type Wording = {
  readonly button: string;
  readonly recurringTab: string;
  readonly monthly: string;
  readonly yearly: string;
  readonly days: readonly [monthly: string, yearly: string];
};

const WORDING: Readonly<Record<Language, Wording>> = {
  en: {
    button: 'Frequent & recurring',
    recurringTab: RECURRING_TAB,
    monthly: 'Monthly',
    yearly: 'Yearly',
    days: ['Dec 15', 'Mar 2, 2027'],
  },
  ko: {
    button: '\uC790\uC8FC \u00B7 \uBC18\uBCF5 \uAC70\uB798',
    recurringTab: '\uBC18\uBCF5 \uAC70\uB798',
    monthly: '\uB9E4\uC6D4',
    yearly: '\uB9E4\uB144',
    days: ['12\uC6D4 15\uC77C', '2027\uB144 3\uC6D4 2\uC77C'],
  },
  ja: {
    button: '\u3088\u304F\u4F7F\u3046\u30FB\u7E70\u308A\u8FD4\u3057',
    recurringTab: '\u7E70\u308A\u8FD4\u3057\u4ED5\u8A33',
    monthly: '\u6BCE\u6708',
    yearly: '\u6BCE\u5E74',
    days: ['12\u670815\u65E5', '2027\u5E743\u67082\u65E5'],
  },
};

for (const language of ['en', 'ko', 'ja'] as const) {
  const wording = WORDING[language];

  test(`shows the repeat right after the Title and the day alone on the line below, in ${language}`, async ({ page }) => {
    test.slow();
    const [rent, fee] = [uniqueTitle('Rent'), uniqueTitle('Fee')];
    await startOn(page);
    await saveRecurring(page, recurring(rent), monthly('2026-12-15'));
    await saveRecurring(page, recurring(fee, '2000'), yearly('2027-03-02'));
    if (language !== 'en') await chooseLanguageAtSettings(page, language);
    await page.goto('/entries');
    await page.getByRole('button', { name: wording.button, exact: true }).click();
    const list = page.getByRole('dialog', { name: wording.button, exact: true });
    await tabOf(list, wording.recurringTab).click();

    const [rentDay, feeDay] = wording.days;
    await expectBadgedRow(list, { title: rent, every: wording.monthly, day: rentDay, amount: '1,000' });
    await expectBadgedRow(list, { title: fee, every: wording.yearly, day: feeDay, amount: '2,000' });
  });
}

for (const width of [PHONE.width, 320]) {
  test(`keeps the repeat after the last word of a Title that wraps, and the amount in the row, at ${String(width)}px`, async ({ page }) => {
    test.slow();
    await startOn(page);
    await saveRecurring(page, recurring(WRAPPING, '999999999'), monthly('2026-12-15'));
    await page.setViewportSize({ width, height: PHONE.height });
    await page.goto('/entries');
    const list = await openTab(page, RECURRING_TAB);

    expect(await titleLines(list, WRAPPING), 'the Title wraps').toBeGreaterThan(1);
    await expectBadgedRow(list, { title: WRAPPING, every: 'Monthly', day: 'Dec 15', amount: '999,999,999' });
    await expectNoSidewaysScroll(page);
  });
}

test('gives Monthly and Yearly one small badge on a fill of its own, in no warning colour even on a due row', async ({ page }) => {
  test.slow();
  const [due, later] = [uniqueTitle('Due'), uniqueTitle('Later')];
  await startOn(page);
  await saveRecurring(page, recurring(due), monthly('2026-11-05'));
  await saveRecurring(page, recurring(later), yearly('2027-03-02'));
  const list = await openList(page);
  await page.mouse.move(PARKED.x, PARKED.y);
  const badges = [
    [due, templateRow(list, due).getByText('Monthly', { exact: true })],
    [later, templateRow(list, later).getByText('Yearly', { exact: true })],
  ] as const;

  const looks = [];
  for (const [title, badge] of badges) {
    const look = await textStyle(badge);
    expect(look.fontSize, 'smaller than the Title').toBeLessThan((await textStyle(templateTitle(list, title))).fontSize);
    expect(await colourOf(badge)).not.toBe(WARNING);
    const box = await boxOf(badge, `the badge of ${title}`);
    const row = await boxOf(templateRow(list, title), `the row of ${title}`);
    const middle = box.y + box.height / 2;
    const [fill, surface] = await paintedAt(page, [
      { x: box.x + 1, y: middle },
      { x: row.x + 2, y: middle },
    ]);
    expect(fill, 'the badge sits on a fill apart from its row').not.toEqual(surface);
    looks.push({ size: look.fontSize, weight: look.fontWeight, colour: look.color, fill });
  }
  expect(looks[1]).toEqual(looks[0]);
});
