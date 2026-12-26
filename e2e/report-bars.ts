import { expect, type Locator } from '@playwright/test';
import { bottom, type Box, boxOf, centre } from './accounts';
import { amountCell, reportRow } from './report-tables';
import { fontsSettled, textBox } from './shares';

export type BarRow = readonly [label: string, amount: number];

export type ShownRow = readonly [label: string, amount: string, share: string];

const ORIGIN_TOLERANCE = 1;

const LENGTH_TOLERANCE = 2;

const GAP_BEFORE_AMOUNT = 24;

const ROW_EDGE = 16;

export const barOf = (row: Locator): Locator => row.getByTestId('report-bar').filter({ visible: true });

const rightOf = (box: Box): number => box.x + box.width;

export async function barBox(table: Locator, label: string): Promise<Box> {
  const bar = barOf(reportRow(table, label));
  await expect(bar, `the bar of ${label}`).toHaveCount(1);
  return boxOf(bar, `the bar of ${label}`);
}

export async function expectNoBars(table: Locator, labels: readonly string[]): Promise<void> {
  for (const label of labels) {
    await expect(reportRow(table, label), `the row of ${label}`).toBeVisible();
    await expect(barOf(reportRow(table, label)), `no bar on ${label}`).toHaveCount(0);
  }
}

export async function barWidths(table: Locator, labels: readonly string[]): Promise<readonly number[]> {
  await fontsSettled(table);
  const widths: number[] = [];
  for (const label of labels) widths.push((await barBox(table, label)).width);
  return widths;
}

export async function expectProportionalBars(table: Locator, rows: readonly BarRow[]): Promise<void> {
  await fontsSettled(table);
  const drawn: { readonly label: string; readonly amount: number; readonly box: Box }[] = [];
  for (const [label, amount] of rows) drawn.push({ label, amount, box: await barBox(table, label) });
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

export async function expectBarFillsUpToAmounts(table: Locator, largest: string, labels: readonly string[]): Promise<void> {
  await fontsSettled(table);
  const bar = await barBox(table, largest);
  const edges: number[] = [];
  for (const label of labels) edges.push((await textBox(amountCell(table, label))).left);
  const widest = Math.min(...edges);
  expect(rightOf(bar), `the bar of ${largest} ends before the amounts`).toBeLessThanOrEqual(widest + 0.5);
  expect(widest - rightOf(bar), `the bar of ${largest} fills the space up to the amounts`).toBeLessThanOrEqual(
    GAP_BEFORE_AMOUNT,
  );
}

export async function expectBarOverRowWidth(row: Locator, what: string): Promise<void> {
  const bar = await boxOf(barOf(row), `the bar of ${what}`);
  const whole = await boxOf(row, `the row of ${what}`);
  expect(Math.abs(bar.x - whole.x), `the bar of ${what} starts at its row's left`).toBeLessThanOrEqual(ROW_EDGE);
  expect(Math.abs(rightOf(whole) - rightOf(bar)), `the bar of ${what} ends at its row's right`).toBeLessThanOrEqual(
    ROW_EDGE,
  );
}

export async function expectBarOnRowLine(row: Locator, name: Locator, amount: Locator, what: string): Promise<void> {
  await expect(barOf(row), `the bar of ${what}`).toHaveCount(1);
  const bar = await boxOf(barOf(row), `the bar of ${what}`);
  const named = await textBox(name);
  const figure = await textBox(amount);
  expect(bar.x, `the bar of ${what} comes after its name`).toBeGreaterThanOrEqual(named.right - 0.5);
  expect(rightOf(bar), `the bar of ${what} comes before its amount`).toBeLessThanOrEqual(figure.left + 0.5);
  expect(
    Math.abs(centre(bar).y - (figure.top + figure.bottom) / 2),
    `the bar of ${what} is on its row's line`,
  ).toBeLessThanOrEqual(6);
}

export async function expectBarUnderFigures(row: Locator, above: readonly Locator[], what: string): Promise<void> {
  await expect(barOf(row), `the bar of ${what}`).toHaveCount(1);
  const bar = await boxOf(barOf(row), `the bar of ${what}`);
  for (const text of above) {
    expect(bar.y, `the bar of ${what} is under its name and figures`).toBeGreaterThanOrEqual(
      (await textBox(text)).bottom - 1,
    );
  }
  expect(bottom(bar), `the bar of ${what} stays in its row`).toBeLessThanOrEqual(
    bottom(await boxOf(row, `the row of ${what}`)) + 0.5,
  );
  await expectBarOverRowWidth(row, what);
}

export async function expectRowsAsRead(table: Locator, rows: readonly ShownRow[], total: readonly [string, string]): Promise<void> {
  await expect(table.getByRole('columnheader')).toHaveCount(3);
  await expect(table.getByRole('row')).toHaveCount(rows.length + 2);
  await expect(table.getByRole('rowheader')).toHaveCount(rows.length + 1);
  for (const [label, amount, share] of rows) {
    await expect(reportRow(table, label).getByRole('cell'), `the cells of ${label}`).toHaveText([amount, share]);
  }
  await expect(reportRow(table, total[0]).getByRole('cell'), `the cells of ${total[0]}`).toHaveText([total[1]]);
}

export async function expectTotalsAsRead(table: Locator, rows: readonly (readonly [string, string])[]): Promise<void> {
  await expect(table.getByRole('columnheader')).toHaveCount(0);
  await expect(table.getByRole('row')).toHaveCount(rows.length);
  await expect(table.getByRole('rowheader')).toHaveText(rows.map(([label]) => label));
  for (const [label, amount] of rows) {
    await expect(reportRow(table, label).getByRole('cell'), `the cells of ${label}`).toHaveText([amount]);
  }
}
