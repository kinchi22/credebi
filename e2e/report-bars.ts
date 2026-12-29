import { expect, type Locator, type Page, type ViewportSize } from '@playwright/test';
import { bottom, boxOf, centre, type Box, right } from './accounts';
import {
  amountCell,
  collapseGroup,
  expectRows,
  groupControl,
  reloadUntilExpanded,
  reportRow,
  type ReportRow,
} from './report-tables';
import { expectColumnHeaders, expectShares, fontsSettled, shareCell, textBox } from './shares';
import { expectNoSidewaysScroll, PHONE, WIDE } from './viewport';

export type BarRow = readonly [label: string, amount: number];

export type ShownRow = readonly [label: string, amount: string, share: string];

export type BarSection = {
  readonly table: Locator;
  readonly rows: readonly BarRow[];
  readonly withoutBar?: readonly string[];
  readonly total?: string;
};

export type CollapsibleSection = {
  readonly table: Locator;
  readonly shown: readonly string[];
  readonly group?: { readonly name: string; readonly accounts: readonly string[] };
};

const ORIGIN_TOLERANCE = 1;

const LENGTH_TOLERANCE = 2;

const GAP_BEFORE_AMOUNT = 24;

const ROW_EDGE = 16;

const LINE_TOLERANCE = 6;

const UNSEEN_LENGTH = 0.5;

export const barOf = (row: Locator): Locator => row.getByTestId('report-bar').filter({ visible: true });

const rowName = (row: Locator): Locator => row.getByRole('rowheader');

export const largestOf = (rows: readonly BarRow[]): string =>
  rows.reduce((found, each) => (each[1] > found[1] ? each : found))[0];

export async function barBox(row: Locator, what: string): Promise<Box> {
  await expect(barOf(row), `the bar of ${what}`).toHaveCount(1);
  return boxOf(barOf(row), `the bar of ${what}`);
}

export async function expectNoBars(table: Locator, labels: readonly string[]): Promise<void> {
  for (const label of labels) {
    await expect(reportRow(table, label), `the row of ${label}`).toBeVisible();
    await expect(barOf(reportRow(table, label)), `no bar on ${label}`).toHaveCount(0);
  }
}

async function barWidths(table: Locator, labels: readonly string[]): Promise<readonly number[]> {
  await fontsSettled(table);
  const widths: number[] = [];
  for (const label of labels) widths.push((await barBox(reportRow(table, label), label)).width);
  return widths;
}

export async function expectProportionalBars(table: Locator, rows: readonly BarRow[]): Promise<void> {
  await fontsSettled(table);
  const drawn: { readonly label: string; readonly amount: number; readonly box: Box }[] = [];
  for (const [label, amount] of rows) drawn.push({ label, amount, box: await barBox(reportRow(table, label), label) });
  const largest = drawn.reduce((found, each) => (each.amount > found.amount ? each : found));
  for (const { label, amount, box } of drawn) {
    expect(Math.abs(box.x - largest.box.x), `the bar of ${label} starts where the others do`).toBeLessThanOrEqual(
      ORIGIN_TOLERANCE,
    );
    expect(
      Math.abs(box.width - (largest.box.width * amount) / largest.amount),
      `the bar of ${label} is in proportion to ${largest.label}'s`,
    ).toBeLessThanOrEqual(LENGTH_TOLERANCE);
  }
}

async function expectBarTooShortToSee(table: Locator, label: string): Promise<void> {
  const row = reportRow(table, label);
  await expect(row, `the row of ${label}`).toBeVisible();
  const widths = await row
    .getByTestId('report-bar')
    .evaluateAll((bars: readonly { getBoundingClientRect: () => { readonly width: number } }[]) =>
      bars.map((bar) => bar.getBoundingClientRect().width),
    );
  expect(Math.max(0, ...widths), `the bar of ${label} is not lengthened to be seen`).toBeLessThanOrEqual(UNSEEN_LENGTH);
}

export async function expectTrueLengthOfSmallBar(
  page: Page,
  path: string,
  table: Locator,
  large: BarRow,
  small: string,
): Promise<void> {
  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(path);
    await expectProportionalBars(table, [large]);
    await expectBarTooShortToSee(table, small);
  }
}

export async function expectBarsHidden(table: Locator, labels: readonly string[]): Promise<void> {
  for (const label of labels) {
    const bar = barOf(reportRow(table, label));
    await expect(bar, `the bar of ${label}`).toHaveCount(1);
    await expect(bar, `the bar of ${label}`).toHaveText('');
  }
  const exposed = await table
    .getByTestId('report-bar')
    .evaluateAll(
      (bars: readonly { closest: (selector: string) => unknown }[]) =>
        bars.filter((bar) => bar.closest('[aria-hidden="true"]') === null).length,
    );
  expect(exposed, 'bars not hidden from assistive technology').toBe(0);
}

async function expectBarFillsUpToAmounts(table: Locator, largest: string, labels: readonly string[]): Promise<void> {
  await fontsSettled(table);
  const bar = await barBox(reportRow(table, largest), largest);
  const lefts: number[] = [];
  for (const label of labels) lefts.push((await textBox(amountCell(table, label))).left);
  const amountsStart = Math.min(...lefts);
  expect(right(bar), `the bar of ${largest} ends before the amounts`).toBeLessThanOrEqual(amountsStart + 0.5);
  expect(amountsStart - right(bar), `the bar of ${largest} fills the space up to the amounts`).toBeLessThanOrEqual(
    GAP_BEFORE_AMOUNT,
  );
}

export async function expectBarOverRowWidth(row: Locator, what: string): Promise<void> {
  const bar = await barBox(row, what);
  const whole = await boxOf(row, `the row of ${what}`);
  expect(Math.abs(bar.x - whole.x), `the bar of ${what} starts at its row's left`).toBeLessThanOrEqual(ROW_EDGE);
  expect(Math.abs(right(whole) - right(bar)), `the bar of ${what} ends at its row's right`).toBeLessThanOrEqual(ROW_EDGE);
}

export async function expectBarUnderFigures(row: Locator, above: readonly Locator[], what: string): Promise<void> {
  const bar = await barBox(row, what);
  const whole = await boxOf(row, `the row of ${what}`);
  for (const text of above) {
    expect(bar.y, `the bar of ${what} is under its name and figures`).toBeGreaterThanOrEqual(
      (await textBox(text)).bottom - 1,
    );
  }
  expect(bottom(bar), `the bar of ${what} stays in its row`).toBeLessThanOrEqual(bottom(whole) + 0.5);
  expect(Math.abs(bar.x - whole.x), `the bar of ${what} starts at its row's left`).toBeLessThanOrEqual(ROW_EDGE);
}

async function expectBarOnRowLine(row: Locator, amount: Locator, what: string): Promise<void> {
  const bar = await barBox(row, what);
  const named = await textBox(rowName(row));
  const figure = await textBox(amount);
  expect(bar.x, `the bar of ${what} comes after its name`).toBeGreaterThanOrEqual(named.right - 0.5);
  expect(right(bar), `the bar of ${what} comes before its amount`).toBeLessThanOrEqual(figure.left + 0.5);
  expect(Math.abs(centre(bar).y - (figure.top + figure.bottom) / 2), `the bar of ${what} is on its row's line`).toBeLessThanOrEqual(
    LINE_TOLERANCE,
  );
}

export async function expectBarFillsColumn(
  viewport: ViewportSize,
  table: Locator,
  label: string,
  labels: readonly string[],
): Promise<void> {
  if (viewport.width === WIDE.width) {
    await expectBarFillsUpToAmounts(table, label, labels);
  } else {
    await expectBarOverRowWidth(reportRow(table, label), label);
  }
}

export async function expectScaledSections(page: Page, path: string, sections: readonly BarSection[]): Promise<void> {
  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(path);
    for (const { table, rows, withoutBar = [], total } of sections) {
      await expectProportionalBars(table, rows);
      const labels = [...rows.map(([label]) => label), ...withoutBar, ...(total === undefined ? [] : [total])];
      await expectBarFillsColumn(viewport, table, largestOf(rows), labels);
    }
  }
}

export async function expectPlacedBars(page: Page, path: string, sections: readonly BarSection[]): Promise<void> {
  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(path);
    for (const { table, rows, total } of sections) {
      for (const [label] of rows) {
        const row = reportRow(table, label);
        const amount = amountCell(table, label);
        if (viewport === WIDE) {
          await expectBarOnRowLine(row, amount, label);
          continue;
        }
        const figures = total === undefined ? [amount] : [amount, shareCell(table, label)];
        await expectBarUnderFigures(row, [rowName(row), ...figures], label);
        if (label === largestOf(rows)) await expectBarOverRowWidth(row, label);
      }
    }
  }
}

export async function expectBarColours(
  page: Page,
  path: string,
  bars: readonly (readonly [table: Locator, label: string, colour: string])[],
): Promise<void> {
  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(path);
    for (const [table, label, colour] of bars) {
      await expect(barOf(reportRow(table, label)), `the bar of ${label}`).toHaveCSS('background-color', colour);
    }
  }
}

export async function expectBarsKeptThroughCollapse(
  page: Page,
  sections: readonly CollapsibleSection[],
  expectState: (expanded: boolean) => Promise<void> = () => Promise.resolve(),
): Promise<void> {
  const shown = sections.map(({ table, shown: labels }) => ({ table, labels }));
  const all = sections.map(({ table, shown: labels, group }) => ({
    table,
    labels: [...labels, ...(group?.accounts ?? [])],
  }));
  const groups = sections.flatMap(({ table, group }) => (group === undefined ? [] : [groupControl(table, group.name)]));
  const measure = async (of: typeof shown): Promise<readonly (readonly number[])[]> => {
    const widths: (readonly number[])[] = [];
    for (const { table, labels } of of) widths.push(await barWidths(table, labels));
    return widths;
  };
  const before = await measure(all);
  await expectState(true);
  const expectKept = async (of: typeof shown): Promise<void> => {
    const now = await measure(of);
    for (const [section, { labels }] of of.entries()) {
      for (const [index, label] of labels.entries()) {
        expect(now[section]?.[index], `the bar of ${label}`).toBeCloseTo(before[section]?.[index] ?? Number.NaN, 0);
      }
    }
  };

  for (const { table, group } of sections) {
    if (group !== undefined) await collapseGroup(table, group.name);
  }
  await expectKept(shown);
  await expectState(false);

  const last = groups.at(-1);
  if (last === undefined) throw new Error('a section has an Account group');
  await reloadUntilExpanded(page, last, false);
  for (const control of groups) await expect(control).toHaveAttribute('aria-expanded', 'false');
  await expectKept(shown);
  await expectState(false);

  for (const control of groups) {
    await control.click();
    await expect(control).toHaveAttribute('aria-expanded', 'true');
  }
  await expectKept(all);
  await expectState(true);
}

export async function expectLongNameBars(page: Page, path: string, table: Locator, rows: readonly [BarRow, BarRow]): Promise<void> {
  const [[long]] = rows;
  for (const viewport of [WIDE, PHONE]) {
    await page.setViewportSize(viewport);
    await page.goto(path);
    await expectProportionalBars(table, rows);
    const row = reportRow(table, long);
    const amount = amountCell(table, long);
    if (viewport === WIDE) {
      await expectBarOnRowLine(row, amount, long);
    } else {
      await expectBarUnderFigures(row, [rowName(row), amount], long);
      await expectBarOverRowWidth(row, long);
    }
    expect((await barBox(row, long)).width, 'the longest bar is long enough to see').toBeGreaterThan(20);
    await expectNoSidewaysScroll(page);
  }
}

async function expectCellNames(table: Locator, label: string, names: readonly string[]): Promise<void> {
  const row = reportRow(table, label);
  await expect(row.getByRole('rowheader'), `the name of the row header of ${label}`).toHaveAccessibleName(label);
  for (const [index, name] of names.entries()) {
    await expect(row.getByRole('cell').nth(index), `the name of a cell of ${label}`).toHaveAccessibleName(name);
  }
}

export async function expectRowsAsRead(
  table: Locator,
  shareName: string,
  rows: readonly ShownRow[],
  total: ReportRow,
  belowTotal: readonly ShownRow[] = [],
): Promise<void> {
  const shared = [...rows, ...belowTotal];
  await expectColumnHeaders(table, shareName);
  await expect(table.getByRole('columnheader')).toHaveText(['Account', 'Amount', shareName]);
  await expect(table.getByRole('row')).toHaveCount(shared.length + 2);
  await expectRows(table, [
    ...rows.map(([label, amount]) => [label, amount] as const),
    total,
    ...belowTotal.map(([label, amount]) => [label, amount] as const),
  ]);
  await expectShares(table, Object.fromEntries(shared.map(([label, , share]) => [label, share])));
  for (const [label, amount, share] of shared) {
    await expect(reportRow(table, label).getByRole('cell'), `the cells of ${label}`).toHaveCount(2);
    await expectCellNames(table, label, [amount, share]);
  }
  await expect(reportRow(table, total[0]).getByRole('cell'), `the cells of ${total[0]}`).toHaveCount(1);
  await expectCellNames(table, total[0], [total[1]]);
}

export async function expectTotalsAsRead(table: Locator, rows: readonly ReportRow[]): Promise<void> {
  await expect(table.getByRole('columnheader')).toHaveCount(0);
  await expect(table.getByRole('row')).toHaveCount(rows.length);
  await expectRows(table, rows);
  for (const [label, amount] of rows) {
    await expect(reportRow(table, label).getByRole('cell'), `the cells of ${label}`).toHaveCount(1);
    await expectCellNames(table, label, [amount]);
  }
}
