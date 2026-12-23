import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  CATEGORIES,
  choosePreset,
  DIRECTIONS,
  ENTRY_SEARCH_SCREEN,
  expectRange,
  fixToday,
  inUnit,
  NO_PRESET,
  openPicker,
  picker,
  presetChoice,
  pressedChoices,
  relativeName,
  relativeRange,
  reveal,
  SCREENS,
  screenAfter,
  startAt,
  trigger,
  watchRequests,
  yearChoices,
  yearsShown,
  type Category,
  type Screen,
} from './date-presets';
import { AMOUNT, entryOn, postEntries } from './entries';
import { resultFor } from './entry-search';
import { useLanguage } from './month-input';
import { queryOf } from './routes';
import { BOOKS_OPEN, signIn } from './session';
import { expectSettled, expectTabSelected, selectTab, tabOf, tabpanelOf } from './tabs';
import { HANGUL, JAPANESE } from './typed-text';
import { expectWithinPhone, PHONE, waitFrames, WIDE } from './viewport';

const TODAY = '2026-09-15';

const LATE_IN_THE_YEAR = '2026-12-31';

const MONTH_END = '2026-08-31';

const CALENDAR: readonly {
  readonly within: Exclude<Category, 'Relative'>;
  readonly name: string;
  readonly range: readonly [string, string];
}[] = [
  { within: 'Year', name: '2005', range: ['2005-01-01', '2005-12-31'] },
  { within: 'Quarter', name: 'Q2 2019', range: ['2019-04-01', '2019-06-30'] },
  { within: 'Month', name: 'Feb 2031', range: ['2031-02-01', '2031-02-28'] },
];

const CURRENT: readonly {
  readonly within: Exclude<Category, 'Relative'>;
  readonly name: string;
  readonly neighbour: string;
  readonly current: RegExp;
  readonly range: readonly [string, string];
}[] = [
  { within: 'Year', name: '2026', neighbour: '2025', current: /current year/i, range: ['2026-01-01', '2026-12-31'] },
  { within: 'Quarter', name: 'Q3 2026', neighbour: 'Q2 2026', current: /current quarter/i, range: ['2026-07-01', '2026-09-30'] },
  { within: 'Month', name: 'Sep 2026', neighbour: 'Aug 2026', current: /current month/i, range: ['2026-09-01', '2026-09-30'] },
];

const ARROWS: readonly {
  readonly within: Category;
  readonly start: string;
  readonly before: string;
  readonly after: string;
}[] = [
  { within: 'Year', start: '2026', before: '2025', after: '2026' },
  { within: 'Quarter', start: 'Q3 2026', before: 'Q2 2026', after: 'Q4 2026' },
  { within: 'Month', start: 'Sep 2026', before: 'Aug 2026', after: 'Oct 2026' },
  { within: 'Relative', start: relativeName('Around', 6), before: relativeName('Last', 6), after: relativeName('Next', 6) },
];

const TRIGGER_IN = { ko: '\uAE30\uAC04 \uC120\uD0DD', ja: '\u671F\u9593\u3092\u9078\u629E' } as const;

const LOCALISED = [
  { language: 'ko', script: HANGUL, month: '2026\uB144 6\uC6D4' },
  { language: 'ja', script: JAPANESE, month: '2026\u5E74' + '6\u6708' },
] as const;

const LATIN = /[A-Za-z]/;

type Scrollable = {
  readonly scrollHeight: number;
  readonly clientHeight: number;
  readonly querySelectorAll: (selector: string) => ArrayLike<Scrollable>;
};

const INVALID_STORAGE = "Storage.prototype.getItem = () => 'not-a-tab';";

const BLOCKED_STORAGE =
  "Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });";

const wholeName = (name: string): RegExp => new RegExp(`^${name}$`);

type Styled = { readonly outlineStyle: string; readonly outlineWidth: string; readonly boxShadow: string };

async function expectFocusRing(control: Locator): Promise<void> {
  await expect(control).toBeFocused();
  const shown = await control.evaluate((element: object) => {
    const { getComputedStyle } = globalThis as unknown as { readonly getComputedStyle: (element: object) => Styled };
    const style = getComputedStyle(element);
    return (style.outlineStyle !== 'none' && style.outlineWidth !== '0px') || style.boxShadow !== 'none';
  });
  expect(shown, 'a focused control shows a ring').toBe(true);
}

async function expectOutsideClosesWithoutChoosing(page: Page, screen: Screen, how: 'Escape' | 'outside'): Promise<void> {
  const url = page.url();
  const dialog = await openPicker(page);
  await selectTab(dialog, 'Year');
  if (how === 'Escape') {
    await page.keyboard.press('Escape');
  } else {
    await page.getByRole('heading', { level: 1 }).click();
  }
  await expect(dialog).toBeHidden();
  await expect(trigger(page)).toBeFocused();
  await expect(trigger(page)).toHaveAccessibleName(NO_PRESET);
  await expectRange(page, screen, ...screen.custom);
  expect(page.url()).toBe(url);
}

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.beforeEach(async ({ page }) => {
      await signIn(page);
    });

    test('has one trigger beside From and To on both widths, and no row of category buttons', async ({ page }) => {
      for (const viewport of [WIDE, PHONE]) {
        await page.setViewportSize(viewport);
        await startAt(page, screen, TODAY);

        await expect(trigger(page)).toHaveCount(1);
        await expect(trigger(page)).toBeVisible();
        await expect(trigger(page)).toHaveAccessibleName(NO_PRESET);
        await expect(page.getByRole('group', { name: 'Date presets', exact: true })).toHaveCount(0);
        for (const name of CATEGORIES) {
          await expect(page.getByRole('main').getByRole('button', { name, exact: true })).toHaveCount(0);
        }
      }
    });

    test('opens from the trigger by click, Enter and Space and not by hover, and closes on Escape or an outside click without choosing, returning focus to the trigger', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);
      const dialog = picker(page);

      await trigger(page).hover();
      await waitFrames(page, 30);
      await expect(dialog).toBeHidden();

      await trigger(page).click();
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(trigger(page)).toBeFocused();

      for (const key of ['Enter', 'Space']) {
        await trigger(page).focus();
        await page.keyboard.press(key);
        await expect(dialog).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(trigger(page)).toBeFocused();
      }

      for (const viewport of [WIDE, PHONE]) {
        await page.setViewportSize(viewport);
        for (const how of ['Escape', 'outside'] as const) {
          await expectOutsideClosesWithoutChoosing(page, screen, how);
        }
      }
    });

    test('opens as a popover anchored to the trigger from the wide width up', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);
      const dialog = await openPicker(page);

      const button = await trigger(page).boundingBox();
      const box = await dialog.boundingBox();
      expect(button).not.toBeNull();
      expect(box).not.toBeNull();
      if (button === null || box === null) return;
      expect(box.x).toBeLessThanOrEqual(button.x + button.width);
      expect(box.x + box.width).toBeGreaterThanOrEqual(button.x);
      expect(box.height).toBeLessThan(WIDE.height);
    });

    test('opens as a sheet from the foot of the page below the wide width, not covering the page whole', async ({ page }) => {
      await page.setViewportSize(PHONE);
      await startAt(page, screen, TODAY);
      const dialog = await openPicker(page);

      const box = await dialog.boundingBox();
      expect(box).not.toBeNull();
      if (box === null) return;
      expect(box.y + box.height).toBeCloseTo(PHONE.height, 0);
      expect(box.y).toBeGreaterThan(0);
      expect(box.height).toBeLessThan(PHONE.height);
      const heading = await page.getByRole('heading', { level: 1 }).boundingBox();
      expect(heading).not.toBeNull();
      expect((heading?.y ?? Number.NaN) + (heading?.height ?? Number.NaN)).toBeLessThanOrEqual(box.y);
    });

    test('shows twelve years a page with Previous and Next, and one year at a time between Previous year and Next year for Quarter and Month, with nothing scrolling', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);
      const dialog = await openPicker(page);

      await selectTab(dialog, 'Year');
      await expect(yearChoices(dialog)).toHaveCount(12);
      const first = await yearsShown(dialog);
      expect(first).toContain(2026);
      expect(first.at(-1)).toBe((first[0] ?? 0) + 11);

      await dialog.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(presetChoice(dialog, String((first.at(-1) ?? 0) + 1))).toBeVisible();
      await expect(yearChoices(dialog)).toHaveCount(12);
      expect((await yearsShown(dialog))[0]).toBe((first.at(-1) ?? 0) + 1);

      await dialog.getByRole('button', { name: 'Previous', exact: true }).click();
      await dialog.getByRole('button', { name: 'Previous', exact: true }).click();
      await expect(presetChoice(dialog, String((first[0] ?? 0) - 1))).toBeVisible();
      await expect(yearChoices(dialog)).toHaveCount(12);

      for (const [within, count, sample] of [
        ['Quarter', 4, 'Q1'],
        ['Month', 12, 'Jan'],
      ] as const) {
        await selectTab(dialog, within);
        await expect(yearChoices(dialog)).toHaveCount(count);
        await expect(presetChoice(dialog, `${sample} 2026`)).toBeVisible();
        await dialog.getByRole('button', { name: 'Next year', exact: true }).click();
        await expect(presetChoice(dialog, `${sample} 2027`)).toBeVisible();
        await expect(yearChoices(dialog)).toHaveCount(count);
        await dialog.getByRole('button', { name: 'Previous year', exact: true }).click();
        await dialog.getByRole('button', { name: 'Previous year', exact: true }).click();
        await expect(presetChoice(dialog, `${sample} 2025`)).toBeVisible();
      }

      for (const name of CATEGORIES) {
        await selectTab(dialog, name);
        const scrolls = await dialog.evaluate((root: Scrollable) => {
          const { getComputedStyle } = globalThis as unknown as {
            readonly getComputedStyle: (element: Scrollable) => { readonly overflowY: string };
          };
          return [root, ...Array.from(root.querySelectorAll('*'))].some((element) => {
            const { overflowY } = getComputedStyle(element);
            return (overflowY === 'auto' || overflowY === 'scroll') && element.scrollHeight > element.clientHeight;
          });
        });
        expect(scrolls, `nothing scrolls in the ${name} tab`).toBe(false);
      }
    });

    test('reaches 0001 and 9999 and the years around them', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);
      let dialog = await openPicker(page);
      await selectTab(dialog, 'Year');
      await reveal(dialog, 'Year', '0001');
      await expect(presetChoice(dialog, '0001')).toBeVisible();
      await presetChoice(dialog, '0001').click();
      await expectRange(page, screen, ...inUnit(screen, '0001-01-01', '0001-12-31'));
      await expect(trigger(page)).toHaveAccessibleName('0001');

      await page.goto(screen.rangePath(...inUnit(screen, '9999-12-01', '9999-12-31')));
      dialog = await openPicker(page);
      await expect(tabOf(dialog, 'Month')).toHaveAttribute('aria-selected', 'true');
      await expect(presetChoice(dialog, 'Dec 9999')).toHaveAttribute('aria-pressed', 'true');
      await dialog.getByRole('button', { name: 'Previous year', exact: true }).click();
      await expect(presetChoice(dialog, 'Dec 9998')).toBeVisible();
      await dialog.getByRole('button', { name: 'Next year', exact: true }).click();
      await presetChoice(dialog, 'Jan 9999').click();
      await expectRange(page, screen, ...inUnit(screen, '9999-01-01', '9999-01-31'));
      await expect(trigger(page)).toHaveAccessibleName('Jan 9999');
    });

    test(`offers the Relative matrix of last, around and next ${screen.lengths.join(', ')} months, in that column order, with no empty cell`, async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);
      const dialog = await openPicker(page);
      await selectTab(dialog, 'Relative');

      const cells = tabpanelOf(dialog).getByRole('button');
      await expect(cells).toHaveCount(screen.lengths.length * DIRECTIONS.length);
      for (const direction of DIRECTIONS) {
        for (const months of screen.lengths) {
          await expect(presetChoice(dialog, relativeName(direction, months))).toBeVisible();
        }
      }
      if (screen.unit === 'month') {
        for (const direction of DIRECTIONS) {
          await expect(presetChoice(dialog, relativeName(direction, 1))).toHaveCount(0);
        }
      }

      let rowTop = Number.NEGATIVE_INFINITY;
      for (const months of screen.lengths) {
        const boxes = await Promise.all(
          DIRECTIONS.map((direction) => presetChoice(dialog, relativeName(direction, months)).boundingBox()),
        );
        const [last, around, next] = boxes;
        expect(last && around && next, `row ${String(months)} is whole`).toBeTruthy();
        if (!last || !around || !next) return;
        expect(last.x).toBeLessThan(around.x);
        expect(around.x).toBeLessThan(next.x);
        expect(Math.abs(last.y - around.y)).toBeLessThan(2);
        expect(Math.abs(around.y - next.y)).toBeLessThan(2);
        expect(last.y).toBeGreaterThan(rowTop);
        rowTop = last.y;
      }
    });

    test('fills the range of every Relative preset for a fixed today', async ({ page }) => {
      test.slow();
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);

      for (const direction of DIRECTIONS) {
        for (const months of screen.lengths) {
          const name = relativeName(direction, months);
          await choosePreset(page, 'Relative', name);
          await expectRange(page, screen, ...relativeRange(screen, TODAY, direction, months));
          await expect(trigger(page)).toHaveAccessibleName(name);
        }
      }
    });

    if (screen.unit === 'day') {
      test('fills the range of every Relative preset from the last day of a month, a month on either side having no such day', async ({ page }) => {
        test.slow();
        await page.setViewportSize(WIDE);
        await startAt(page, screen, MONTH_END);

        for (const direction of DIRECTIONS) {
          for (const months of screen.lengths) {
            await choosePreset(page, 'Relative', relativeName(direction, months));
            await expectRange(page, screen, ...relativeRange(screen, MONTH_END, direction, months));
          }
        }
      });
    }

    test('fills the range of a Year, Quarter or Month preset far from today, with the range in the URL', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);

      for (const { within, name, range } of CALENDAR) {
        await choosePreset(page, within, name);
        const [from, to] = inUnit(screen, ...range);
        await expectRange(page, screen, from, to);
        await expect(page).toHaveURL((url) => url.searchParams.get('from') === from && url.searchParams.get('to') === to);
        await expect(trigger(page)).toHaveAccessibleName(name);
      }
    });

    test('submits once when a preset is chosen, as typed dates do, and closes', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);
      const requests = watchRequests(page, screen.path);

      const beforeTyped = requests();
      await screen.show(page, ...inUnit(screen, '2026-06-01', '2026-06-30'));
      await expectRange(page, screen, ...inUnit(screen, '2026-06-01', '2026-06-30'));
      await waitFrames(page, 30);
      const typed = requests() - beforeTyped;
      expect(typed).toBeGreaterThan(0);

      const beforeChosen = requests();
      await choosePreset(page, 'Month', 'Jul 2026');
      await expectRange(page, screen, ...inUnit(screen, '2026-07-01', '2026-07-31'));
      await expect(picker(page)).toBeHidden();
      await waitFrames(page, 30);
      expect(requests() - beforeChosen).toBe(typed);

      await page.goBack();
      await expectRange(page, screen, ...inUnit(screen, '2026-06-01', '2026-06-30'));
    });

    test('changes neither the fields, the URL nor the shown range, and makes no request, while moving between tabs, years and year pages', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);
      const url = page.url();
      const requests = watchRequests(page, screen.path);
      const before = requests();

      const dialog = await openPicker(page);
      for (const name of CATEGORIES) {
        await selectTab(dialog, name);
      }
      await selectTab(dialog, 'Year');
      await dialog.getByRole('button', { name: 'Next', exact: true }).click();
      await dialog.getByRole('button', { name: 'Previous', exact: true }).click();
      await selectTab(dialog, 'Quarter');
      await dialog.getByRole('button', { name: 'Next year', exact: true }).click();
      await selectTab(dialog, 'Month');
      await dialog.getByRole('button', { name: 'Previous year', exact: true }).click();
      await waitFrames(page, 30);

      await expectRange(page, screen, ...screen.custom);
      expect(page.url()).toBe(url);
      expect(requests() - before).toBe(0);

      await page.keyboard.press('Escape');
      await expect(trigger(page)).toHaveAccessibleName(NO_PRESET);
      expect(requests() - before).toBe(0);
    });

    test('names the Applied preset on the trigger, presses only it in the picker, and reads Choose a period when none matches', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);
      const dialog = await openPicker(page);
      for (const name of CATEGORIES) {
        await selectTab(dialog, name);
        await expect(pressedChoices(dialog)).toHaveCount(0);
      }
      await page.keyboard.press('Escape');

      const chosen: readonly (readonly [Category, string])[] = [
        ['Year', '2025'],
        ['Quarter', 'Q2 2026'],
        ['Month', 'Jun 2026'],
        ['Relative', relativeName('Last', 6)],
      ];
      for (const [within, name] of chosen) {
        await choosePreset(page, within, name);
        await expect(trigger(page)).toHaveAccessibleName(name);

        const reopened = await openPicker(page);
        await expectTabSelected(reopened, CATEGORIES, within);
        await expect(pressedChoices(reopened)).toHaveCount(1);
        await expect(presetChoice(reopened, name)).toHaveAttribute('aria-pressed', 'true');
        for (const other of CATEGORIES.filter((category) => category !== within)) {
          await selectTab(reopened, other);
          await expect(pressedChoices(reopened)).toHaveCount(0);
        }
        await page.keyboard.press('Escape');
      }
    });

    test('gives the whole name of a long Applied preset to the trigger while keeping the form within a phone', async ({ page }) => {
      await page.setViewportSize(PHONE);
      await startAt(page, screen, TODAY);
      const name = relativeName('Around', 36);

      await choosePreset(page, 'Relative', name);

      await expect(trigger(page)).toHaveAccessibleName(name);
      await expectWithinPhone(page, trigger(page));
    });

    test('marks the current year, quarter and month with a hidden label, alone and when also the Applied preset', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);

      let dialog = await openPicker(page);
      for (const { within, name, neighbour, current } of CURRENT) {
        await selectTab(dialog, within);
        await expect(presetChoice(dialog, name)).toHaveAccessibleName(current);
        await expect(presetChoice(dialog, neighbour)).not.toHaveAccessibleName(/current/i);
      }
      await selectTab(dialog, 'Relative');
      await expect(dialog.getByRole('button', { name: /current/i })).toHaveCount(0);
      await page.keyboard.press('Escape');

      for (const { within, name, current, range } of CURRENT) {
        await choosePreset(page, within, name);
        await expectRange(page, screen, ...inUnit(screen, ...range));
        dialog = await openPicker(page);
        await expect(presetChoice(dialog, name)).toHaveAttribute('aria-pressed', 'true');
        await expect(presetChoice(dialog, name)).toHaveAccessibleName(current);
        await page.keyboard.press('Escape');
      }
    });

    test('names the Applied preset after typed dates and after a link', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);

      const lastSix = relativeRange(screen, TODAY, 'Last', 6);
      const typed: readonly { readonly range: readonly [string, string]; readonly name: string }[] = [
        { range: inUnit(screen, '2026-06-01', '2026-06-30'), name: 'Jun 2026' },
        { range: inUnit(screen, '2026-04-01', '2026-06-30'), name: 'Q2 2026' },
        { range: inUnit(screen, '2025-01-01', '2025-12-31'), name: '2025' },
        { range: lastSix, name: relativeName('Last', 6) },
        { range: screen.custom, name: NO_PRESET },
      ];
      for (const { range, name } of typed) {
        await screen.show(page, ...range);
        await expect(trigger(page)).toHaveAccessibleName(name);
      }

      for (const { range, name } of typed) {
        await page.goto(screen.rangePath(...range));
        await expect(trigger(page)).toHaveAccessibleName(name);
      }
    });

    test('keeps a chosen Last 12 months in December, names the same range typed or linked as the year, and follows each page through reload, back and forward', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, LATE_IN_THE_YEAR);
      const year = inUnit(screen, '2026-01-01', '2026-12-31');
      const lastTwelve = relativeName('Last', 12);

      await choosePreset(page, 'Relative', lastTwelve);
      await expectRange(page, screen, ...year);
      await expect(trigger(page)).toHaveAccessibleName(lastTwelve);

      await page.reload();
      await expectRange(page, screen, ...year);
      await expect(trigger(page)).toHaveAccessibleName(lastTwelve);

      await screen.show(page, ...year);
      await expect(trigger(page)).toHaveAccessibleName('2026');

      await page.goBack();
      await expect(trigger(page)).toHaveAccessibleName(lastTwelve);
      await page.goBack();
      await expect(trigger(page)).toHaveAccessibleName(NO_PRESET);
      await page.goForward();
      await expect(trigger(page)).toHaveAccessibleName(lastTwelve);
      await page.goForward();
      await expect(trigger(page)).toHaveAccessibleName('2026');

      await page.goto(screen.rangePath(...year));
      await expect(trigger(page)).toHaveAccessibleName('2026');
    });

    test('ignores a malformed or mismatched preset in the URL, and drops a chosen one on a later day without moving the bookmarked days', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, LATE_IN_THE_YEAR);
      await choosePreset(page, 'Relative', relativeName('Last', 12));
      const preset = queryOf(page).get('preset');
      expect(preset, 'a chosen preset is carried in the URL').not.toBeNull();
      const year = inUnit(screen, '2026-01-01', '2026-12-31');

      await page.goto(`${screen.rangePath(...year)}&preset=not-a-preset`);
      await expect(trigger(page)).toHaveAccessibleName('2026');

      const february = inUnit(screen, '2026-02-01', '2026-02-28');
      await page.goto(`${screen.rangePath(...february)}&preset=${encodeURIComponent(preset ?? '')}`);
      await expect(trigger(page)).toHaveAccessibleName('Feb 2026');

      await page.goto(`${screen.rangePath(...screen.custom)}&preset=${encodeURIComponent(preset ?? '')}`);
      await expect(trigger(page)).toHaveAccessibleName(NO_PRESET);

      await startAt(page, screen, TODAY);
      await choosePreset(page, 'Relative', relativeName('Last', 6));
      const bookmark = page.url();
      const chosen = relativeRange(screen, TODAY, 'Last', 6);
      await expectRange(page, screen, ...chosen);

      await fixToday(page, screen.unit === 'month' ? '2026-10-01' : '2026-09-16');
      await page.goto(bookmark);
      await expectRange(page, screen, ...chosen);
      await expect(trigger(page)).toHaveAccessibleName(NO_PRESET);
    });

    test('opens on the Applied preset tab and its year page, and on the last tab chosen from, else Month', async ({ page }) => {
      await page.setViewportSize(WIDE);
      for (const { within, name, range } of CALENDAR) {
        await startAt(page, screen, TODAY, inUnit(screen, ...range));
        const dialog = await openPicker(page);
        await expectTabSelected(dialog, CATEGORIES, within);
        await expect(presetChoice(dialog, name)).toHaveAttribute('aria-pressed', 'true');
        await page.keyboard.press('Escape');
      }
      await startAt(page, screen, TODAY, relativeRange(screen, TODAY, 'Next', 12));
      const relative = await openPicker(page);
      await expectTabSelected(relative, CATEGORIES, 'Relative');
      await page.keyboard.press('Escape');

      await startAt(page, screen, TODAY);
      const fresh = await openPicker(page);
      await expectTabSelected(fresh, CATEGORIES, 'Month');
      await page.keyboard.press('Escape');

      await choosePreset(page, 'Quarter', 'Q2 2026');
      await startAt(page, screen, TODAY);
      const remembered = await openPicker(page);
      await expectTabSelected(remembered, CATEGORIES, 'Quarter');
      await selectTab(remembered, 'Year');
      await page.keyboard.press('Escape');
      await page.reload();
      const kept = await openPicker(page);
      await expectTabSelected(kept, CATEGORIES, 'Quarter');
      await page.keyboard.press('Escape');

      const other = screenAfter(screen);
      await startAt(page, other, TODAY);
      const elsewhere = await openPicker(page);
      await expectTabSelected(elsewhere, CATEGORIES, 'Month');
      await page.keyboard.press('Escape');
      await choosePreset(page, 'Relative', relativeName('Last', 6));

      await startAt(page, screen, TODAY);
      const apart = await openPicker(page);
      await expectTabSelected(apart, CATEGORIES, 'Quarter');
    });

    test('stores nothing but the tab name of the last preset chosen', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);
      const stored = async (): Promise<Record<string, string>> =>
        JSON.parse(String(await page.evaluate('JSON.stringify(Object.fromEntries(Object.entries(localStorage)))'))) as Record<string, string>;
      const before = await stored();

      await choosePreset(page, 'Month', 'Jun 2026');

      const written = Object.entries(await stored()).filter(([key, value]) => before[key] !== value);
      expect(written).toHaveLength(1);
      expect(JSON.stringify(written)).toMatch(/month/i);
      expect(JSON.stringify(written)).not.toMatch(/2026|Jun|from/);
    });

    for (const [storage, install] of [
      ['invalid', INVALID_STORAGE],
      ['blocked', BLOCKED_STORAGE],
    ] as const) {
      test(`opens on Month and still chooses a preset without an error when storage is ${storage}`, async ({ page }) => {
        const errors: Error[] = [];
        page.on('pageerror', (error) => errors.push(error));
        await page.addInitScript(install);
        await page.setViewportSize(WIDE);
        await startAt(page, screen, TODAY);

        const dialog = await openPicker(page);
        await expectTabSelected(dialog, CATEGORIES, 'Month');
        await presetChoice(dialog, 'Jun 2026').click();

        await expectRange(page, screen, ...inUnit(screen, '2026-06-01', '2026-06-30'));
        await expect(trigger(page)).toHaveAccessibleName('Jun 2026');
        expect(errors).toEqual([]);
      });
    }

    test('moves across the tabs and the choices with the arrow keys, the current and Applied choices included, each focused control showing the focus ring', async ({ page }) => {
      await page.setViewportSize(WIDE);
      await startAt(page, screen, TODAY);
      await trigger(page).focus();
      await expectFocusRing(trigger(page));
      const dialog = await openPicker(page);

      await expectTabSelected(dialog, CATEGORIES, 'Month');
      await tabOf(dialog, 'Month').focus();
      await page.keyboard.press('ArrowRight');
      await expectFocusRing(tabOf(dialog, 'Relative'));
      await page.keyboard.press('Enter');
      await expectTabSelected(dialog, CATEGORIES, 'Relative');
      for (const name of ['Month', 'Quarter', 'Year'] as const) {
        await page.keyboard.press('ArrowLeft');
        await expect(tabOf(dialog, name)).toBeFocused();
        await page.keyboard.press('Enter');
        await expectTabSelected(dialog, CATEGORIES, name);
      }

      for (const { within, start, before, after } of ARROWS) {
        await selectTab(dialog, within);
        await presetChoice(dialog, start).focus();
        await expectFocusRing(presetChoice(dialog, start));
        await page.keyboard.press('ArrowLeft');
        await expect(presetChoice(dialog, before)).toBeFocused();
        await expectFocusRing(presetChoice(dialog, before));
        await page.keyboard.press('ArrowRight');
        await expect(presetChoice(dialog, start)).toBeFocused();
        if (within !== 'Year') {
          await page.keyboard.press('ArrowRight');
          await expect(presetChoice(dialog, after)).toBeFocused();
        }
      }

      await selectTab(dialog, 'Relative');
      await presetChoice(dialog, relativeName('Last', 6)).focus();
      await page.keyboard.press('ArrowDown');
      await expect(presetChoice(dialog, relativeName('Last', 12))).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(presetChoice(dialog, relativeName('Last', 6))).toBeFocused();
      await page.keyboard.press('Escape');

      await choosePreset(page, 'Month', 'Jun 2026');
      const reopened = await openPicker(page);
      await presetChoice(reopened, 'Jun 2026').focus();
      await expectFocusRing(presetChoice(reopened, 'Jun 2026'));
      await page.keyboard.press('ArrowRight');
      await expect(presetChoice(reopened, 'Jul 2026')).toBeFocused();
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowLeft');
      await expect(presetChoice(reopened, 'May 2026')).toBeFocused();
    });

    for (const { language, script, month } of LOCALISED) {
      test(`reads every string of the picker in ${language}`, async ({ page }) => {
        await useLanguage(page, language);
        await page.setViewportSize(WIDE);
        await fixToday(page, TODAY);
        await page.goto(screen.rangePath(screen.custom[0], screen.custom[1]));
        const name = TRIGGER_IN[language];
        const button = page.getByRole('main').getByRole('button', { name: wholeName(name) });
        await expect(button).toBeVisible();

        await button.click();
        const dialog = page.getByRole('dialog', { name: wholeName(name) });
        await expect(dialog).toBeVisible();
        const tabs = dialog.getByRole('tab');
        await expect(tabs).toHaveCount(CATEGORIES.length);
        for (const index of [0, 1, 2, 3]) {
          await tabs.nth(index).click();
          await expectSettled(dialog);
          await expect(dialog).not.toContainText(LATIN);
          await expect(dialog).toContainText(script);
          await expect(dialog.getByRole('button', { name: LATIN })).toHaveCount(0);
        }
        await tabs.nth(2).click();
        await expectSettled(dialog);
        await dialog.getByRole('button', { name: new RegExp(`^${month}`) }).click();

        await expect(dialog).toBeHidden();
        await expect(page.getByRole('main').getByRole('button', { name: wholeName(month) })).toBeVisible();
        await expect(page.getByRole('main').getByRole('button', { name: wholeName(month) })).not.toHaveAccessibleName(LATIN);
      });
    }
  });
}

test('runs the Entry search for the range of the preset chosen, listing the Entries in it and no others', async ({ page }) => {
  const run = randomUUID();
  const june = `June ${run}`;
  const lastYear = `Last year ${run}`;
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, [
    entryOn('2026-06-10', june, 'Food', 'Cash', AMOUNT),
    entryOn('2025-12-31', lastYear, 'Food', 'Cash', AMOUNT),
  ]);
  await startAt(page, ENTRY_SEARCH_SCREEN, TODAY);

  await choosePreset(page, 'Month', 'Jun 2026');
  await expect(resultFor(page, june)).toHaveCount(1);
  await expect(resultFor(page, lastYear)).toHaveCount(0);

  await choosePreset(page, 'Year', '2025');
  await expect(resultFor(page, lastYear)).toHaveCount(1);
  await expect(resultFor(page, june)).toHaveCount(0);
});
