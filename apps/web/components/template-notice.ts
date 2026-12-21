import { type EntryFormMode } from '@repo/contracts';
import { type TemplateFill } from './entry-template-fill';

export type TemplateNotice =
  | { readonly kind: 'needs-multi-line'; readonly title: string }
  | { readonly kind: 'left-out'; readonly count: number };

export function noticeOfFill(mode: EntryFormMode, title: string, fill: TemplateFill): TemplateNotice | undefined {
  if (fill.outcome === 'needs-multi-line') {
    return { kind: 'needs-multi-line', title };
  }
  return mode === 'multi-line' && fill.leftOut > 0 ? { kind: 'left-out', count: fill.leftOut } : undefined;
}
