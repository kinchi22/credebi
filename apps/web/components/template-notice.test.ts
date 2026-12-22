import { describe, expect, it } from 'vitest';
import { type TemplateFill } from './entry-template-fill';
import { noticeOfFill } from './template-notice';

const filled = (leftOut: number): TemplateFill => ({
  outcome: 'filled',
  title: 'Lunch',
  memo: '',
  lines: [],
  amount: '',
  leftOut,
});

describe('noticeOfFill', () => {
  it('names the template that needs Multi-line mode', () => {
    expect(noticeOfFill('two-line', 'Pay', { outcome: 'needs-multi-line' })).toEqual({
      kind: 'needs-multi-line',
      title: 'Pay',
    });
  });

  it('counts the lines a Multi-line fill left out', () => {
    expect(noticeOfFill('multi-line', 'Lunch', filled(2))).toEqual({ kind: 'left-out', count: 2 });
  });

  it('says nothing when a Multi-line fill left no line out', () => {
    expect(noticeOfFill('multi-line', 'Lunch', filled(0))).toBeUndefined();
  });

  it('says nothing in Two-line mode, which leaves the Side to choose', () => {
    expect(noticeOfFill('two-line', 'Lunch', filled(1))).toBeUndefined();
  });
});
