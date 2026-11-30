import { expect, type Locator } from '@playwright/test';
import { boxOf } from './accounts';
import { reportRow } from './report-tables';

export const NO_SHARE = '\u2014';

export type Shares = Readonly<Record<string, string>>;

export const shareCell = (table: Locator, label: string): Locator => reportRow(table, label).getByRole('cell').nth(1);

export async function expectShares(table: Locator, shares: Shares): Promise<void> {
  for (const [label, share] of Object.entries(shares)) {
    await expect(shareCell(table, label), `the Share of ${label}`).toHaveText(share);
  }
}

export async function expectNoShares(table: Locator, labels: readonly string[]): Promise<void> {
  for (const label of labels) {
    await expect(reportRow(table, label).getByRole('cell'), `no Share on ${label}`).toHaveCount(1);
    await expect(reportRow(table, label)).not.toContainText('%');
    await expect(reportRow(table, label)).not.toContainText(NO_SHARE);
  }
}

export async function expectHiddenShareHeader(table: Locator, name: string): Promise<void> {
  await expect(table.getByRole('columnheader')).toHaveCount(3);
  const header = table.getByRole('columnheader', { name, exact: true });
  await expect(header).toHaveCount(1);
  const box = await header.boundingBox();
  expect(box === null || (box.width <= 1 && box.height <= 1), 'the column headers are visually hidden').toBe(true);
}

export async function expectShareColumn(table: Locator, labels: readonly string[]): Promise<void> {
  const first = await boxOf(shareCell(table, labels[0] ?? ''), 'the first Share');
  for (const label of labels) {
    const amount = await boxOf(reportRow(table, label).getByRole('cell').first(), `the amount of ${label}`);
    const share = await boxOf(shareCell(table, label), `the Share of ${label}`);
    expect(share.x, `the Share of ${label} comes after its amount`).toBeGreaterThanOrEqual(amount.x + amount.width - 0.5);
    expect(share.y + share.height / 2, `the Share of ${label} is on its row`).toBeCloseTo(amount.y + amount.height / 2, 0);
    expect(share.x, `the Share of ${label} starts where the others do`).toBeCloseTo(first.x, 0);
    expect(share.width, `the Share of ${label} is as wide as the others`).toBeCloseTo(first.width, 0);
    await expect(shareCell(table, label)).toHaveCSS('text-align', /^(right|end)$/);
  }
}
