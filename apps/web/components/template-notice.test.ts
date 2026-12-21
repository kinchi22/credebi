import { describe, expect, it } from 'vitest';
import { type TemplateFill } from './entry-template-fill';
import { linesStillWithoutAccount, noticeOfFill } from './template-notice';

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

describe('linesStillWithoutAccount', () => {
  it('is none without a template', () => {
    expect(linesStillWithoutAccount(undefined, 3)).toBe(0);
  });

  it('counts every line left without an Account while none has been chosen', () => {
    expect(linesStillWithoutAccount({ leftOut: 2, lines: [1, 2] }, 2)).toBe(2);
  });

  it('counts down as Accounts are chosen, and stops at none', () => {
    expect(linesStillWithoutAccount({ leftOut: 2, lines: [1, 2] }, 3)).toBe(1);
    expect(linesStillWithoutAccount({ leftOut: 2, lines: [1, 2] }, 4)).toBe(0);
    expect(linesStillWithoutAccount({ leftOut: 2, lines: [1, 2] }, 6)).toBe(0);
  });

  it('counts up again when a chosen line is removed', () => {
    expect(linesStillWithoutAccount({ leftOut: 1, lines: [1, 2] }, 3)).toBe(0);
    expect(linesStillWithoutAccount({ leftOut: 1, lines: [1, 2] }, 2)).toBe(1);
  });
});
