import { type Holding } from './focus-after-retry';

export type Lockable = {
  readonly isConnected: boolean;
  readonly matches: (selector: string) => boolean;
};

export function focusAfterLock<Target extends Lockable>(held: Target | null, fallback: Target | null): Target | null {
  if (held === null) {
    return null;
  }
  return held.isConnected && !held.matches(':disabled') ? held : fallback;
}

export function focusLost<Target>(focused: Target | null, body: Target, closing: Holding<Target> | null): boolean {
  return focused === null || focused === body || (closing?.contains(focused) ?? false);
}
