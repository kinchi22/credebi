import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { BOOKS_OPEN, boxOf } from './accounts';
import {
  ACCENT_TEXT,
  expectTooltip as expectMonthTooltip,
  expectMonths,
  fromMonth as trendFromMonth,
  trendChart,
  type TrendMonth,
} from './assets-and-liabilities-trend';
import { entryOn, intoCash, postEntries } from './entries';
import { earned, spent } from './income-statement';
import {
  expectPeriods,
  expectTooltip as expectPeriodTooltip,
  fromMonth as incomeFromMonth,
  incomeTrendPath,
  period,
  revenueOnly,
} from './income-statement-trend';
import { tabTo } from './language';
import { TREND_PATH } from './routes';
import { signIn } from './session';
import { PHONE } from './viewport';

const FOCUS_RING = `2px solid ${ACCENT_TEXT}`;

type Point = { readonly x: number; readonly y: number };

type Mark = readonly [what: string, selector: string];

type Trend = {
  readonly name: string;
  readonly open: (page: Page) => Promise<void>;
  readonly fromMonth: (page: Page) => Locator;
  readonly mainMark: Mark;
  readonly otherMarks: readonly Mark[];
  readonly expectFirst: (page: Page) => Promise<void>;
  readonly expectSecond: (page: Page) => Promise<void>;
};

const june = period('Jun 2026', revenueOnly('3,000'));
const july = period('Jul 2026', ['0', '5,000', '-5,000']);

const cashJune: TrendMonth = ['2026-06', '3,000', '0', '3,000'];
const cashJuly: TrendMonth = ['2026-07', '3,000', '5,000', '-2,000'];

const TRENDS: readonly Trend[] = [
  {
    name: 'Income statement trend',
    open: async (page) => {
      await postEntries(page, [
        earned('2026-06-15', `Pay ${randomUUID()}`, '3000'),
        spent('2026-07-15', `Spend ${randomUUID()}`, '5000'),
      ]);
      await page.goto(incomeTrendPath('2026-06', '2026-07'));
      await expectPeriods(page, ['3,000', '5,000', '-2,000'], [june, july]);
    },
    fromMonth: incomeFromMonth,
    mainMark: ['a bar', '.recharts-bar-rectangle'],
    otherMarks: [['a dot', '.recharts-line-dot']],
    expectFirst: (page) => expectPeriodTooltip(page, june),
    expectSecond: (page) => expectPeriodTooltip(page, july),
  },
  {
    name: 'Assets and liabilities trend',
    open: async (page) => {
      await postEntries(page, [
        intoCash('2026-06-15', `Paid in ${randomUUID()}`, '3000'),
        entryOn('2026-07-15', `Charged ${randomUUID()}`, 'Food', 'Credit card payable', '5000'),
      ]);
      await page.goto(`${TREND_PATH}?from=2026-06&to=2026-07`);
      await expectMonths(page, [cashJune, cashJuly]);
    },
    fromMonth: trendFromMonth,
    mainMark: ['a dot', '.recharts-line-dot'],
    otherMarks: [],
    expectFirst: (page) => expectMonthTooltip(page, cashJune),
    expectSecond: (page) => expectMonthTooltip(page, cashJuly),
  },
];

async function centreOf(target: Locator, what: string): Promise<Point> {
  const box = await boxOf(target, what);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const firstMark = (page: Page, selector: string): Locator => trendChart(page).locator(selector).first();

async function bringChartIntoView(page: Page): Promise<void> {
  await trendChart(page).evaluate((chart: { readonly scrollIntoView: (options: { readonly block: 'center' }) => void }) => {
    chart.scrollIntoView({ block: 'center' });
  });
}

type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

type Drawn = {
  readonly tagName: string;
  readonly parentElement: Drawn | null;
  readonly getAttribute: (name: string) => string | null;
  readonly contains: (other: Drawn) => boolean;
  readonly getBoundingClientRect: () => Box;
  readonly querySelectorAll: (selectors: string) => Iterable<Drawn>;
};

type Outline = { readonly outlineStyle: string; readonly outlineWidth: string; readonly outlineColor: string };

const outlinesOnChart = (page: Page): Promise<readonly string[]> =>
  trendChart(page).evaluate((chart: Drawn) => {
    const { getComputedStyle } = globalThis as unknown as { readonly getComputedStyle: (element: Drawn) => Outline };
    const around: Drawn[] = [];
    for (let element = chart.parentElement; element !== null; element = element.parentElement) {
      around.push(element);
    }
    const whole = chart.getBoundingClientRect();
    return [...around, chart, ...chart.querySelectorAll('*')].flatMap((element) => {
      const style = getComputedStyle(element);
      if (style.outlineStyle === 'none' || style.outlineWidth === '0px') return [];
      const box = element.getBoundingClientRect();
      const isWhole =
        element.contains(chart) &&
        [box.x - whole.x, box.y - whole.y, box.width - whole.width, box.height - whole.height].every(
          (difference) => Math.abs(difference) <= 1,
        );
      const where = isWhole ? 'the whole chart' : `${element.tagName} ${element.getAttribute('class') ?? ''}`;
      return [`${style.outlineWidth} ${style.outlineStyle} ${style.outlineColor} around ${where}`];
    });
  });

async function expectNoOutline(page: Page, after: string): Promise<void> {
  expect(await outlinesOnChart(page), `outlines after ${after}`).toEqual([]);
}

async function expectRingAroundChart(page: Page): Promise<void> {
  await expect.poll(() => outlinesOnChart(page)).toEqual([`${FOCUS_RING} around the whole chart`]);
}

async function pressEveryPlace(page: Page, trend: Trend, press: (at: Point) => Promise<void>): Promise<void> {
  await bringChartIntoView(page);
  const chart = await boxOf(trendChart(page), 'the chart');

  for (const [what, selector] of [trend.mainMark, ...trend.otherMarks]) {
    await press(await centreOf(firstMark(page, selector), what));
    await trend.expectFirst(page);
    await expectNoOutline(page, `pressing ${what}`);
  }

  const dots = trendChart(page).locator('.recharts-line-dot');
  const second = await centreOf(dots.nth(1), 'the second dot');
  await press({ x: second.x, y: chart.y + 16 });
  await trend.expectSecond(page);
  await expectNoOutline(page, 'pressing the empty plot area');

  await press({ x: chart.x + 8, y: chart.y + chart.height / 2 });
  await expectNoOutline(page, 'pressing the y axis');
}

async function pressFirstMarkThenArrow(page: Page, trend: Trend, press: (at: Point) => Promise<void>): Promise<void> {
  await bringChartIntoView(page);
  const [what, selector] = trend.mainMark;
  await press(await centreOf(firstMark(page, selector), what));
  await trend.expectFirst(page);

  await page.keyboard.press('ArrowRight');

  await trend.expectSecond(page);
  await expectRingAroundChart(page);
}

for (const trend of TRENDS) {
  test.describe(trend.name, () => {
    test.beforeEach(async ({ page }) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
      await trend.open(page);
    });

    test('draws no outline on the chart or inside it when clicked, and shows the tooltip', async ({ page }) => {
      await pressEveryPlace(page, trend, ({ x, y }) => page.mouse.click(x, y));
    });

    test('rings the whole chart when reached by Tab, and the arrow keys move the tooltip', async ({ page }) => {
      await expect(trend.fromMonth(page)).toBeVisible();
      await tabTo(page, trendChart(page));
      await trend.expectFirst(page);
      await expectRingAroundChart(page);

      await page.keyboard.press('ArrowRight');
      await trend.expectSecond(page);
      await expectRingAroundChart(page);

      await page.keyboard.press('ArrowLeft');
      await trend.expectFirst(page);
    });

    test('moves the tooltip and rings the whole chart on an arrow key after a click', async ({ page }) => {
      await pressFirstMarkThenArrow(page, trend, ({ x, y }) => page.mouse.click(x, y));
    });

    test.describe('by touch', () => {
      test.use({ viewport: PHONE, hasTouch: true });

      test('draws no outline on the chart or inside it when tapped, and shows the tooltip', async ({ page }) => {
        await pressEveryPlace(page, trend, ({ x, y }) => page.touchscreen.tap(x, y));
      });

      test('moves the tooltip and rings the whole chart on an arrow key after a tap', async ({ page }) => {
        await pressFirstMarkThenArrow(page, trend, ({ x, y }) => page.touchscreen.tap(x, y));
      });
    });
  });
}
