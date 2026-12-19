export type Container = { readonly contains: (node: never) => boolean };

export type InsideDialog = {
  readonly closest: (selector: 'dialog') => Container | null;
};

export function isInDialogAbove(target: InsideDialog | null, root: unknown): boolean {
  if (target === null || root === null) {
    return false;
  }
  const dialog = target.closest('dialog');
  return dialog !== null && !dialog.contains(root as never);
}
