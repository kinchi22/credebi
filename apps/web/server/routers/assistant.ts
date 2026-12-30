import { assistantConversationSchema, assistantPostReplySchema, assistantPostSchema, assistantReplySchema, assistantStateSchema } from '@repo/contracts';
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
  send: sessionProcedure
    .input(assistantConversationSchema)
    .output(assistantReplySchema)
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.container.sendAssistantMessage(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return result.value;
    }),
  post: sessionProcedure
    .input(assistantPostSchema)
    .output(assistantPostReplySchema)
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.container.postProposedEntry(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return result.value;
    }),
});
