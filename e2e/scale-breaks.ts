import { expect, type Locator, type Page, type ViewportSize } from '@playwright/test';
import { bottom, type Box, boxOf, right } from './accounts';
import { parseRgb, type Rgb } from './pixel-rules';
import {
  barBox,
  barOf,
  type BarRow,
  expectBarFillsColumn,
  expectProportionalBars,
  largestOf,
} from './report-bars';
import { amountCell, reportRow } from './report-tables';
import { fontsSettled, shareCell, textBox, textStyle } from './shares';

const RESERVED = 24;

const LENGTH_TOLERANCE = 1.5;

const PANEL_SURFACE: Rgb = [255, 255, 255];

type Run = { readonly start: number; readonly end: number; readonly seesPanel: boolean };

type Pixels = { readonly width: number; readonly rows: readonly (readonly Run[])[] };

export type BrokenSection = {
  readonly table: Locator;
  readonly colour: string;
  readonly total: string;
  readonly broken: readonly BarRow[];
  readonly unbroken: readonly BarRow[];
  readonly scale: number;
};

export type PlainSection = {
  readonly table: Locator;
  readonly colour: string;
  readonly total: string;
  readonly rows: readonly BarRow[];
};

const gapSource = (png: string, bar: Rgb): string => `(async () => {
  const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,${png}')).blob());
  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
  context.drawImage(bitmap, 0, 0);
  const bar = ${JSON.stringify(bar)};
  const panel = ${JSON.stringify(PANEL_SURFACE)};
  const distance = (pixel, colour) => Math.max(...[0, 1, 2].map((i) => Math.abs(pixel[i] - colour[i])));
  const rows = [];
  for (let y = 1; y < bitmap.height - 1; y += 1) {
    const runs = [];
    let run;
    for (let x = 1; x < bitmap.width - 1; x += 1) {
      const pixel = context.getImageData(x, y, 1, 1).data;
      if (distance(pixel, bar) <= 32) {
        run = undefined;
        continue;
      }
      if (run === undefined) {
        run = { start: x, end: x, seesPanel: false };
        runs.push(run);
      }
      run.end = x;
      run.seesPanel = run.seesPanel || distance(pixel, panel) < distance(pixel, bar);
    }
    rows.push(runs);
  }
  return { width: bitmap.width, rows };
})()`;

const barOfLabel = (table: Locator, label: string): Promise<Box> => barBox(reportRow(table, label), label);

async function pixelsOf(table: Locator, label: string, colour: string): Promise<Pixels> {
  await barOfLabel(table, label);
  const bar = barOf(reportRow(table, label));
  await bar.evaluate((element: { scrollIntoView: (options: { block: string }) => void }) => {
    element.scrollIntoView({ block: 'center' });
  });
  const png = await bar.screenshot({ animations: 'disabled', scale: 'css' });
  return table.page().evaluate<Pixels>(gapSource(png.toString('base64'), parseRgb(colour)));
}

async function expectOneScaleBreak(table: Locator, label: string, colour: string): Promise<void> {
  const { width, rows } = await pixelsOf(table, label, colour);
  expect(rows.length, `the bar of ${label} is tall enough to read`).toBeGreaterThan(0);
  for (const runs of rows) {
    expect(runs, `the bar of ${label} has one gap across its whole height`).toHaveLength(1);
    const [gap] = runs;
    expect(gap?.seesPanel, `the panel shows through the gap of ${label}`).toBe(true);
    expect(gap?.start, `the gap of ${label} is within its last ${String(RESERVED)}px`).toBeGreaterThanOrEqual(
      width - RESERVED - 2,
    );
    expect(gap?.end, `a tail of the bar follows the gap of ${label}`).toBeLessThan(width - 2);
  }
}

export async function expectWholeBar(table: Locator, label: string, colour: string): Promise<void> {
  const { rows } = await pixelsOf(table, label, colour);
  expect(rows.flat(), `the bar of ${label} is whole and in its type's colour`).toEqual([]);
}

export async function expectBrokenSection(viewport: ViewportSize, section: BrokenSection): Promise<void> {
  const { table, colour, total, broken, unbroken, scale } = section;
  await fontsSettled(table);
  const [first] = broken;
  if (first === undefined) throw new Error('a broken section has a broken bar');
  const column = await barOfLabel(table, first[0]);
  const labels = [...broken, ...unbroken].map(([label]) => label);
  await expectBarFillsColumn(viewport, table, first[0], [...labels, total]);

  for (const [label] of broken) {
    const box = await barOfLabel(table, label);
    expect(Math.abs(box.x - column.x), `the bar of ${label} starts where the others do`).toBeLessThanOrEqual(1);
    expect(
      Math.abs(box.width - column.width),
      `the bar of ${label} is as long as the other broken bars`,
    ).toBeLessThanOrEqual(1);
    await expectOneScaleBreak(table, label, colour);
  }
  for (const [label, amount] of unbroken) {
    const box = await barOfLabel(table, label);
    expect(Math.abs(box.x - column.x), `the bar of ${label} starts where the others do`).toBeLessThanOrEqual(1);
    expect(
      Math.abs(box.width - ((column.width - RESERVED) * amount) / scale),
      `the bar of ${label} is in proportion to the scale, the longest ending ${String(RESERVED)}px short`,
    ).toBeLessThanOrEqual(LENGTH_TOLERANCE);
    await expectWholeBar(table, label, colour);
  }
}

export async function expectPlainSection(viewport: ViewportSize, section: PlainSection): Promise<void> {
  const { table, colour, total, rows } = section;
  await expectProportionalBars(table, rows);
  await expectBarFillsColumn(viewport, table, largestOf(rows), [...rows.map(([label]) => label), total]);
  for (const [label] of rows) await expectWholeBar(table, label, colour);
}

export const NOT_TO_SCALE = /not to scale/i;

const notesIn = (page: Page): Locator => page.getByRole('main').locator('table ~ p').filter({ visible: true });

export type NotedSection = { readonly table: Locator; readonly total: string; readonly beside: string };

export type NoteExpected = {
  readonly tables: readonly Locator[];
  readonly under: readonly NotedSection[];
};

export async function expectNotes(page: Page, says: RegExp, { tables, under }: NoteExpected): Promise<void> {
  const notes = notesIn(page);
  await expect(notes, 'one line under each table with a break').toHaveCount(under.length);
  const all = await notes.all();
  for (const { table, total, beside } of under) {
    const muted = (await textStyle(shareCell(table, beside))).color;
    const own = await boxOf(table, 'the table with a break');
    const totalBottom = bottom(await boxOf(reportRow(table, total), `the row of ${total}`));
    const ceilings: number[] = [];
    for (const other of tables) {
      const box = await boxOf(other, 'a report table');
      if (box.y > totalBottom && box.x < right(own) && right(box) > own.x) ceilings.push(box.y);
    }
    const ceiling = Math.min(Number.POSITIVE_INFINITY, ...ceilings);
    const found: Locator[] = [];
    for (const note of all) {
      const box = await boxOf(note, 'the line under the table');
      const centre = box.x + box.width / 2;
      if (centre > own.x && centre < right(own) && box.y >= totalBottom - 0.5 && bottom(box) <= ceiling + 0.5) {
        found.push(note);
      }
    }
    expect(found, `one line under the total of ${total}`).toHaveLength(1);
    for (const note of found) {
      await expect(note).toHaveText(says);
      await expect(note, 'the line is in the muted text colour').toHaveCSS('color', muted);
      expect(
        await note.evaluate(
          (element: { closest: (selector: string) => unknown }) => element.closest('[aria-hidden="true"]') !== null,
        ),
        'the line is hidden from assistive technology',
      ).toBe(true);
    }
  }
}

export async function expectBarsClearOfFigures(table: Locator, labels: readonly string[]): Promise<void> {
  await fontsSettled(table);
  for (const label of labels) {
    const bar = await barOfLabel(table, label);
    for (const cell of [amountCell(table, label), shareCell(table, label)]) {
      const figure = await textBox(cell);
      const clear =
        right(bar) <= figure.left + 0.5 ||
        bar.x >= figure.right - 0.5 ||
        bottom(bar) <= figure.top + 1 ||
        bar.y >= figure.bottom - 1;
      expect(clear, `the bar of ${label} covers no figure`).toBe(true);
    }
  }
}
