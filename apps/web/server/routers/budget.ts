import {
  budgetPlanSchema,
  budgetQuerySchema,
  budgetReportSchema,
  saveBudgetInputSchema,
  toBudgetPlan,
  toBudgetReport,
} from '@repo/contracts';
import { toTrpcError } from '../domain-error';
import { router, sessionProcedure } from '../trpc';

export const budgetRouter = router({
  report: sessionProcedure
    .input(budgetQuerySchema)
    .output(budgetReportSchema)
    .query(async ({ ctx, input }) => {
      const result = await ctx.container.getBudgetReport(ctx.auth, { from: input.month, to: input.month });
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return toBudgetReport(result.value);
    }),

  plan: sessionProcedure
    .input(budgetQuerySchema)
    .output(budgetPlanSchema)
    .query(async ({ ctx, input }) => {
      const result = await ctx.container.getBudgetPlan(ctx.auth, input.month);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return toBudgetPlan(result.value);
    }),

  save: sessionProcedure.input(saveBudgetInputSchema).mutation(async ({ ctx, input }) => {
    const result = await ctx.container.saveBudget(ctx.auth, input);
    if (!result.ok) {
      throw toTrpcError(result.error);
    }
  }),
});
