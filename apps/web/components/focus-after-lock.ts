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
