import {
  accountTrendSchema,
  searchCriteriaSchema,
  assetsAndLiabilitiesQuerySchema,
  assetsAndLiabilitiesSchema,
  monthRangeQuerySchema,
  assetsAndLiabilitiesTrendSchema,
  incomeStatementTrendQuerySchema,
  incomeStatementTrendSchema,
  deleteEntriesInputSchema,
  deleteEntryInputSchema,
  editEntriesInputSchema,
  editedEntriesSchema,
  editEntryInputSchema,
  entryLogInputSchema,
  type EntryId,
  type EntryLogInput,
  entryLogSchema,
  type SearchCursorInput,
  type SearchWindowInput,
  searchPageInputSchema,
  searchPageSchema,
  incomeStatementQuerySchema,
  incomeStatementSchema,
  offeredTitleSchema,
  addEntryInputSchema,
  addedEntrySchema,
  postedEntrySchema,
  refusedEntriesSchema,
  toAssetsAndLiabilities,
  toAssetsAndLiabilitiesTrend,
  toIncomeStatementTrend,
  toIncomeStatement,
  toLoggedEntry,
  toPostedEntry,
} from '@repo/contracts';
import { isEntriesRefusal, type EntriesRefusal } from '@repo/core/entries';
import { z } from 'zod';
import { toTrpcError } from '../domain-error';
import { router, sessionProcedure } from '../trpc';

function toCursor(cursor: { readonly enteredAt: string; readonly id: EntryId }) {
  return { enteredAt: new Date(cursor.enteredAt), id: cursor.id };
}

function toLogInput(input: EntryLogInput) {
  if (input === undefined) {
    return undefined;
  }
  if ('through' in input) {
    return { through: toCursor(input.through) };
  }
  const { after, shown } = input;
  return after === undefined ? undefined : { after: toCursor(after), shown };
}

function toSearchCursor({ entryDate, enteredAt, id }: SearchCursorInput) {
  return { entryDate, enteredAt: new Date(enteredAt), id };
}

function toSearchWindow(window: SearchWindowInput | undefined) {
  if (window === undefined) {
    return undefined;
  }
  if ('through' in window) {
    return { through: toSearchCursor(window.through) };
  }
  const { after, shown } = window;
  return { ...(after === undefined ? {} : { after: toSearchCursor(after) }), shown };
}

function refusedOf({ refused }: EntriesRefusal) {
  return refused.map(({ id, error, inactive, meetsOnBothSides }) => ({
    id,
    code: error.code,
    inactive,
    meetsOnBothSides,
  }));
}

export const entriesRouter = router({
  search: sessionProcedure
    .input(searchPageInputSchema.default({}))
    .output(searchPageSchema)
    .query(async ({ ctx, input: { window, ...criteria } }) => {
      const result = await ctx.container.getEntrySearch(ctx.auth, criteria, toSearchWindow(window));
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return {
        entries: result.value.entries.map((entry) => toLoggedEntry(entry)),
        end: result.value.end,
        ...(result.value.matchCount === undefined ? {} : { matchCount: result.value.matchCount }),
      };
    }),

  accountTrend: sessionProcedure
    .input(searchCriteriaSchema)
    .output(accountTrendSchema)
    .query(async ({ ctx, input }) => {
      const result = await ctx.container.getAccountTrend(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      const trend = result.value;
      return trend === undefined
        ? null
        : { accountType: trend.accountType, days: [...trend.days], change: trend.change };
    }),

  log: sessionProcedure
    .input(entryLogInputSchema)
    .output(entryLogSchema)
    .query(async ({ ctx, input }) => {
      const result = await ctx.container.getEntryLog(ctx.auth, toLogInput(input));
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return {
        entries: result.value.entries.map((entry) => toLoggedEntry(entry)),
        end: result.value.end,
      };
    }),

  incomeStatement: sessionProcedure
    .input(incomeStatementQuerySchema)
    .output(incomeStatementSchema)
    .query(async ({ ctx, input }) => {
      const result = await ctx.container.getIncomeStatement(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return toIncomeStatement(result.value);
    }),

  assetsAndLiabilities: sessionProcedure
    .input(assetsAndLiabilitiesQuerySchema)
    .output(assetsAndLiabilitiesSchema)
    .query(async ({ ctx, input }) => {
      const result = await ctx.container.getAssetsAndLiabilities(ctx.auth, input.date);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return toAssetsAndLiabilities(result.value);
    }),

  assetsAndLiabilitiesTrend: sessionProcedure
    .input(monthRangeQuerySchema)
    .output(assetsAndLiabilitiesTrendSchema)
    .query(async ({ ctx, input }) => {
      const result = await ctx.container.getAssetsAndLiabilitiesTrend(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return toAssetsAndLiabilitiesTrend(result.value);
    }),

  incomeStatementTrend: sessionProcedure
    .input(incomeStatementTrendQuerySchema)
    .output(incomeStatementTrendSchema)
    .query(async ({ ctx, input }) => {
      const result = await ctx.container.getIncomeStatementTrend(ctx.auth, input, input.unit);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return toIncomeStatementTrend(result.value);
    }),

  titles: sessionProcedure.output(z.array(offeredTitleSchema)).query(async ({ ctx }) => {
    const result = await ctx.container.getTitles(ctx.auth);
    if (!result.ok) {
      throw toTrpcError(result.error);
    }
    return result.value.map(({ title, lines, suggested }) => ({
      title,
      lines: lines.map(({ account, side, amount }) => ({ account, side, amount })),
      suggested: { debit: [...suggested.debit], credit: [...suggested.credit] },
    }));
  }),

  post: sessionProcedure
    .input(addEntryInputSchema)
    .output(addedEntrySchema)
    .mutation(async ({ ctx, input: { confirmedRepeat, ...draft } }) => {
      const result = await ctx.container.postEntry(ctx.auth, draft, { unlessRepeated: !confirmedRepeat });
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return { outcome: result.value.outcome, entry: toPostedEntry(result.value.entry) };
    }),

  edit: sessionProcedure
    .input(editEntryInputSchema)
    .output(postedEntrySchema)
    .mutation(async ({ ctx, input: { id, ...draft } }) => {
      const result = await ctx.container.editEntry(ctx.auth, id, draft);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return toPostedEntry(result.value);
    }),

  editMany: sessionProcedure
    .input(editEntriesInputSchema)
    .output(editedEntriesSchema)
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.container.editEntries(ctx.auth, input.ids, input.change);
      if (result.ok) {
        return { changed: result.value, refused: [] };
      }
      if (isEntriesRefusal(result.error)) {
        return { changed: 0, refused: refusedOf(result.error) };
      }
      throw toTrpcError(result.error);
    }),

  delete: sessionProcedure.input(deleteEntryInputSchema).mutation(async ({ ctx, input }) => {
    const result = await ctx.container.deleteEntry(ctx.auth, input.id);
    if (!result.ok) {
      throw toTrpcError(result.error);
    }
  }),

  deleteMany: sessionProcedure
    .input(deleteEntriesInputSchema)
    .output(refusedEntriesSchema)
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.container.deleteEntries(ctx.auth, input.ids);
      if (result.ok) {
        return { refused: [] };
      }
      if (isEntriesRefusal(result.error)) {
        return { refused: refusedOf(result.error) };
      }
      throw toTrpcError(result.error);
    }),
});
