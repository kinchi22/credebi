export type Holding<Target> = { readonly contains: (target: Target) => boolean };

export function takesFocusAfterRetry<Target>(focused: Holding<Target> | null, target: Target): boolean {
  return focused === null || focused.contains(target);
}
