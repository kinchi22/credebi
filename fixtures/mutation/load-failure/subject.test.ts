import { describe, expect, it } from 'vitest';
import { isOverdrawn, ledgerName } from './subject';

describe('ledger', () => {
  it('has a name', () => {
    expect(ledgerName).toBe('General');
  });

  it('is overdrawn below zero and not above it', () => {
    expect(isOverdrawn(-1)).toBe(true);
    expect(isOverdrawn(1)).toBe(false);
  });
});
