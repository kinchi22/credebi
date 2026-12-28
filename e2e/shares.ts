import { expect, type Locator, type Page } from '@playwright/test';
import { boxOf } from './accounts';
import { expectNoSidewaysScroll } from './viewport';
import { amountCell, groupControl, reportRow } from './report-tables';

export const NO_SHARE = '\u2014';

export type Shares = Readonly<Record<string, string>>;

export const shareCell = (table: Locator, label: string | RegExp): Locator => reportRow(table, label).getByRole('cell').nth(1);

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


const SHARE_COLUMN_MAX_WIDTH = 96;

const SHARE_FONT_FLOOR = 11.5;

export const SEMIBOLD = 600;

export const LONG_ACCOUNT_NAME = 'Quarterly professional membership dues';

type DomNode = {
  readonly nodeType: number;
  readonly textContent: string | null;
  readonly childNodes: ArrayLike<DomNode>;
  readonly ownerDocument: {
    readonly body: { append: (element: DomNode) => void };
    readonly defaultView: {
      getComputedStyle: (element: DomNode) => {
        readonly fontSize: string;
        readonly fontWeight: string;
        readonly color: string;
        readonly lineHeight: string;
      };
    } | null;
    createElement: (tag: string) => DomNode & { style: { color: string }; remove: () => void };
    createRange: () => { selectNodeContents: (node: DomNode) => void; getClientRects: () => ArrayLike<TextRect> };
  };
  getBoundingClientRect: () => TextRect;
};

type TextRect = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };

type TextStyle = {
  readonly fontSize: number;
  readonly fontWeight: number;
  readonly color: string;
  readonly lineHeight: number;
};

type TextBox = TextRect & { readonly lines: number; readonly cell: TextRect };

const measureOf = (cell: DomNode): { readonly style: TextStyle; readonly box: TextBox } => {
  const textHolder = (node: DomNode): DomNode | null => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3 && (child.textContent ?? '').trim() !== '') return node;
      const inner = textHolder(child);
      if (inner !== null) return inner;
    }
    return null;
  };
  const holder = textHolder(cell) ?? cell;
  const computed = cell.ownerDocument.defaultView?.getComputedStyle(holder);
  const range = cell.ownerDocument.createRange();
  range.selectNodeContents(holder);
  const rects = Array.from(range.getClientRects());
  return {
    style: {
      fontSize: Number.parseFloat(computed?.fontSize ?? 'NaN'),
      fontWeight: Number.parseFloat(computed?.fontWeight ?? 'NaN'),
      color: computed?.color ?? '',
      lineHeight: Number.parseFloat(computed?.lineHeight ?? 'NaN'),
    },
    box: {
      left: Math.min(...rects.map((rect) => rect.left)),
      right: Math.max(...rects.map((rect) => rect.right)),
      top: Math.min(...rects.map((rect) => rect.top)),
      bottom: Math.max(...rects.map((rect) => rect.bottom)),
      lines: new Set(rects.map((rect) => Math.round(rect.top))).size,
      cell: cell.getBoundingClientRect(),
    },
  };
};

const mutedColour = (cell: DomNode): string => {
  const probe = cell.ownerDocument.createElement('span');
  probe.style.color = 'var(--color-text-muted)';
  cell.ownerDocument.body.append(probe);
  const colour = cell.ownerDocument.defaultView?.getComputedStyle(probe).color ?? '';
  probe.remove();
  return colour;
};

export const fontsSettled = async (table: Locator): Promise<void> => {
  await table.page().evaluate('document.fonts.ready');
};

export const textStyle = (locator: Locator): Promise<TextStyle> => locator.evaluate(measureOf).then(({ style }) => style);

export const textBox = (locator: Locator): Promise<TextBox> => locator.evaluate(measureOf).then(({ box }) => box);

export async function expectQuietShare(table: Locator, label: string): Promise<void> {
  await fontsSettled(table);
  const amount = await textStyle(amountCell(table, label));
  const share = await textStyle(shareCell(table, label));
  expect(share.fontSize, `the Share of ${label} is smaller than its amount`).toBeLessThan(amount.fontSize);
  expect(share.fontSize, `the Share of ${label} is not below the design floor`).toBeGreaterThanOrEqual(SHARE_FONT_FLOOR);
  expect(share.color, `the Share of ${label} is in the muted text colour`).toBe(
    await shareCell(table, label).evaluate(mutedColour),
  );
}

export async function expectNoTallerThanTotal(table: Locator, label: string, totalLabel: string): Promise<void> {
  await fontsSettled(table);
  const row = await boxOf(reportRow(table, label), `the row of ${label}`);
  const total = await boxOf(reportRow(table, totalLabel), `the row of ${totalLabel}`);
  expect(row.height, `the row of ${label} is no taller than ${totalLabel}, which has no Share`).toBeLessThanOrEqual(
    total.height + 0.5,
  );
}

export async function expectShareOnAmountLine(table: Locator, label: string): Promise<void> {
  await fontsSettled(table);
  const amount = await textBox(amountCell(table, label));
  const share = await textBox(shareCell(table, label));
  expect(share.left, `the Share of ${label} comes after its amount`).toBeGreaterThanOrEqual(amount.right - 0.5);
  expect(
    Math.abs((share.top + share.bottom) / 2 - (amount.top + amount.bottom) / 2),
    `the Share of ${label} stands on one line with its amount`,
  ).toBeLessThanOrEqual(3);
}

export async function expectNarrowAlignedShareColumn(table: Locator, labels: readonly string[]): Promise<void> {
  await fontsSettled(table);
  let edge: number | undefined;
  for (const label of labels) {
    const cell = await boxOf(shareCell(table, label), `the Share of ${label}`);
    expect(cell.width, 'the Share column is narrower than 96px').toBeLessThan(SHARE_COLUMN_MAX_WIDTH);
    const text = await textBox(shareCell(table, label));
    edge ??= text.right;
    expect(text.right, `the Share of ${label} ends where the others do`).toBeCloseTo(edge, 0);
  }
}

export async function expectNothingClipped(page: Page, table: Locator, labels: readonly string[]): Promise<void> {
  await fontsSettled(table);
  const viewportWidth = Number(await page.evaluate('document.documentElement.clientWidth'));
  await expectNoSidewaysScroll(page);
  for (const label of labels) {
    const share = await textBox(shareCell(table, label));
    expect(share.lines, `the Share of ${label} is on one line`).toBe(1);
    expect(share.left, `the Share of ${label} is not clipped on the left`).toBeGreaterThanOrEqual(share.cell.left - 0.5);
    expect(share.right, `the Share of ${label} is not clipped on the right`).toBeLessThanOrEqual(share.cell.right + 0.5);
    expect(share.right, `the Share of ${label} is inside the window`).toBeLessThanOrEqual(viewportWidth);
    const amount = await textBox(amountCell(table, label));
    expect(amount.right, `the amount of ${label} ends before its Share`).toBeLessThanOrEqual(share.left);
  }
}

export async function expectGroupHeavierThanAccount(table: Locator, group: string, account: string): Promise<void> {
  await fontsSettled(table);
  const groupName = await textStyle(groupControl(table, group));
  const accountName = await textStyle(reportRow(table, account).getByRole('link', { name: account, exact: true }));
  expect(groupName.fontWeight, `${group} is semibold`).toBeGreaterThanOrEqual(SEMIBOLD);
  expect(groupName.fontWeight, `${group} is heavier than ${account}`).toBeGreaterThan(accountName.fontWeight);
  const groupAmount = await textStyle(amountCell(table, group));
  const accountAmount = await textStyle(amountCell(table, account));
  expect(groupAmount.fontWeight, `the subtotal of ${group} is heavier than the amount of ${account}`).toBeGreaterThan(
    accountAmount.fontWeight,
  );
}

export async function expectSharesStyledAlike(table: Locator, labels: readonly string[]): Promise<void> {
  await fontsSettled(table);
  const [first, ...others] = await Promise.all(labels.map((label) => textStyle(shareCell(table, label))));
  for (const [index, other] of others.entries()) {
    expect(other, `the Share of ${labels[index + 1] ?? ''} is styled as the Share of ${labels[0] ?? ''}`).toEqual(first);
  }
}
