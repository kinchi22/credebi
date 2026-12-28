import {
  addEntryTemplateInputSchema,
  deleteEntryTemplateInputSchema,
  editEntryTemplateInputSchema,
  entryTemplateSchema,
  entryTemplatesSchema,
  moveEntryTemplateInputSchema,
  toEntryTemplate,
  toListedEntryTemplate,
} from '@repo/contracts';
import { toTrpcError } from '../domain-error';
import { router, sessionProcedure } from '../trpc';

export const entryTemplatesRouter = router({
  list: sessionProcedure.output(entryTemplatesSchema).query(async ({ ctx }) => {
    const result = await ctx.container.getEntryTemplates(ctx.auth);
    if (!result.ok) {
      throw toTrpcError(result.error);
    }
    return result.value.map(toListedEntryTemplate);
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

  move: sessionProcedure
    .input(moveEntryTemplateInputSchema)
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.container.moveEntryTemplate(ctx.auth, input);
      if (!result.ok) {
        throw toTrpcError(result.error);
      }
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
