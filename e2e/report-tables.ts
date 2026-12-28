import { expect, type Locator, type Page } from '@playwright/test';
import { bottom, type Box, boxOf } from './accounts';
import { escaped } from './entries';

export type ReportRow = readonly [label: string, amount: string];

export const reportTables = (page: Page): Locator => page.getByRole('main').getByRole('table');

export const namedTable = (page: Page, name: string): Locator =>
  page.getByRole('main').getByRole('table', { name, exact: true });

export const atZero = (names: readonly string[]): ReportRow[] => names.map((name) => [name, '0'] as const);

export const zeroRows = (first: string, names: readonly string[]): ReportRow[] => atZero([first, ...names]);

export const maybeFixedName = (name: string): RegExp => new RegExp(`^${escaped(name)}(\\s*Fixed)?$`);

export const reportRow = (table: Locator, label: string | RegExp): Locator =>
  table.getByRole('row').filter({ has: table.page().getByRole('rowheader', { name: label, exact: true }) });

export const amountCell = (table: Locator, label: string): Locator =>
  reportRow(table, label).getByRole('cell').first();

export const accountLink = (page: Page, table: string, name: string): Locator =>
  namedTable(page, table).getByRole('link', { name, exact: true });

export async function expectRows(table: Locator, rows: readonly ReportRow[]): Promise<void> {
  await expect(table.getByRole('rowheader')).toHaveText(rows.map(([label]) => label));
  for (const [label, amount] of rows) {
    await expect(amountCell(table, label)).toHaveText(amount);
  }
}

export type Column = 'left' | 'right';

export type ReportPanels = Readonly<Record<Column | 'totals', Locator>>;

type PanelBoxes = Readonly<Record<Column | 'totals', Box>>;

const OTHER_COLUMN: Record<Column, Column> = { left: 'right', right: 'left' };

async function boxesOf(panels: ReportPanels): Promise<PanelBoxes> {
  return {
    left: await boxOf(panels.left, 'the left table'),
    right: await boxOf(panels.right, 'the right table'),
    totals: await boxOf(panels.totals, 'the Totals table'),
  };
}

export async function expectTwoColumnsWithTotalsUnder(panels: ReportPanels, under: Column): Promise<PanelBoxes> {
  const boxes = await boxesOf(panels);
  const { left, right, totals } = boxes;
  const column = boxes[under];
  expect(left.x + left.width).toBeLessThanOrEqual(right.x);
  expect(right.y).toBeCloseTo(left.y, 0);
  expect(totals.x).toBeCloseTo(column.x, 0);
  expect(totals.x + totals.width).toBeCloseTo(column.x + column.width, 0);
  expect(totals.y).toBeGreaterThanOrEqual(bottom(column));
  return boxes;
}

export async function expectTotalsDirectlyBelowShorter(panels: ReportPanels, shorter: Column): Promise<void> {
  const boxes = await expectTwoColumnsWithTotalsUnder(panels, shorter);
  expect(boxes.totals.y).toBeLessThan(bottom(boxes[OTHER_COLUMN[shorter]]));
}

export async function expectOneColumn(top: Locator, ...below: readonly Locator[]): Promise<void> {
  let above = await boxOf(top, 'the top table of the column');
  for (const table of below) {
    const box = await boxOf(table, 'a table lower in the column');
    expect(box.x).toBeCloseTo(above.x, 0);
    expect(box.y).toBeGreaterThanOrEqual(bottom(above));
    above = box;
  }
}

export const groupControl = (table: Locator, group: string): Locator =>
  reportRow(table, group).getByRole('button', { name: group, exact: true });

export async function expectGroupControls(table: Locator, expanded: Readonly<Record<string, boolean>>): Promise<void> {
  await expect(table.getByRole('button')).toHaveText(Object.keys(expanded));
  for (const [group, open] of Object.entries(expanded)) {
    await expect(groupControl(table, group)).toHaveAttribute('aria-expanded', String(open));
  }
}

export async function expectLabels(table: Locator, labels: readonly string[]): Promise<void> {
  await expect(table.getByRole('rowheader')).toHaveText(labels);
}

export async function reloadUntilExpanded(page: Page, control: Locator, expanded: boolean): Promise<void> {
  await expect(async () => {
    await page.reload();
    await expect(control).toHaveAttribute('aria-expanded', String(expanded), { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
}

export async function collapseGroup(table: Locator, group: string): Promise<void> {
  await groupControl(table, group).click();
  await expect(groupControl(table, group)).toHaveAttribute('aria-expanded', 'false');
}
