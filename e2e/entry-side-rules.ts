import { expect, type Locator } from '@playwright/test';
import { boxOf } from './accounts';
import { type Heading, type Side } from './entries';
import { firstOn, headerBottom, lineOf, type ShownLine } from './entry-density';

type Element = {
  readonly parentElement: Element | null;
  readonly getBoundingClientRect: () => { readonly top: number; readonly left: number };
  readonly ownerDocument: {
    readonly elementFromPoint: (x: number, y: number) => Element | null;
    readonly defaultView: {
      readonly getComputedStyle: (element: Element) => Readonly<Record<string, string>>;
    } | null;
  };
};

type Scan = {
  readonly from: number;
  readonly to: number;
  readonly across: number;
  readonly edge: 'Top' | 'Left';
};

async function colourDrawnAt(entry: Locator, scan: Scan): Promise<string | undefined> {
  return entry.evaluate((root: Element, { from, to, across, edge }: Scan) => {
    const style = root.ownerDocument.defaultView?.getComputedStyle.bind(root.ownerDocument.defaultView);
    if (style === undefined) return undefined;
    for (let along = from; along < to; along += 0.5) {
      const x = edge === 'Top' ? across : along;
      const y = edge === 'Top' ? along : across;
      for (let each = root.ownerDocument.elementFromPoint(x, y); each !== null; each = each.parentElement) {
        const computed = style(each);
        const width = Number.parseFloat(computed[`border${edge}Width`] ?? '0');
        const origin = each.getBoundingClientRect();
        const inside = edge === 'Top' ? y - origin.top : x - origin.left;
        if (width > 0 && inside >= 0 && inside < width && computed[`border${edge}Style`] !== 'none') {
          return computed[`border${edge}Color`];
        }
      }
    }
    return undefined;
  }, { ...scan });
}

export async function expectSideRulesAndHairline(
  entry: Locator,
  heading: Heading,
  lines: readonly ShownLine[],
): Promise<void> {
  await entry.scrollIntoViewIfNeeded();
  const rules: Partial<Record<Side, string | undefined>> = {};
  const boxes = {
    Debit: await boxOf(lineOf(entry, firstOn(lines, 'Debit')), 'the first Debit line'),
    Credit: await boxOf(lineOf(entry, firstOn(lines, 'Credit')), 'the first Credit line'),
  };
  const above = await headerBottom(entry, heading);
  for (const side of ['Debit', 'Credit'] as const) {
    const first = boxes[side];
    rules[side] = await colourDrawnAt(entry, {
      from: above,
      to: first.y,
      across: first.x + 8,
      edge: 'Top',
    });
    expect(rules[side], `the ${side} lines sit under a Side-coloured rule`).toBeDefined();
    expect(rules[side], `the ${side} rule is coloured`).not.toBe('rgba(0, 0, 0, 0)');
  }
  expect(rules['Debit'], 'the Debit and Credit rules differ in colour').not.toBe(rules['Credit']);

  const hairline = await colourDrawnAt(entry, {
    from: boxes.Debit.x + boxes.Debit.width,
    to: boxes.Credit.x,
    across: boxes.Credit.y + boxes.Credit.height / 2,
    edge: 'Left',
  });
  expect(hairline, 'a hairline runs between the Sides').toBeDefined();
}
