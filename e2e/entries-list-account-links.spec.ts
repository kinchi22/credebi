import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page, type ViewportSize } from '@playwright/test';
import { directionArrow, entryLineName, typeTile } from './account-type-cues';
import { type Box, boxOf } from './accounts';
import {
  ACCOUNTS,
  DAY,
  deleteButton,
  deleteDialog,
  editButton,
  editDialog,
  entrySearchForm,
  type Heading,
  listedHeading,
  type MultiLineEntry,
  postEntries,
  titleField,
} from './entries';
import {
  chevron,
  amountIn,
  entryDate,
  entryMemo,
  entryTitle,
  entryTotal,
  expectExpanded,
  expectNoChevron,
  line,
  sideName,
  type ShownLine,
  shownLines,
  type Titled,
} from './entry-density';
import { accountField, fromField, resultFor, search, toField } from './entry-search';
import { tabTo } from './language';
import { checkboxOf } from './select-entries';
import { sampleEntries } from './landing';
import { ENTRIES_URL, ENTRY_SEARCH_PATH, UUID_V7 } from './routes';
import { signIn, BOOKS_OPEN } from './session';
import { PHONE, waitFrames, WIDE } from './viewport';

const EARLY_DAY = '2026-01-10';

const SEARCH_CRITERIA = ['from', 'to', 'title', 'memo'] as const;

type Posted = {
  readonly several: Titled;
  readonly single: Titled;
  readonly early: Titled;
  readonly other: Titled;
};

function postedWith(run: string): Posted {
  return {
    several: {
      day: DAY,
      title: 'Payroll',
      memo: `Several ${run}`,
      lines: [
        line('Debit', 'Cash', '10000'),
        line('Debit', 'Food', '2500'),
        line('Credit', 'Salary', '12000'),
        line('Credit', 'Opening balance equity', '500'),
      ],
    },
    single: {
      day: DAY,
      title: 'Lunch',
      memo: `Single ${run}`,
      lines: [line('Debit', 'Food', '3580'), line('Credit', 'Cash', '3580')],
    },
    early: {
      day: EARLY_DAY,
      title: 'Snack',
      memo: `Early ${run}`,
      lines: [line('Debit', 'Food', '1200'), line('Credit', 'Cash', '1200')],
    },
    other: {
      day: DAY,
      title: 'Transfer',
      memo: `Other ${run}`,
      lines: [line('Debit', 'Bank deposits', '700'), line('Credit', 'Opening balance equity', '700')],
    },
  };
}

type Surface = {
  readonly name: string;
  readonly open: (page: Page) => Promise<void>;
  readonly entry: (page: Page, heading: Heading) => Locator;
  readonly url: RegExp;
};

const ENTRY_LOG: Surface = {
  name: 'the Entry log',
  open: async (page) => {
    await page.goto('/entries');
  },
  entry: listedHeading,
  url: ENTRIES_URL,
};

const ENTRY_SEARCH: Surface = {
  name: 'Entry search',
  open: async (page) => {
    await page.goto(ENTRY_SEARCH_PATH);
    await search(page, {});
  },
  entry: (page, heading) => resultFor(page, heading.memo),
  url: /\/entries\/search/,
};

const SURFACES: readonly Surface[] = [ENTRY_LOG, ENTRY_SEARCH];

async function openWith(page: Page, surface: Surface, width: ViewportSize): Promise<Posted> {
  const posted = postedWith(randomUUID());
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, Object.values(posted));
  await page.setViewportSize(width);
  await surface.open(page);
  await expect(surface.entry(page, posted.several)).toHaveCount(1);
  await expect(surface.entry(page, posted.several)).toBeVisible();
  return posted;
}

const linkOf = (entry: Locator, shown: ShownLine): Locator =>
  entry.getByRole('link', { name: entryLineName(shown.name, shown.side), exact: true });

const onSide = (posted: MultiLineEntry, side: 'Debit' | 'Credit'): readonly ShownLine[] =>
  shownLines(posted).filter((shown) => shown.side === side);

const lineNamed = (posted: MultiLineEntry, name: string, side: 'Debit' | 'Credit'): ShownLine => {
  const found = shownLines(posted).find((shown) => shown.name === name && shown.side === side);
  if (found === undefined) throw new Error(`${name} is on ${side}`);
  return found;
};

const contains = (outer: Box, inner: Box): boolean =>
  outer.x - 1 <= inner.x &&
  outer.y - 1 <= inner.y &&
  inner.x + inner.width <= outer.x + outer.width + 1 &&
  inner.y + inner.height <= outer.y + outer.height + 1;

const overlaps = (first: Box, second: Box): boolean =>
  first.x < second.x + second.width &&
  second.x < first.x + first.width &&
  first.y < second.y + second.height &&
  second.y < first.y + first.height;

async function expectLinked(entry: Locator, posted: MultiLineEntry): Promise<void> {
  await expect(entry).toHaveCount(1);
  for (const shown of shownLines(posted)) {
    const link = linkOf(entry, shown);
    await expect(link, `${shown.name} on ${shown.side} is one link`).toHaveCount(1);
    await expect(link).toBeVisible();
    await expect(link.getByText(shown.name, { exact: true })).toBeVisible();
    const tile = typeTile(link).first();
    const arrow = directionArrow(link).first();
    await expect(tile).toBeVisible();
    await expect(arrow).toBeVisible();
    const linkBox = await boxOf(link, `${shown.name}'s link`);
    expect(contains(linkBox, await boxOf(tile, `${shown.name}'s tile`)), `${shown.name}'s link covers its tile`).toBe(true);
    expect(contains(linkBox, await boxOf(arrow, `${shown.name}'s arrow`)), `${shown.name}'s link covers its arrow`).toBe(true);
  }
  await expect(entry.getByRole('link'), 'only the Account names are links').toHaveCount(shownLines(posted).length);
}

async function expectAccountSearchAlone(page: Page, account: string): Promise<void> {
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === ENTRY_SEARCH_PATH &&
      UUID_V7.test(url.searchParams.get('account') ?? '') &&
      SEARCH_CRITERIA.every((criterion) => !url.searchParams.has(criterion)),
  );
  await expect(accountField(page)).toHaveValue(account);
  await expect(fromField(page)).toHaveValue('');
  await expect(toField(page)).toHaveValue('');
  await expect(titleField(entrySearchForm(page))).toHaveValue('');
  await expect(entrySearchForm(page).getByLabel('Memo', { exact: true })).toHaveValue('');
}

async function expectListsOnly(page: Page, listed: readonly Heading[], unlisted: readonly Heading[]): Promise<void> {
  for (const heading of listed) await expect(resultFor(page, heading.memo)).toHaveCount(1);
  for (const heading of unlisted) await expect(resultFor(page, heading.memo)).toHaveCount(0);
}

type Coloured = {
  readonly ownerDocument: {
    readonly defaultView: { getComputedStyle: (element: Coloured) => { readonly color: string } } | null;
  };
};

const colourOf = (element: Locator): Promise<string> =>
  element.evaluate((each: Coloured) => each.ownerDocument.defaultView?.getComputedStyle(each).color ?? '');

const bottomLeftCorner = async (entry: Locator): Promise<{ readonly x: number; readonly y: number }> => ({
  x: 3,
  y: (await boxOf(entry, 'the Entry')).height - 3,
});

async function clickEmptySpace(entry: Locator): Promise<void> {
  await entry.click({ position: await bottomLeftCorner(entry) });
}

type Vertex = { readonly x: number; readonly y: number };

type Drawn = {
  readonly querySelector: (selectors: string) => Drawn | null;
  readonly getTotalLength: () => number;
  readonly getPointAtLength: (length: number) => Vertex;
  readonly getScreenCTM: () => {
    readonly a: number;
    readonly b: number;
    readonly c: number;
    readonly d: number;
    readonly e: number;
    readonly f: number;
  } | null;
};

const apexDirection = (chevronButton: Locator): Promise<Vertex> =>
  chevronButton.evaluate((root: Drawn) => {
    const path = root.querySelector('path');
    const matrix = path?.getScreenCTM();
    if (path === null || matrix === null || matrix === undefined) {
      throw new Error('the chevron draws a path');
    }
    const onScreen = (length: number): Vertex => {
      const { x, y } = path.getPointAtLength(length);
      return { x: matrix.a * x + matrix.c * y + matrix.e, y: matrix.b * x + matrix.d * y + matrix.f };
    };
    const first = onScreen(0);
    const apex = onScreen(path.getTotalLength() / 2);
    const last = onScreen(path.getTotalLength());
    return { x: apex.x - (first.x + last.x) / 2, y: apex.y - (first.y + last.y) / 2 };
  });

async function expectPointing(chevronButton: Locator, direction: 'down' | 'up'): Promise<void> {
  const { x, y } = await apexDirection(chevronButton);
  const sign = direction === 'down' ? 1 : -1;
  expect(y * sign, `the chevron points ${direction}`).toBeGreaterThan(Math.abs(x));
}

const surfaceHoverColour = (entry: Locator): Promise<string> =>
  entry.evaluate(
    (each: {
      readonly ownerDocument: {
        readonly createElement: (tag: string) => { style: { color: string }; remove: () => void };
        readonly body: { readonly append: (probe: unknown) => void };
        readonly defaultView: { readonly getComputedStyle: (probe: unknown) => { readonly color: string } } | null;
      };
    }) => {
      const probe = each.ownerDocument.createElement('span');
      probe.style.color = 'var(--color-surface-hover)';
      each.ownerDocument.body.append(probe);
      const colour = each.ownerDocument.defaultView?.getComputedStyle(probe).color ?? '';
      probe.remove();
      return colour;
    },
  );

for (const surface of SURFACES) {
  test.describe(`on ${surface.name}`, () => {
    test('links every Account name of an Entry of one line per Side and one of several in the detailed layout at 1280px, each link covering its tile, name and arrow', async ({ page }) => {
      const posted = await openWith(page, surface, WIDE);

      await expectLinked(surface.entry(page, posted.single), posted.single);
      await expectLinked(surface.entry(page, posted.several), posted.several);
    });

    test('links every Account name of an Entry of one line per Side and one of several in the collapsed compact layout at 390px', async ({ page }) => {
      const posted = await openWith(page, surface, PHONE);

      await expectLinked(surface.entry(page, posted.single), posted.single);
      await expectLinked(surface.entry(page, posted.several), posted.several);
    });

    test('links every Account name of an expanded Entry of several lines on both Sides in the compact layout at 390px', async ({ page }) => {
      const posted = await openWith(page, surface, PHONE);
      const entry = surface.entry(page, posted.several);

      await chevron(entry, posted.several).click();
      await expectExpanded(entry, posted.several, true);

      await expectLinked(entry, posted.several);
    });

    test('leads a link to Entry search by that Account alone, listing every Entry that names it on any day and none that does not', async ({ page }) => {
      const posted = await openWith(page, surface, WIDE);

      await linkOf(surface.entry(page, posted.several), lineNamed(posted.several, 'Food', 'Debit')).click();

      await expectAccountSearchAlone(page, 'Food');
      await expectListsOnly(page, [posted.several, posted.single, posted.early], [posted.other]);
    });

    test('leads a Credit side link to Entry search by that Account alone', async ({ page }) => {
      const posted = await openWith(page, surface, WIDE);

      await linkOf(surface.entry(page, posted.single), lineNamed(posted.single, 'Cash', 'Credit')).click();

      await expectAccountSearchAlone(page, 'Cash');
      await expectListsOnly(page, [posted.several, posted.single, posted.early], [posted.other]);
    });

    test('shows each Account link in the colour of the Entry text with no underline at rest and under the pointer, turns the cursor into a pointer, and shows a focus outline when Tab reaches it', async ({ page }) => {
      const posted = await openWith(page, surface, WIDE);
      const entry = surface.entry(page, posted.several);
      const textColour = await colourOf(entryTitle(entry, posted.several));
      expect(textColour, 'the Title has a colour to compare with').not.toBe('');

      for (const shown of shownLines(posted.several)) {
        const link = linkOf(entry, shown);
        const name = link.getByText(shown.name, { exact: true });
        await expect(link).toHaveCSS('text-decoration-line', 'none');
        await expect(name).toHaveCSS('color', textColour);

        await link.hover();

        await expect(link).toHaveCSS('text-decoration-line', 'none');
        await expect(name).toHaveCSS('color', textColour);
        await expect(link).toHaveCSS('cursor', 'pointer');
      }

      const first = linkOf(entry, lineNamed(posted.several, 'Cash', 'Debit'));
      await tabTo(page, first);
      await expect(first.and(page.locator(':focus-visible'))).toBeVisible();
      await expect(first).not.toHaveCSS('outline-style', 'none');
      await expect(first).not.toHaveCSS('outline-width', '0px');
    });

    test('opens Entry search by that Account alone when Enter is pressed on a focused link', async ({ page }) => {
      const posted = await openWith(page, surface, WIDE);
      const link = linkOf(surface.entry(page, posted.several), lineNamed(posted.several, 'Salary', 'Credit'));

      await tabTo(page, link);
      await page.keyboard.press('Enter');

      await expectAccountSearchAlone(page, 'Salary');
      await expectListsOnly(page, [posted.several], [posted.single, posted.early, posted.other]);
    });

    test('opens the Entry search with every result collapsed when a link of an expanded Entry is followed at 390px', async ({ page }) => {
      const posted = await openWith(page, surface, PHONE);
      const entry = surface.entry(page, posted.several);
      await chevron(entry, posted.several).click();
      await expectExpanded(entry, posted.several, true);

      await linkOf(entry, lineNamed(posted.several, 'Food', 'Debit')).click();
      await expectAccountSearchAlone(page, 'Food');

      await expectListsOnly(page, [posted.several], [posted.other]);
      await expectExpanded(resultFor(page, posted.several.memo), posted.several, false);
    });

    test('selects an Entry at 390px without expanding it when its date, Title, memo, total or empty space is clicked, and shows a pointer cursor over it', async ({ page }) => {
      const posted = await openWith(page, surface, PHONE);
      const entry = surface.entry(page, posted.several);
      await expect(chevron(entry, posted.several)).toBeVisible();

      for (const target of [
        entryDate(entry, posted.several),
        entryTitle(entry, posted.several),
        entryMemo(entry, posted.several),
        entryTotal(entry),
      ]) {
        await expect(target).toHaveCSS('cursor', 'pointer');
        await target.click();
        await expect(checkboxOf(page, posted.several)).toBeChecked();
        await target.click();
        await expect(checkboxOf(page, posted.several)).not.toBeChecked();
      }
      await clickEmptySpace(entry);
      await expect(checkboxOf(page, posted.several)).toBeChecked();

      await waitFrames(page, 20);
      await expectExpanded(entry, posted.several, false);
      await expect(entry).toHaveCSS('cursor', 'pointer');
      await expect(page).toHaveURL(surface.url);
    });

    test('selects an expanded Entry at 390px without collapsing it when its date, Title, memo, total, a Side name, an amount or empty space is clicked, and collapses it by its chevron alone', async ({ page }) => {
      const posted = await openWith(page, surface, PHONE);
      const entry = surface.entry(page, posted.several);
      await chevron(entry, posted.several).click();
      await expectExpanded(entry, posted.several, true);
      await expect(sideName(entry, 'Debit')).toBeVisible();

      for (const target of [
        entryDate(entry, posted.several),
        entryTitle(entry, posted.several),
        entryMemo(entry, posted.several),
        entryTotal(entry),
        sideName(entry, 'Debit'),
        sideName(entry, 'Credit'),
        amountIn(entry, lineNamed(posted.several, 'Cash', 'Debit')),
        amountIn(entry, lineNamed(posted.several, 'Salary', 'Credit')),
      ]) {
        await expect(target).toHaveCSS('cursor', 'pointer');
        await target.click();
        await expect(checkboxOf(page, posted.several)).toBeChecked();
        await target.click();
        await expect(checkboxOf(page, posted.several)).not.toBeChecked();
      }
      await clickEmptySpace(entry);
      await expect(checkboxOf(page, posted.several)).toBeChecked();

      await waitFrames(page, 20);
      await expectExpanded(entry, posted.several, true);
      await expect(entry).toHaveCSS('cursor', 'pointer');
      await chevron(entry, posted.several).click();
      await expectExpanded(entry, posted.several, false);
    });

    test('shows the surface-hover tint and a pointer cursor under the pointer on every Entry at 390px, one that expands and one that does not', async ({ page }) => {
      const posted = await openWith(page, surface, PHONE);

      for (const heading of [posted.several, posted.single]) {
        const entry = surface.entry(page, heading);
        await expect(entry).toHaveCount(1);
        await entry.hover({ position: await bottomLeftCorner(entry) });
        await expect(entry).toHaveCSS('background-color', await surfaceHoverColour(entry));
        await expect(entry).toHaveCSS('cursor', 'pointer');
      }
    });

    test('keeps an Entry that does not expand collapsed with no chevron, and selects it, when its body is clicked at 390px', async ({ page }) => {
      const posted = await openWith(page, surface, PHONE);
      const entry = surface.entry(page, posted.single);

      await expectNoChevron(entry);
      await entryMemo(entry, posted.single).click();
      await expect(checkboxOf(page, posted.single)).toBeChecked();
      await expect(entry.getByRole('button')).toHaveCount(0);
      await clickEmptySpace(entry);

      await expect(checkboxOf(page, posted.single)).not.toBeChecked();
      await expectNoChevron(entry);
      await expect(page).toHaveURL(surface.url);
    });

    test('makes the chevron of an expandable Entry 24px by 44px at 390px inside an Entry bottom padding of 24px, overlapping no link, and leaves an Entry that does not expand 16px', async ({ page }) => {
      const posted = await openWith(page, surface, PHONE);
      const entry = surface.entry(page, posted.several);
      const button = chevron(entry, posted.several);

      for (const expanded of [false, true]) {
        await expectExpanded(entry, posted.several, expanded);
        await expect(entry).toHaveCSS('padding-bottom', '24px');
        const box = await boxOf(button, 'the chevron');
        const entryBox = await boxOf(entry, 'the Entry');
        expect(box.height, 'the chevron is 24px tall').toBeCloseTo(24, 0);
        expect(box.width, 'the chevron is 44px wide').toBeCloseTo(44, 0);
        expect(box.y + box.height, 'the chevron ends at the Entry bottom').toBeCloseTo(entryBox.y + entryBox.height, 0);
        for (const link of await entry.getByRole('link').all()) {
          expect(overlaps(box, await boxOf(link, 'a link')), 'the chevron overlaps no link').toBe(false);
        }
        if (!expanded) await button.click();
      }
      await expect(surface.entry(page, posted.single)).toHaveCSS('padding-bottom', '16px');
    });

    test('points the chevron down while its Entry is collapsed and up while it is expanded, keeps aria-expanded, and starts the Entry collapsed on a reload and a revisit', async ({ page }) => {
      const posted = await openWith(page, surface, PHONE);
      const entry = surface.entry(page, posted.several);
      const button = chevron(entry, posted.several);

      await expectExpanded(entry, posted.several, false);
      await expectPointing(button, 'down');
      await button.click();
      await expectExpanded(entry, posted.several, true);
      await expectPointing(button, 'up');

      await page.reload();
      await expectExpanded(surface.entry(page, posted.several), posted.several, false);
      await button.click();
      await expectExpanded(surface.entry(page, posted.several), posted.several, true);

      await page.goto('/settings');
      await surface.open(page);
      await expectExpanded(surface.entry(page, posted.several), posted.several, false);
    });

    test('opens the Edit and Delete dialogs at 390px without expanding or collapsing the Entry and without navigating', async ({ page }) => {
      const posted = await openWith(page, surface, PHONE);
      const entry = surface.entry(page, posted.several);
      const url = page.url();

      for (const expanded of [false, true]) {
        if (expanded) await chevron(entry, posted.several).click();
        await expectExpanded(entry, posted.several, expanded);

        await editButton(entry).click();
        await expect(editDialog(page)).toBeVisible();
        await editDialog(page).getByRole('button', { name: 'Close', exact: true }).click();
        await expect(editDialog(page)).toBeHidden();

        await deleteButton(entry).click();
        await expect(deleteDialog(page)).toBeVisible();
        await deleteDialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
        await expect(deleteDialog(page)).toBeHidden();

        await waitFrames(page, 20);
        await expectExpanded(entry, posted.several, expanded);
        expect(page.url()).toBe(url);
      }
    });

    test('reaches Edit, Delete, the Debit links, the Credit links and then the chevron with Tab in that order, collapsed and expanded at 390px', async ({ page }) => {
      const posted = await openWith(page, surface, PHONE);
      const entry = surface.entry(page, posted.several);

      for (const expanded of [false, true]) {
        if (expanded) await chevron(entry, posted.several).click();
        await expectExpanded(entry, posted.several, expanded);
        await editButton(entry).focus();
        await expect(editButton(entry)).toBeFocused();

        const order = [
          deleteButton(entry),
          ...onSide(posted.several, 'Debit').map((shown) => linkOf(entry, shown)),
          ...onSide(posted.several, 'Credit').map((shown) => linkOf(entry, shown)),
          chevron(entry, posted.several),
        ];
        for (const next of order) {
          await page.keyboard.press('Tab');
          await expect(next).toBeFocused();
        }
      }
    });
  });
}

test('lists the Entries of the linked Account with no range, Title or memo when a link is followed from an Entry search that had them', async ({ page }) => {
  const posted = postedWith(randomUUID());
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, Object.values(posted));
  await page.goto(ENTRY_SEARCH_PATH);

  await search(page, { from: '2026-09-01', to: '2026-09-30', title: 'Payroll', memo: posted.several.memo });
  await expect(resultFor(page, posted.several.memo)).toHaveCount(1);
  await expect(resultFor(page, posted.early.memo)).toHaveCount(0);
  await linkOf(resultFor(page, posted.several.memo), lineNamed(posted.several, 'Cash', 'Debit')).click();

  await expectAccountSearchAlone(page, 'Cash');
  await expectListsOnly(page, [posted.several, posted.single, posted.early], [posted.other]);
});

test('lists the Entries of the linked Account with no range, Title or memo when a link is followed from an Entry search of another Account', async ({ page }) => {
  const posted = postedWith(randomUUID());
  await signIn(page, { accountsStartOn: BOOKS_OPEN });
  await postEntries(page, Object.values(posted));
  await page.goto(ENTRY_SEARCH_PATH);

  await search(page, { account: 'Salary' });
  await expect(resultFor(page, posted.several.memo)).toHaveCount(1);
  await expect(resultFor(page, posted.single.memo)).toHaveCount(0);
  await linkOf(resultFor(page, posted.several.memo), lineNamed(posted.several, 'Food', 'Debit')).click();

  await expectAccountSearchAlone(page, 'Food');
  await expectListsOnly(page, [posted.several, posted.single, posted.early], [posted.other]);
});

test('starts every result of a new Entry search collapsed after a link opened it', async ({ page }) => {
  const posted = await openWith(page, ENTRY_SEARCH, PHONE);
  await linkOf(ENTRY_SEARCH.entry(page, posted.several), lineNamed(posted.several, 'Cash', 'Debit')).click();
  await expectAccountSearchAlone(page, 'Cash');

  await expectExpanded(resultFor(page, posted.several.memo), posted.several, false);
  await chevron(resultFor(page, posted.several.memo), posted.several).click();
  await expectExpanded(resultFor(page, posted.several.memo), posted.several, true);

  await search(page, { account: 'Cash' });
  await expectExpanded(resultFor(page, posted.several.memo), posted.several, false);
});

test('shows the names of the signed-out landing previews as plain text, never links', async ({ page }) => {
  await page.goto('/');
  await expect(sampleEntries(page).first()).toBeAttached();

  const samples = await sampleEntries(page).all();
  expect(samples.length, 'the landing shows sample Entries').toBeGreaterThan(0);
  for (const sample of samples) {
    const firstLine = sample.getByTestId('entry-line').first();
    await expect(firstLine).toBeVisible();
    await expect(firstLine).toContainText(new RegExp(ACCOUNTS.join('|')));
    await expect(sample.getByRole('link')).toHaveCount(0);
  }
});

test.describe('by touch on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  test('opens the Entry search of an Account when its link is tapped at 390px', { tag: '@webkit' }, async ({ page }) => {
    const posted = await openWith(page, ENTRY_LOG, PHONE);
    const entry = ENTRY_LOG.entry(page, posted.several);

    await linkOf(entry, lineNamed(posted.several, 'Food', 'Debit')).tap();

    await expectAccountSearchAlone(page, 'Food');
    await expectListsOnly(page, [posted.several, posted.single, posted.early], [posted.other]);
  });

  test('expands an Entry when its chevron is tapped and selects it without expanding it when its Title, memo or empty space is tapped at 390px', { tag: '@webkit' }, async ({ page }) => {
    const posted = await openWith(page, ENTRY_LOG, PHONE);
    const entry = ENTRY_LOG.entry(page, posted.several);

    await entryTitle(entry, posted.several).tap();
    await expect(checkboxOf(page, posted.several)).toBeChecked();
    await entryMemo(entry, posted.several).tap();
    await expect(checkboxOf(page, posted.several)).not.toBeChecked();
    await entry.tap({ position: await bottomLeftCorner(entry) });
    await expect(checkboxOf(page, posted.several)).toBeChecked();
    await waitFrames(page, 20);
    await expectExpanded(entry, posted.several, false);

    await chevron(entry, posted.several).tap();
    await expectExpanded(entry, posted.several, true);
    await amountIn(entry, lineNamed(posted.several, 'Cash', 'Debit')).tap();
    await waitFrames(page, 20);
    await expectExpanded(entry, posted.several, true);
  });
});
