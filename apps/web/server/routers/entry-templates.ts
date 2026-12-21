import {
  addEntryTemplateInputSchema,
  deleteEntryTemplateInputSchema,
  editEntryTemplateInputSchema,
  entryTemplateSchema,
  entryTemplatesSchema,
  toEntryTemplate,
} from '@repo/contracts';
import { toTrpcError } from '../domain-error';
import { router, sessionProcedure } from '../trpc';

export const entryTemplatesRouter = router({
  list: sessionProcedure.output(entryTemplatesSchema).query(async ({ ctx }) => {
    const result = await ctx.container.getEntryTemplates(ctx.auth);
    if (!result.ok) {
      throw toTrpcError(result.error);
    }
    return result.value.map(toEntryTemplate);
  }),

  add: sessionProcedure
    .input(addEntryTemplateInputSchema)
    .output(entryTemplateSchema)
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.container.addEntryTemplate(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return toEntryTemplate(result.value);
    }),

  edit: sessionProcedure
    .input(editEntryTemplateInputSchema)
    .output(entryTemplateSchema)
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.container.editEntryTemplate(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
      return toEntryTemplate(result.value);
    }),

  delete: sessionProcedure
    .input(deleteEntryTemplateInputSchema)
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.container.deleteEntryTemplate(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
    }),
});
