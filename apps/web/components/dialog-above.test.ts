import { describe, expect, it } from 'vitest';
import { isInDialogAbove } from './dialog-above';

const root = { name: 'root' } as unknown as Node;

const inside = (dialog: { contains: (node: Node) => boolean } | null) => ({
  closest: (selector: string) => (selector === 'dialog' ? dialog : null),
});

describe('isInDialogAbove', () => {
  it('is false without a target', () => {
    expect(isInDialogAbove(null, root)).toBe(false);
  });

  it('is false without a root', () => {
    expect(isInDialogAbove(inside({ contains: () => false }), null)).toBe(false);
  });

  it('is false for a target outside every dialog', () => {
    expect(isInDialogAbove(inside(null), root)).toBe(false);
  });

  it('is false for a target in a dialog that holds the root', () => {
    expect(isInDialogAbove(inside({ contains: (node) => node === root }), root)).toBe(false);
  });

  it('is true for a target in a dialog that does not hold the root', () => {
    expect(isInDialogAbove(inside({ contains: () => false }), root)).toBe(true);
  });
});
