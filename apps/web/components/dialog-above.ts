export type Container = { readonly contains: (node: Node) => boolean };

export type InsideDialog = {
  readonly closest: (selector: 'dialog') => Container | null;
};

export function isInDialogAbove(target: InsideDialog | null, root: Node | null): boolean {
  if (target === null || root === null) {
    return false;
  }
  const dialog = target.closest('dialog');
  return dialog !== null && !dialog.contains(root);
}
