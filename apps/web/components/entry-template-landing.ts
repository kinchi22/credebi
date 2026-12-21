import { type EntryTemplateId, type MoveEntryTemplateInput } from '@repo/contracts';

export function landingOf(
  ids: readonly EntryTemplateId[],
  moving: string,
  over: string | undefined,
): MoveEntryTemplateInput | undefined {
  const from = ids.findIndex((id) => id === moving);
  const to = ids.findIndex((id) => id === over);
  const id = ids[from];
  if (id === undefined || to < 0 || from === to) {
    return undefined;
  }
  return { id, before: (to > from ? ids[to + 1] : ids[to]) ?? null };
}

export type RowKey =
  | { readonly kind: 'step'; readonly by: 1 | -1 }
  | { readonly kind: 'drop' }
  | { readonly kind: 'cancel' };

export function rowKeyOf(code: string): RowKey | undefined {
  switch (code) {
    case 'ArrowDown':
      return { kind: 'step', by: 1 };
    case 'ArrowUp':
      return { kind: 'step', by: -1 };
    case 'Space':
    case 'Enter':
    case 'Tab':
      return { kind: 'drop' };
    case 'Escape':
      return { kind: 'cancel' };
    default:
      return undefined;
  }
}

export const steppedRow = (index: number, by: 1 | -1, count: number): number =>
  Math.min(count - 1, Math.max(0, index + by));
