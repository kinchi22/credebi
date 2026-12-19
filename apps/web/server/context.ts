import { cookies } from 'next/headers';
import { getContainer, getReportingLogger, type Container } from './container';
import { SESSION_COOKIE } from './session-cookie';
import { reporting } from './unexpected-failure';

export type AppContext = {
  readonly container: Container;
  readonly sessionToken: string | undefined;
};

export const createContext: () => Promise<AppContext> = reporting(
  getReportingLogger,
  'context.failed',
  async () => {
    const cookieStore = await cookies();
    return { container: getContainer(), sessionToken: cookieStore.get(SESSION_COOKIE)?.value };
  },
);
