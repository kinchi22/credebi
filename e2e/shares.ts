import { expect, type Locator } from '@playwright/test';
import { boxOf } from './accounts';
import { amountCell, reportRow } from './report-tables';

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

type Sized = { readonly width: number; readonly height: number };

type Styled = {
  readonly parentElement: Styled | null;
  readonly tagName: string;
  readonly ownerDocument: {
    readonly defaultView: {
      getComputedStyle: (element: Styled) => { readonly clip: string; readonly clipPath: string };
    } | null;
  };
  getBoundingClientRect: () => Sized;
};

const hiddenWithin = (header: Styled): boolean => {
  for (let each: Styled | null = header; each !== null; each = each.parentElement) {
    const { width, height } = each.getBoundingClientRect();
    const style = each.ownerDocument.defaultView?.getComputedStyle(each);
    if ((width <= 1 && height <= 1) || /inset\(50%\)|rect\(0(px)?, 0(px)?, 0(px)?, 0(px)?\)/.test(`${style?.clip ?? ''} ${style?.clipPath ?? ''}`)) {
      return true;
    }
    if (each.tagName === 'TABLE') return false;
  }
  return false;
};

export async function expectColumnHeaders(table: Locator, shareName: string): Promise<void> {
  const headers = table.getByRole('columnheader');
  await expect(headers).toHaveCount(3);
  await expect(headers.nth(1)).toHaveAccessibleName(/\S/);
  await expect(headers.nth(2)).toHaveAccessibleName(shareName);
  for (const header of await headers.all()) {
    expect(await header.evaluate(hiddenWithin), 'the column headers are visually hidden').toBe(true);
  }
}

export async function expectShareColumn(table: Locator, labels: readonly string[]): Promise<void> {
  const first = await boxOf(shareCell(table, labels[0] ?? ''), 'the first Share');
  for (const label of labels) {
    const amount = await boxOf(amountCell(table, label), `the amount of ${label}`);
    const share = await boxOf(shareCell(table, label), `the Share of ${label}`);
    expect(share.x, `the Share of ${label} comes after its amount`).toBeGreaterThanOrEqual(amount.x + amount.width - 0.5);
    expect(share.y + share.height / 2, `the Share of ${label} is on its row`).toBeCloseTo(amount.y + amount.height / 2, 0);
    expect(share.x, `the Share of ${label} starts where the others do`).toBeCloseTo(first.x, 0);
    expect(share.width, `the Share of ${label} is as wide as the others`).toBeCloseTo(first.width, 0);
    await expect(shareCell(table, label)).toHaveCSS('text-align', /^(right|end)$/);
  }
}
