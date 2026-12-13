import { messageToTheOwnerInputSchema } from '@repo/contracts';
import { toTrpcError } from '../domain-error';
import { router, sessionProcedure } from '../trpc';

export const messageToTheOwnerRouter = router({
  send: sessionProcedure.input(messageToTheOwnerInputSchema).mutation(async ({ ctx, input }) => {
    const result = await ctx.container.sendMessageToTheOwner(ctx.auth, input.message);
    if (!result.ok) {
      throw toTrpcError(result.error);
    }
  }),
});
