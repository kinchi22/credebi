import { randomUUID } from 'node:crypto';
import { bulkMemo, insertBulkEntries } from './bulk-entries';
import {
  connectBooks,
  correctedEntry,
  deleteEntry,
  postEntry,
  searchEntries,
  SEARCH_LIMIT,
  toolError,
  twoLines,
  type McpEntry,
} from './mcp';
import { expect, test } from './oauth';
import { idNamed } from './seeding';

const dayOf = (month: string, day: number): string => `2026-${month}-${String(day).padStart(2, '0')}`;

const recentFirst = (entries: readonly McpEntry[]): readonly McpEntry[] => [...entries].reverse();

test.describe('limits a search to the Search limit a client asks for', () => {
  test('answering the five most recent matching Entries in order, and saying it truncated when more match', async ({ page, request, client }) => {
    const { token, lines } = await connectBooks(page, request, client);
    const run = randomUUID();
    const posted: McpEntry[] = [];
    for (let day = 1; day <= 7; day += 1) {
      posted.push(await postEntry(request, token, { entryDate: dayOf('03', day), memo: `Snack ${run}`, lines }));
    }

    const limited = await searchEntries(request, token, { memo: run, limit: 5 });

    expect(limited).toEqual({ entries: recentFirst(posted).slice(0, 5), truncated: true });
  });

  test('answering the most recent one at a limit of 1', async ({ page, request, client }) => {
    const { token, lines } = await connectBooks(page, request, client);
    const run = randomUUID();
    await postEntry(request, token, { entryDate: dayOf('03', 1), memo: `Snack ${run}`, lines });
    const latest = await postEntry(request, token, { entryDate: dayOf('03', 2), memo: `Snack ${run}`, lines });

    const limited = await searchEntries(request, token, { memo: run, limit: 1 });

    expect(limited).toEqual({ entries: [latest], truncated: true });
  });

  test('answering up to 100 at a limit of 100', async ({ page, request, client }) => {
    const { token } = await connectBooks(page, request, client);
    await insertBulkEntries(page, SEARCH_LIMIT + 1);

    const limited = await searchEntries(request, token, { memo: 'Bulk', limit: SEARCH_LIMIT });

    expect(limited.truncated).toBe(true);
    expect(limited.entries).toHaveLength(SEARCH_LIMIT);
    expect(limited.entries[0]?.memo).toBe(bulkMemo(SEARCH_LIMIT));
    expect(limited.entries.at(-1)?.memo).toBe(bulkMemo(1));
  });

  test('answering every match and not saying it truncated when fewer match than the limit, or exactly as many', async ({ page, request, client }) => {
    const { token, lines } = await connectBooks(page, request, client);
    const run = randomUUID();
    const posted: McpEntry[] = [];
    for (let day = 1; day <= 3; day += 1) {
      posted.push(await postEntry(request, token, { entryDate: dayOf('03', day), memo: `Snack ${run}`, lines }));
    }

    expect(await searchEntries(request, token, { memo: run, limit: 5 })).toEqual({
      entries: recentFirst(posted),
      truncated: false,
    });
    expect(await searchEntries(request, token, { memo: run, limit: 3 })).toEqual({
      entries: recentFirst(posted),
      truncated: false,
    });
  });

  test('applying a range of days, an Account, a Title and a memo before the limit', async ({ page, request, client }) => {
    const { token, ids, food, cash } = await connectBooks(page, request, client);
    const run = randomUUID();
    const card = idNamed(ids, 'Credit card payable', 'account');
    const wanted: McpEntry[] = [];
    const newer: McpEntry[] = [];
    for (let day = 1; day <= 3; day += 1) {
      wanted.push(
        await postEntry(request, token, {
          entryDate: dayOf('03', day),
          title: 'Lunch',
          memo: `Pick ${run}`,
          lines: twoLines(food, cash, 9000),
        }),
      );
    }
    for (let day = 1; day <= 3; day += 1) {
      newer.push(
        await postEntry(request, token, {
          entryDate: dayOf('04', day),
          title: 'Dinner',
          memo: `Other ${run}`,
          lines: twoLines(food, card, 15000),
        }),
      );
    }
    const expected = { entries: recentFirst(wanted).slice(0, 2), truncated: true };

    expect(await searchEntries(request, token, { memo: `Pick ${run}`, limit: 2 })).toEqual(expected);
    expect(await searchEntries(request, token, { title: 'lunch', limit: 2 })).toEqual(expected);
    expect(await searchEntries(request, token, { account: cash, limit: 2 })).toEqual(expected);
    expect(await searchEntries(request, token, { to: dayOf('03', 31), limit: 2 })).toEqual(expected);
    expect(await searchEntries(request, token, { from: dayOf('04', 1), limit: 2 })).toEqual({
      entries: recentFirst(newer).slice(0, 2),
      truncated: true,
    });
  });

  test('answering a Multi-line Entry with every line and its total', async ({ page, request, client }) => {
    const { token, food, cash, ids, lines } = await connectBooks(page, request, client);
    const run = randomUUID();
    const card = idNamed(ids, 'Credit card payable', 'account');
    await postEntry(request, token, { entryDate: dayOf('03', 1), memo: `Snack ${run}`, lines });
    await postEntry(request, token, { entryDate: dayOf('03', 2), memo: `Snack ${run}`, lines });
    const split = await postEntry(request, token, {
      entryDate: dayOf('03', 3),
      memo: `Snack ${run}`,
      lines: [
        { account: food, side: 'debit', amount: 7000 },
        { account: cash, side: 'credit', amount: 5000 },
        { account: card, side: 'credit', amount: 2000 },
      ],
    });

    const limited = await searchEntries(request, token, { memo: run, limit: 1 });

    expect(limited.entries).toEqual([split]);
    expect(limited.entries[0]?.lines).toHaveLength(3);
    expect(limited.entries[0]?.total).toBe(7000);
  });

  test('never answering a Reversal or the Entry it reverses, nor counting them toward the limit', async ({ page, request, client }) => {
    const { token, lines } = await connectBooks(page, request, client);
    const run = randomUUID();
    const memo = `Snack ${run}`;
    const first = await postEntry(request, token, { entryDate: dayOf('03', 1), memo, lines });
    const second = await postEntry(request, token, { entryDate: dayOf('03', 2), memo, lines });
    const third = await postEntry(request, token, { entryDate: dayOf('03', 3), memo, lines });
    const fourth = await postEntry(request, token, { entryDate: dayOf('03', 4), memo, lines });
    const replacement = await correctedEntry(request, token, second.id, {
      entryDate: second.entryDate,
      memo,
      lines,
    });
    expect((await deleteEntry(request, token, fourth.id)).isError).toBe(false);
    const live = [third, replacement, first];

    expect(await searchEntries(request, token, { memo: run, limit: 3 })).toEqual({
      entries: live,
      truncated: false,
    });
    expect(await searchEntries(request, token, { memo: run, limit: 2 })).toEqual({
      entries: live.slice(0, 2),
      truncated: true,
    });
  });

  test('refusing a limit of 0, -1, 2.5, 101 or "5" with INVALID_INPUT', async ({ page, request, client }) => {
    const { token, lines } = await connectBooks(page, request, client);
    const run = randomUUID();
    const posted = await postEntry(request, token, { entryDate: dayOf('03', 1), memo: `Snack ${run}`, lines });

    expect((await searchEntries(request, token, { memo: run, limit: 1 })).entries).toEqual([posted]);
    for (const limit of [0, -1, 2.5, SEARCH_LIMIT + 1, '5']) {
      const refused = await toolError(request, token, 'search_entries', { memo: run, limit }, 'INVALID_INPUT');
      expect(refused.structured, `a limit of ${JSON.stringify(limit)} answers no structured content`).toBeUndefined();
      expect(refused.text, `a limit of ${JSON.stringify(limit)} answers no Entry`).not.toContain(posted.id);
    }
  });

  test('never answering another User\'s Entries to a limited search', async ({ page, browser, request, client }) => {
    const owner = await connectBooks(page, request, client);
    const otherContext = await browser.newContext();
    try {
      const other = await connectBooks(await otherContext.newPage(), request, client);
      const run = randomUUID();
      const mine = await postEntry(request, owner.token, {
        entryDate: dayOf('03', 1),
        memo: `Private ${run}`,
        lines: owner.lines,
      });
      const theirs = await postEntry(request, other.token, {
        entryDate: dayOf('03', 2),
        memo: `Private ${run}`,
        lines: other.lines,
      });

      expect(await searchEntries(request, owner.token, { memo: run, limit: 1 })).toEqual({
        entries: [mine],
        truncated: false,
      });
      expect(await searchEntries(request, other.token, { memo: run, limit: 1 })).toEqual({
        entries: [theirs],
        truncated: false,
      });
    } finally {
      await otherContext.close();
    }
  });
});
