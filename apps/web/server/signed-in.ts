import { createContext } from './context';
import { createCaller } from './root-router';

export async function isSignedIn(): Promise<boolean> {
  return createCaller(await createContext()).auth.signedIn().catch(() => false);
}
