import { assistantStateSchema } from '@repo/contracts';
import { toTrpcError } from '../domain-error';
import { router, sessionProcedure } from '../trpc';

export const assistantRouter = router({
  state: sessionProcedure.output(assistantStateSchema).query(async ({ ctx }) => {
    const result = await ctx.container.getAssistantState(ctx.auth);
    if (!result.ok) {
      throw toTrpcError(result.error);
    }
    return result.value;
  }),
});
