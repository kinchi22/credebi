import { expect, type Locator, type Page } from '@playwright/test';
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

export const SHARE_COLUMN_FORMER_WIDTH = 96;

export const SHARE_FONT_FLOOR = 11.5;

export const LONG_ACCOUNT_NAME = 'Quarterly professional membership dues and subscriptions';

type Rendered = {
  readonly nodeType: number;
  readonly textContent: string | null;
  readonly childNodes: ArrayLike<Rendered>;
  readonly ownerDocument: {
    readonly body: { append: (element: Rendered) => void };
    readonly defaultView: {
      getComputedStyle: (element: Rendered) => {
        readonly fontSize: string;
        readonly fontWeight: string;
        readonly color: string;
        readonly lineHeight: string;
      };
    } | null;
    createElement: (tag: string) => Rendered & { style: { color: string }; remove: () => void };
  };
};

type Overflow = { readonly scrollWidth: number; readonly clientWidth: number };

export type TextStyle = {
  readonly fontSize: number;
  readonly fontWeight: number;
  readonly color: string;
  readonly lineHeight: number;
};

const textStyleOf = (cell: Rendered): TextStyle => {
  const holder = (node: Rendered): Rendered | null => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3 && (child.textContent ?? '').trim() !== '') return node;
      const inner = holder(child);
      if (inner !== null) return inner;
    }
    return null;
  };
  const style = cell.ownerDocument.defaultView?.getComputedStyle(holder(cell) ?? cell);
  return {
    fontSize: Number.parseFloat(style?.fontSize ?? 'NaN'),
    fontWeight: Number.parseFloat(style?.fontWeight ?? 'NaN'),
    color: style?.color ?? '',
    lineHeight: Number.parseFloat(style?.lineHeight ?? 'NaN'),
  };
};

const mutedColour = (cell: Rendered): string => {
  const probe = cell.ownerDocument.createElement('span');
  probe.style.color = 'var(--color-text-muted)';
  cell.ownerDocument.body.append(probe);
  const colour = cell.ownerDocument.defaultView?.getComputedStyle(probe).color ?? '';
  probe.remove();
  return colour;
};

const overflowOf = (element: Overflow): Overflow => ({
  scrollWidth: element.scrollWidth,
  clientWidth: element.clientWidth,
});

export const textStyle = (locator: Locator): Promise<TextStyle> => locator.evaluate(textStyleOf);

export async function expectQuietShare(table: Locator, label: string): Promise<void> {
  const amount = await textStyle(amountCell(table, label));
  const share = await textStyle(shareCell(table, label));
  expect(share.fontSize, `the Share of ${label} is smaller than its amount`).toBeLessThan(amount.fontSize);
  expect(share.fontSize, `the Share of ${label} is not below the design floor`).toBeGreaterThanOrEqual(SHARE_FONT_FLOOR);
  expect(share.color, `the Share of ${label} is in the muted text colour`).toBe(
    await shareCell(table, label).evaluate(mutedColour),
  );
  const row = await boxOf(reportRow(table, label), `the row of ${label}`);
  const amountBox = await boxOf(amountCell(table, label), `the amount of ${label}`);
  expect(row.height, `the row of ${label} is no taller than its amount`).toBeLessThanOrEqual(amountBox.height + 0.5);
}

export async function expectNarrowAlignedShareColumn(table: Locator, labels: readonly string[]): Promise<void> {
  let edge: number | undefined;
  for (const label of labels) {
    const share = await boxOf(shareCell(table, label), `the Share of ${label}`);
    expect(share.width, 'the Share column is narrower than it was').toBeLessThan(SHARE_COLUMN_FORMER_WIDTH);
    const right = share.x + share.width;
    edge ??= right;
    expect(right, `the Share of ${label} ends where the others do`).toBeCloseTo(edge, 0);
  }
}

export async function expectNothingClipped(page: Page, table: Locator, labels: readonly string[]): Promise<void> {
  const shown = await boxOf(table, 'the table');
  const viewportWidth = Number(await page.evaluate('document.documentElement.clientWidth'));
  expect(shown.x + shown.width, 'the table ends inside the window').toBeLessThanOrEqual(viewportWidth + 0.5);
  expect(Number(await page.evaluate('document.documentElement.scrollWidth'))).toBeLessThanOrEqual(viewportWidth);
  const sizes = await table.evaluate(overflowOf);
  expect(sizes.scrollWidth, 'the table does not scroll sideways').toBeLessThanOrEqual(sizes.clientWidth);
  for (const label of labels) {
    const cell = shareCell(table, label);
    const fit = await cell.evaluate(overflowOf);
    expect(fit.scrollWidth, `the Share of ${label} is not clipped`).toBeLessThanOrEqual(fit.clientWidth);
    const style = await textStyle(cell);
    const box = await boxOf(cell, `the Share of ${label}`);
    expect(box.height, `the Share of ${label} is on one line`).toBeLessThan(style.lineHeight * 1.5);
    const amount = await boxOf(amountCell(table, label), `the amount of ${label}`);
    expect(amount.x + amount.width, `the amount of ${label} ends before its Share`).toBeLessThanOrEqual(box.x + 0.5);
  }
}

const nameControl = (table: Locator, label: string, kind: 'group' | 'account'): Locator =>
  reportRow(table, label).getByRole(kind === 'group' ? 'button' : 'link', { name: label, exact: true });

export async function expectGroupHeavierThanAccount(table: Locator, group: string, account: string): Promise<void> {
  const groupName = await textStyle(nameControl(table, group, 'group'));
  const accountName = await textStyle(nameControl(table, account, 'account'));
  expect(groupName.fontWeight, `${group} is heavier than ${account}`).toBeGreaterThan(accountName.fontWeight);
  const groupAmount = await textStyle(amountCell(table, group));
  const accountAmount = await textStyle(amountCell(table, account));
  expect(groupAmount.fontWeight, `the subtotal of ${group} is heavier than the amount of ${account}`).toBeGreaterThan(
    accountAmount.fontWeight,
  );
}

export async function expectSharesStyledAlike(table: Locator, labels: readonly string[]): Promise<void> {
  const [first, ...others] = await Promise.all(labels.map((label) => textStyle(shareCell(table, label))));
  for (const [index, other] of others.entries()) {
    expect(other, `the Share of ${labels[index + 1] ?? ''} is styled as the Share of ${labels[0] ?? ''}`).toEqual(first);
  }
}
