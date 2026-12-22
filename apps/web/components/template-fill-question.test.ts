import { describe, expect, it } from 'vitest';
import { holdsOwnInput } from './template-fill-question';
import { type FormInput } from './unsaved-input';

const DAY = 'entryDate';

const input = (parts: Partial<FormInput> = {}): FormInput => ({
  entries: [[DAY, '2026-12-19'], ['memo', ''], ['debitAccount', ''], ['creditAccount', '']],
  typed: [[DAY, '20261219']],
  chosen: [],
  ...parts,
});

const filled = input({
  entries: [[DAY, '2026-12-19'], ['memo', 'lunch'], ['debitAccount', 'food'], ['creditAccount', 'cash']],
  chosen: ['debit:food', 'credit:cash'],
});

const ask = (current: FormInput, lastFill?: FormInput): boolean =>
  holdsOwnInput(input(), lastFill, current, DAY);

describe('holdsOwnInput', () => {
  it('is false for the empty form', () => {
    expect(ask(input())).toBe(false);
  });

  it('is false for a form holding only a changed day', () => {
    expect(ask(input({ entries: [[DAY, '2026-12-25'], ['memo', ''], ['debitAccount', ''], ['creditAccount', '']], typed: [[DAY, '20261225']] }))).toBe(false);
  });

  it('is true for typed input on a form never filled', () => {
    expect(ask(filled)).toBe(true);
  });

  it('is false for exactly what the last fill left', () => {
    expect(ask(filled, filled)).toBe(false);
  });

  it('is true once the filled form is edited', () => {
    const edited = input({ ...filled, entries: [[DAY, '2026-12-19'], ['memo', 'edited'], ['debitAccount', 'food'], ['creditAccount', 'cash']] });
    expect(ask(edited, filled)).toBe(true);
  });

  it('is false for a filled form emptied by hand', () => {
    expect(ask(input(), filled)).toBe(false);
  });

  it('does not count the checked radios, which the picker drops when the day moves', () => {
    const dayMoved = input({
      ...filled,
      entries: [[DAY, '2026-12-25'], ['memo', 'lunch'], ['debitAccount', ''], ['creditAccount', 'cash']],
    });
    expect(ask(dayMoved, filled)).toBe(false);
  });

  it('counts a chosen Account that changed', () => {
    expect(ask(input({ ...filled, chosen: ['debit:food'] }), filled)).toBe(true);
  });
});
