import 'server-only';
import { cache } from 'react';
import { createContext } from './context';
import { createCaller } from './root-router';
import { orSignIn } from './sign-in-redirect';

export type RequestCaller = Awaited<ReturnType<typeof callerOfRequest>>;

const callerOfRequest = cache(async () => createCaller(await createContext()));

export async function readOfRequest<T>(
  returnPath: string,
  read: (caller: RequestCaller) => Promise<T>,
): Promise<T> {
  return orSignIn(read(await callerOfRequest()), returnPath);
}

export const settingsOfRequest = cache((returnPath: string) =>
  readOfRequest(returnPath, (caller) => caller.settings.read()),
);

export const chartOfRequest = cache((returnPath: string) =>
  readOfRequest(returnPath, (caller) => caller.accounts.chart()),
);

export const titlesOfRequest = cache((returnPath: string) =>
  readOfRequest(returnPath, (caller) => caller.entries.titles()),
);

export const entryTemplatesOfRequest = cache((returnPath: string) =>
  readOfRequest(returnPath, (caller) => caller.entryTemplates.list()),
);

export async function isSignedIn(): Promise<boolean> {
  return (await callerOfRequest()).auth.signedIn().catch(() => false);
}
