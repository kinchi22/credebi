import { randomUUID } from 'node:crypto';
import { connectBooks, correctedEntry, postEntry, searchEntries } from './mcp';
import { expect, test } from './oauth';

const DAY = '2026-09-15';

test('keeps a corrected Entry in its place among the same day\'s Entries in search_entries, below one entered later, however often it is corrected', async ({ page, request, client }) => {
  const { token, lines } = await connectBooks(page, request, client);
  const run = randomUUID();
  const first = await postEntry(request, token, { entryDate: DAY, title: 'Lunch', memo: `First ${run}`, lines });
  const second = await postEntry(request, token, { entryDate: DAY, title: 'Dinner', memo: `Second ${run}`, lines });
  const correction = (title: string) => ({ entryDate: DAY, title, memo: first.memo, lines });
  expect((await searchEntries(request, token, { memo: run })).entries).toEqual([second, first]);

  const corrected = await correctedEntry(request, token, first.id, correction('Brunch'));
  expect((await searchEntries(request, token, { memo: run })).entries).toEqual([second, corrected]);

  const correctedAgain = await correctedEntry(request, token, corrected.id, correction('Snack'));
  expect((await searchEntries(request, token, { memo: run })).entries).toEqual([second, correctedAgain]);
});
