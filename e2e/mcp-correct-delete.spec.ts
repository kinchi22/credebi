import { randomUUID } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
import { entries, escaped, listedEntry } from './entries';
import {
  callToolResponse,
  connectBooks,
  correctEntry,
  correctedEntry,
  deleteEntry,
  expectInsufficientScope,
  expectNothingPosted,
  expectToolError,
  postEntry,
  searchEntries,
  toolValue,
  twoLines,
  uuidV7Like,
  type ConnectedBooks,
  type McpEntry,
  type McpEntryInput,
  type ToolResult,
} from './mcp';
import { connect, expect, test } from './oauth';
import { UUID_V7 } from './routes';

const DAY = '2026-09-15';

const MONTH = { from: '2026-09-01', to: '2026-09-30' };

type Replacement = Omit<McpEntryInput, 'requestKey'>;

const replacementOf = ({ entryDate, title, memo, lines }: McpEntry): Replacement => ({
  entryDate,
  title,
  memo,
  lines: lines.map(({ account, side, amount }) => ({ account, side, amount })),
});

async function expectReports(books: ConnectedBooks, request: APIRequestContext, spent: number): Promise<void> {
  const net = spent === 0 ? 0 : -spent;
  expect(await toolValue(request, books.token, 'get_income_statement', MONTH)).toMatchObject({
    expense: { total: spent },
    netIncome: net,
  });
  expect(
    await toolValue(request, books.token, 'get_assets_and_liabilities', { date: '2026-09-30' }),
  ).toMatchObject({ netWorth: net });
}

test.describe('correct_entry', () => {
  test('answers the replacement as a search reads it, with a new id, and leaves only the replacement in the search and both reports', async ({ page, request, client }) => {
    const books = await connectBooks(page, request, client);
    const { token, food, cash, lines } = books;
    const memo = `Taxi ${randomUUID()}`;
    const posted = await postEntry(request, token, { entryDate: DAY, title: 'Taxi', memo, lines });
    await expectReports(books, request, 12500);

    const replacement = await correctedEntry(request, token, posted.id, {
      entryDate: '2026-09-16',
      title: 'Bus',
      memo,
      lines: twoLines(food, cash, 3000),
    });

    expect(replacement.id).toMatch(UUID_V7);
    expect(replacement.id).not.toBe(posted.id);
    expect(replacement).toMatchObject({
      entryDate: '2026-09-16',
      title: 'Bus',
      memo,
      total: 3000,
      lines: [
        { account: food, accountName: 'Food', side: 'debit', amount: 3000 },
        { account: cash, accountName: 'Cash', side: 'credit', amount: 3000 },
      ],
    });
    expect((await searchEntries(request, token, { memo })).entries).toEqual([replacement]);
    await expectReports(books, request, 3000);
  });

  test('answers the Entry unchanged, with its own id, and posts nothing, when the replacement changes nothing', async ({ page, request, client }) => {
    const books = await connectBooks(page, request, client);
    const { token, lines } = books;
    const memo = `Same ${randomUUID()}`;
    const posted = await postEntry(request, token, { entryDate: DAY, title: 'Same', memo, lines });

    const answered = await correctedEntry(request, token, posted.id, replacementOf(posted));

    expect(answered).toEqual(posted);
    expect((await searchEntries(request, token, { memo })).entries).toEqual([posted]);
    await expectReports(books, request, 12500);
  });

  test('keeps the replacement\'s place in the Entry log, with the Entered at of the Entry it replaces', async ({ page, request, client }) => {
    const { token, lines } = await connectBooks(page, request, client);
    const run = randomUUID();
    const memos = [`First ${run}`, `Second ${run}`, `Third ${run}`] as const;
    const first = await postEntry(request, token, { entryDate: DAY, memo: memos[0], lines });
    await postEntry(request, token, { entryDate: DAY, memo: memos[1], lines });
    await postEntry(request, token, { entryDate: DAY, memo: memos[2], lines });
    await page.goto('/entries');
    const order = [...memos].reverse().map((memo) => new RegExp(escaped(memo)));
    await expect(entries(page).getByTestId('entry')).toHaveText(order);

    await correctedEntry(request, token, first.id, { ...replacementOf(first), title: 'Renamed' });

    await page.reload();
    await expect(entries(page).getByTestId('entry')).toHaveText(order);
    await expect(listedEntry(page, memos[0])).toContainText('Renamed');
  });

  test.describe('refuses an invalid replacement, posting nothing and keeping the Entry', () => {
    const refuses = (
      what: string,
      code: string,
      replace: (books: ConnectedBooks, posted: McpEntry) => Replacement,
    ): void => {
      test(`${what} with ${code}`, async ({ page, request, client }) => {
        const books = await connectBooks(page, request, client);
        const memo = `Kept ${randomUUID()}`;
        const posted = await postEntry(request, books.token, { entryDate: DAY, memo, lines: books.lines });

        expectToolError(await correctEntry(request, books.token, posted.id, replace(books, posted)), code);

        expect((await searchEntries(request, books.token, { memo })).entries).toEqual([posted]);
        await expectReports(books, request, 12500);
      });
    };

    refuses('debits and credits that differ', 'UNBALANCED', ({ food, cash }, posted) => ({
      ...replacementOf(posted),
      lines: [
        { account: food, side: 'debit', amount: 12500 },
        { account: cash, side: 'credit', amount: 12000 },
      ],
    }));

    refuses('one line', 'INVALID_INPUT', ({ food }, posted) => ({
      ...replacementOf(posted),
      lines: [{ account: food, side: 'debit', amount: 12500 }],
    }));

    refuses('a day outside an Account\'s Active period, though nothing else changes', 'INVALID_INPUT', (_books, posted) => ({
      ...replacementOf(posted),
      entryDate: '1999-12-31',
    }));

    refuses('a day outside an Account\'s Active period, with a new Title', 'INVALID_INPUT', (_books, posted) => ({
      ...replacementOf(posted),
      entryDate: '1999-12-31',
      title: 'Renamed',
    }));
  });
});

test.describe('delete_entry', () => {
  test('answers an empty object, and leaves the Entry out of the search and both reports', async ({ page, request, client }) => {
    const books = await connectBooks(page, request, client);
    const { token, lines } = books;
    const memo = `Duplicate ${randomUUID()}`;
    const posted = await postEntry(request, token, { entryDate: DAY, memo, lines });
    expect((await searchEntries(request, token, { memo })).entries).toEqual([posted]);
    await expectReports(books, request, 12500);

    const result = await deleteEntry(request, token, posted.id);

    expect(result.isError, result.text).toBe(false);
    expect(result.structured).toEqual({});
    await expectNothingPosted(request, token, memo);
    await expectReports(books, request, 0);
  });
});

for (const tool of ['correct_entry', 'delete_entry'] as const) {
  test.describe(`${tool} refuses, posting nothing`, () => {
    const call = (
      request: APIRequestContext,
      books: ConnectedBooks,
      token: string,
      id: string,
      memo: string,
    ): Promise<ToolResult> =>
      tool === 'delete_entry'
        ? deleteEntry(request, token, id)
        : correctEntry(request, token, id, {
            entryDate: DAY,
            title: 'Changed',
            memo,
            lines: twoLines(books.food, books.cash, 9900),
          });

    test('an unknown id with NOT_FOUND', async ({ page, request, client }) => {
      const books = await connectBooks(page, request, client);
      const memo = `Present ${randomUUID()}`;
      const posted = await postEntry(request, books.token, { entryDate: DAY, memo, lines: books.lines });

      expectToolError(await call(request, books, books.token, uuidV7Like(), memo), 'NOT_FOUND');

      expect((await searchEntries(request, books.token, { memo })).entries).toEqual([posted]);
      await expectReports(books, request, 12500);
    });

    test('another User\'s Entry with NOT_FOUND, as if it did not exist', async ({ page, browser, request, client }) => {
      const owner = await connectBooks(page, request, client);
      const otherContext = await browser.newContext();
      try {
        const other = await connectBooks(await otherContext.newPage(), request, client);
        const memo = `Theirs ${randomUUID()}`;
        const theirs = await postEntry(request, other.token, { entryDate: DAY, memo, lines: other.lines });

        expectToolError(await call(request, owner, owner.token, theirs.id, memo), 'NOT_FOUND');

        expect((await searchEntries(request, other.token, { memo })).entries).toEqual([theirs]);
        expect((await searchEntries(request, owner.token, { memo })).entries).toEqual([]);
        await expectReports(other, request, 12500);
        await expectReports(owner, request, 0);
      } finally {
        await otherContext.close();
      }
    });

    test('an Entry already corrected with CONFLICT', async ({ page, request, client }) => {
      const books = await connectBooks(page, request, client);
      const memo = `Corrected ${randomUUID()}`;
      const posted = await postEntry(request, books.token, { entryDate: DAY, memo, lines: books.lines });
      const replacement = await correctedEntry(request, books.token, posted.id, {
        ...replacementOf(posted),
        title: 'Once',
      });

      expectToolError(await call(request, books, books.token, posted.id, memo), 'CONFLICT');

      expect((await searchEntries(request, books.token, { memo })).entries).toEqual([replacement]);
      await expectReports(books, request, 12500);
    });

    test('an Entry already deleted with CONFLICT', async ({ page, request, client }) => {
      const books = await connectBooks(page, request, client);
      const memo = `Deleted ${randomUUID()}`;
      const posted = await postEntry(request, books.token, { entryDate: DAY, memo, lines: books.lines });
      expect((await searchEntries(request, books.token, { memo })).entries).toEqual([posted]);
      expect((await deleteEntry(request, books.token, posted.id)).isError).toBe(false);

      expectToolError(await call(request, books, books.token, posted.id, memo), 'CONFLICT');

      await expectNothingPosted(request, books.token, memo);
      await expectReports(books, request, 0);
    });

    test('a repeat of a successful call with CONFLICT', async ({ page, request, client }) => {
      const books = await connectBooks(page, request, client);
      const memo = `Repeated ${randomUUID()}`;
      const posted = await postEntry(request, books.token, { entryDate: DAY, memo, lines: books.lines });
      const first = await call(request, books, books.token, posted.id, memo);
      expect(first.isError, first.text).toBe(false);
      const after = (await searchEntries(request, books.token, { memo })).entries;
      const spent = tool === 'delete_entry' ? 0 : 9900;
      expect(after, 'the first call changed the books').toHaveLength(tool === 'delete_entry' ? 0 : 1);
      await expectReports(books, request, spent);

      expectToolError(await call(request, books, books.token, posted.id, memo), 'CONFLICT');

      expect((await searchEntries(request, books.token, { memo })).entries).toEqual(after);
      await expectReports(books, request, spent);
    });
  });
}

test('answers 403 insufficient_scope to both tools for a Connection of read alone', async ({ page, request, client }) => {
  const { token, lines } = await connectBooks(page, request, client);
  const memo = `Guarded ${randomUUID()}`;
  const posted = await postEntry(request, token, { entryDate: DAY, memo, lines });
  const reader = await connect(page, request, client, { scopes: ['read'] });

  await expectInsufficientScope(
    await callToolResponse(request, reader.tokens.accessToken, 'correct_entry', {
      id: posted.id,
      ...replacementOf(posted),
    }),
  );
  await expectInsufficientScope(
    await callToolResponse(request, reader.tokens.accessToken, 'delete_entry', { id: posted.id }),
  );

  expect((await searchEntries(request, token, { memo })).entries).toEqual([posted]);
});
