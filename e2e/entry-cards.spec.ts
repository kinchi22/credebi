import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type ViewportSize } from '@playwright/test';
import { type Box, bottom, boxOf } from './accounts';
import { DAY } from './entries';
import { chevron, expectExpanded, line, post, type Titled } from './entry-density';
import { SURFACES, type Surface } from './entry-surfaces';
import { BOOKS_OPEN, signIn } from './session';
import { PHONE, waitFrames, WIDE } from './viewport';

const SMALLEST_GAP = 2;

const LARGEST_GAP = 12;

const SETTLED_FRAMES = 40;

type Posted = {
  readonly lunch: Titled;
  readonly payroll: Titled;
  readonly longText: Titled;
  readonly taxi: Titled;
  readonly snack: Titled;
};

function postedWith(run: string): Posted {
  return {
    lunch: {
      day: DAY,
      title: 'Lunch',
      memo: `Noodles ${run}`,
      lines: [line('Debit', 'Food', '3580'), line('Credit', 'Cash', '3580')],
    },
    payroll: {
      day: DAY,
      title: 'Payroll',
      memo: `Pay ${run}`,
      lines: [
        line('Debit', 'Cash', '10000'),
        line('Debit', 'Food', '2500'),
        line('Credit', 'Salary', '12000'),
        line('Credit', 'Opening balance equity', '500'),
      ],
    },
    longText: {
      day: DAY,
      title: 'Quarterly reimbursement for conference',
      memo: `A long memo that also goes on for many words, saying where the money went and why it went there, so that it wraps ${run}`,
      lines: [line('Debit', 'Transportation', '2000'), line('Credit', 'Cash', '2000')],
    },
    taxi: {
      day: DAY,
      title: 'Taxi',
      memo: `Taxi home and a tip ${run}`,
      lines: [line('Debit', 'Transportation', '2000'), line('Credit', 'Cash', '1500'), line('Credit', 'Credit card payable', '500')],
    },
    snack: {
      day: DAY,
      title: 'Snack',
      memo: `Snack ${run}`,
      lines: [line('Debit', 'Food', '1200'), line('Credit', 'Cash', '1200')],
    },
  };
}

async function openWith(page: Page, surface: Surface, width: ViewportSize): Promise<Posted> {
  const posted = postedWith(randomUUID());
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await post(page, Object.values(posted));
  await page.setViewportSize(width);
  await surface.open(page);
  await expect(surface.shown(page)).toHaveCount(Object.keys(posted).length);
  await expect(surface.entry(page, posted.snack)).toBeVisible();
  return posted;
}

async function shownBoxes(page: Page, surface: Surface): Promise<readonly Box[]> {
  const boxes: Box[] = [];
  const entries = surface.shown(page);
  const count = await entries.count();
  for (let index = 0; index < count; index += 1) {
    const entry = entries.nth(index);
    boxes.push(await boxOf(entry, `Entry ${String(index + 1)}`));
  }
  return boxes;
}

function expectNarrowGaps(boxes: readonly Box[], what: string): void {
  expect(boxes.length, `${what} lists consecutive Entries`).toBeGreaterThan(1);
  for (let index = 1; index < boxes.length; index += 1) {
    const above = boxes[index - 1];
    const below = boxes[index];
    if (above === undefined || below === undefined) throw new Error('the Entries are listed');
    const gap = below.y - bottom(above);
    expect(gap, `${what}: Entries ${String(index)} and ${String(index + 1)} have a gap`).toBeGreaterThanOrEqual(SMALLEST_GAP);
    expect(gap, `${what}: Entries ${String(index)} and ${String(index + 1)} have a narrow gap`).toBeLessThanOrEqual(LARGEST_GAP);
    expect(Math.abs(below.x - above.x), `${what}: Entries ${String(index)} and ${String(index + 1)} start at the same x`).toBeLessThanOrEqual(1);
    expect(Math.abs(below.width - above.width), `${what}: Entries ${String(index)} and ${String(index + 1)} are as wide`).toBeLessThanOrEqual(1);
  }
}

for (const surface of SURFACES) {
  test.describe(`on ${surface.name}`, () => {
    for (const [name, width] of [
      ['390px', PHONE],
      ['1280px', WIDE],
    ] as const) {
      test(`parts consecutive Two-line, Multi-line and long-text Entries by a narrow gap at ${name}`, async ({ page }) => {
        test.slow();
        await openWith(page, surface, width);

        expectNarrowGaps(await shownBoxes(page, surface), surface.name);
      });
    }

    test('keeps the narrow gap around an expanded Entry at 390px', async ({ page }) => {
      test.slow();
      const posted = await openWith(page, surface, PHONE);
      const entry = surface.entry(page, posted.payroll);

      await chevron(entry, posted.payroll).click();
      await expectExpanded(entry, posted.payroll, true);
      await waitFrames(page, SETTLED_FRAMES);

      expectNarrowGaps(await shownBoxes(page, surface), surface.name);
    });
  });
}
