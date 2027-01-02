import { describe, expect, it } from 'vitest';
import { trendSubject } from './account-trend-subject';

describe('trendSubject', () => {
  it.each([
    [{ figure: 'balance', accountType: 'asset' }, 'balance'],
    [{ figure: 'change', accountType: 'liability' }, 'change'],
    [{ figure: 'amount', accountType: 'revenue' }, 'revenue'],
    [{ figure: 'amount', accountType: 'expense' }, 'expense'],
  ] as const)('names %o as %s', (kind, subject) => {
    expect(trendSubject(kind)).toBe(subject);
  });
});
