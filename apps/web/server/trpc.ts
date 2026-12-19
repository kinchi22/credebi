import { initTRPC } from '@trpc/server';
import { type AppContext } from './context';
import { getReportingLogger } from './container';
import { toTrpcError } from './domain-error';
import { reportUnexpected } from './unexpected-failure';

const t = initTRPC.context<AppContext>().create();

export const router = t.router;
const reported = t.procedure.use(async ({ next }) => {
  const result = await next();
  if (!result.ok && result.error.code === 'INTERNAL_SERVER_ERROR') {
    reportUnexpected(getReportingLogger(), 'trpc.procedure_failed', result.error);
  }
  return result;
});

export const publicProcedure = reported;
export const createCallerFactory = t.createCallerFactory;

export const sessionProcedure = reported.use(async ({ ctx, next }) => {
  const auth = await ctx.container.resolveSession(ctx.sessionToken);
  if (!auth.ok) {
    throw toTrpcError(auth.error);
  }
  return next({ ctx: { auth: auth.value } });
});
