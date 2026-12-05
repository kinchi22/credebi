import {
  assetsAndLiabilitiesQuerySchema,
  assetsAndLiabilitiesSchema,
  assetsAndLiabilitiesTrendQuerySchema,
  assetsAndLiabilitiesTrendSchema,
  deleteEntryInputSchema,
  editEntryInputSchema,
  entryLogInputSchema,
  type EntryId,
  type EntryLogInput,
  entryLogSchema,
  incomeStatementQuerySchema,
  incomeStatementSchema,
  offeredTitleSchema,
  postEntryInputSchema,
  postedEntrySchema,
  searchCriteriaSchema,
  toAssetsAndLiabilities,
  toAssetsAndLiabilitiesTrend,
  toIncomeStatement,
  toLoggedEntry,
  toPostedEntry,
} from '@repo/contracts';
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

export const entriesRouter = router({
  search: sessionProcedure
    .input(searchCriteriaSchema.default({}))
    .output(z.array(postedEntrySchema))
    .query(async ({ ctx, input }) => {
      const result = await ctx.container.searchEntries(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return result.value.map((entry) => toPostedEntry(entry));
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
    .input(assetsAndLiabilitiesTrendQuerySchema)
    .output(assetsAndLiabilitiesTrendSchema)
    .query(async ({ ctx, input }) => {
      const result = await ctx.container.getAssetsAndLiabilitiesTrend(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return toAssetsAndLiabilitiesTrend(result.value);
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
    .input(postEntryInputSchema)
    .output(postedEntrySchema)
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.container.postEntry(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return toPostedEntry(result.value);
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

  delete: sessionProcedure.input(deleteEntryInputSchema).mutation(async ({ ctx, input }) => {
    const result = await ctx.container.deleteEntry(ctx.auth, input.id);
    if (!result.ok) {
      throw toTrpcError(result.error);
    }
  }),
});
