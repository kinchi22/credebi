import { describe, expect, it } from 'vitest';
import { type EntryTemplateOutput, type Money, type Side } from '@repo/contracts';
import { templateAmountText } from './entry-template-amount';

const DASH = String.fromCodePoint(0x2014);

const line = (side: Side, amount: number | null): EntryTemplateOutput['lines'][number] => ({
  account: null,
  side,
  amount: amount as Money | null,
});

const template = (...lines: EntryTemplateOutput['lines']): EntryTemplateOutput =>
  ({ id: 'x', title: 'T', memo: '', lines }) as unknown as EntryTemplateOutput;

describe('templateAmountText', () => {
  it('shows the total of one Side when every line gives an amount', () => {
    expect(
      templateAmountText(
        template(line('debit', 1000), line('debit', 2500), line('credit', 3000), line('credit', 500)),
      ),
    ).toBe('3,500');
  });

  it('groups the thousands as the app does', () => {
    expect(templateAmountText(template(line('debit', 1234567), line('credit', 1234567)))).toBe('1,234,567');
  });

  it('shows the amount either line gives for one debit and one credit line', () => {
    expect(templateAmountText(template(line('debit', null), line('credit', 4500)))).toBe('4,500');
    expect(templateAmountText(template(line('debit', 4500), line('credit', null)))).toBe('4,500');
  });

  it('shows a dash for one debit and one credit line with no amount', () => {
    expect(templateAmountText(template(line('debit', null), line('credit', null)))).toBe(DASH);
  });

  it('shows a dash when any line of a larger template has no amount', () => {
    expect(
      templateAmountText(template(line('debit', 1000), line('debit', null), line('credit', 1000), line('credit', 500))),
    ).toBe(DASH);
    expect(
      templateAmountText(template(line('debit', 1000), line('credit', 600), line('credit', null))),
    ).toBe(DASH);
  });

  it('shows a dash for a larger template with no amount at all', () => {
    expect(
      templateAmountText(template(line('debit', null), line('debit', null), line('credit', null))),
    ).toBe(DASH);
  });

  it('shows a dash for a template with no lines', () => {
    expect(templateAmountText(template())).toBe(DASH);
  });
});
