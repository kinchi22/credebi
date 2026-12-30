import { createCallerFactory, router } from './trpc';
import { accountsRouter } from './routers/accounts';
import { assistantRouter } from './routers/assistant';
import { authRouter } from './routers/auth';
import { budgetRouter } from './routers/budget';
import { chartsRouter } from './routers/charts';
import { entriesRouter } from './routers/entries';
import { entryTemplatesRouter } from './routers/entry-templates';
import { healthRouter } from './routers/health';
import { messageToTheOwnerRouter } from './routers/message-to-the-owner';
import { settingsRouter } from './routers/settings';

export const appRouter = router({
  health: healthRouter,
  auth: authRouter,
  accounts: accountsRouter,
  assistant: assistantRouter,
  entries: entriesRouter,
  entryTemplates: entryTemplatesRouter,
  settings: settingsRouter,
  budget: budgetRouter,
  charts: chartsRouter,
  messageToTheOwner: messageToTheOwnerRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
