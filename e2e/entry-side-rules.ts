import { expect, type Locator } from '@playwright/test';
import { typeTile } from './account-type-cues';
import { boxOf } from './accounts';
import { colourOf } from './colour';
import { type Heading, type Side, SIDES } from './entries';
import { amountIn, firstOn, headerBottom, lineOf, nameIn, type ShownLine } from './entry-density';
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
  const tiles = {
    Debit: await boxOf(typeTile(lineOf(entry, first.Debit)).first(), 'the first Debit tile'),
    Credit: await boxOf(typeTile(lineOf(entry, first.Credit)).first(), 'the first Credit tile'),
  };
  const names = {
    Debit: await boxOf(nameIn(entry, first.Debit), 'the first Debit name'),
    Credit: await boxOf(nameIn(entry, first.Credit), 'the first Credit name'),
  };
  const debitAmount = await boxOf(amountIn(entry, first.Debit), 'the first Debit amount');
  const rules = await Promise.all(
    SIDES.map(async (side) => ({
      x0: tiles[side].x - frame.x,
      x1: tiles[side].x - frame.x + Math.min(SAMPLE_WIDTH, tiles[side].width),
      y0: above - frame.y,
      y1: Math.min(tiles[side].y, names[side].y) - frame.y,
      colour: parseRgb(await colourOf(amountIn(entry, first[side]))),
    })),
  );
  const query: Query = {
    rules,
    hairline: {
      x0: debitAmount.x + debitAmount.width - frame.x,
      x1: tiles.Credit.x - frame.x,
      y0: tiles.Credit.y - frame.y + 1,
      y1: tiles.Credit.y - frame.y + tiles.Credit.height - 1,
    },
  };
  const png = await page.screenshot({ clip: frame, scale: 'css' });
  const seen = await page.evaluate<Seen>(pixelProbeSource(png.toString('base64'), query));
  for (const [index, side] of SIDES.entries()) {
    expect(seen.rules[index], `the ${side} lines sit under a rule in the ${side} colour`).toBe(true);
  }
  expect(seen.hairline, 'a hairline runs between the Sides beside the first lines').toBe(true);
}
