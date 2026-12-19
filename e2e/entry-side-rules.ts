import { expect, type Locator } from '@playwright/test';
import { boxOf } from './accounts';
import { colourOf } from './colour';
import { type Heading, type Side, SIDES } from './entries';
import { amountIn, firstOn, headerBottom, lineOf, type ShownLine } from './entry-density';
import { parseRgb, pixelProbeSource, type Query, type Seen } from './pixel-rules';

const SAMPLE_WIDTH = 24;

export async function expectSideRulesAndHairline(
  entry: Locator,
  heading: Heading,
  lines: readonly ShownLine[],
): Promise<void> {
  await entry.scrollIntoViewIfNeeded();
  const page = entry.page();
  const frame = await boxOf(entry, 'the Entry');
  const above = await headerBottom(entry, heading);
  const first = { Debit: firstOn(lines, 'Debit'), Credit: firstOn(lines, 'Credit') } satisfies Record<Side, ShownLine>;
  const boxes = {
    Debit: await boxOf(lineOf(entry, first.Debit), 'the first Debit line'),
    Credit: await boxOf(lineOf(entry, first.Credit), 'the first Credit line'),
  };
  const rules = await Promise.all(
    SIDES.map(async (side) => {
      const box = boxes[side];
      const width = Math.min(SAMPLE_WIDTH, box.width - 8);
      return {
        x0: box.x - frame.x + 4,
        x1: box.x - frame.x + 4 + width,
        y0: above - frame.y,
        y1: box.y - frame.y,
        colour: parseRgb(await colourOf(amountIn(entry, first[side]))),
      };
    }),
  );
  const query: Query = {
    rules,
    hairline: {
      x0: boxes.Debit.x + boxes.Debit.width - frame.x,
      x1: boxes.Credit.x - frame.x,
      y0: boxes.Credit.y - frame.y + 2,
      y1: boxes.Credit.y - frame.y + boxes.Credit.height - 2,
    },
  };
  const png = await page.screenshot({ clip: frame, scale: 'css' });
  const seen = await page.evaluate<Seen>(pixelProbeSource(png.toString('base64'), query));
  for (const [index, side] of SIDES.entries()) {
    expect(seen.rules[index], `the ${side} lines sit under a rule in the ${side} colour`).toBe(true);
  }
  expect(seen.hairline, 'a hairline runs between the Sides beside the first lines').toBe(true);
}
