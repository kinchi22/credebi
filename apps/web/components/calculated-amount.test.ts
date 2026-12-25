import { describe, expect, it } from 'vitest';
import {
  calculatedAmount,
  calculatedText,
  holdsExpression,
  isRefusedText,
} from './calculated-amount';

describe('calculatedText', () => {
  it('turns a valid expression into its amount in digits, ungrouped', () => {
    expect(calculatedText('1200+350+480')).toBe('2030');
  });

  it.each(['', '500', '007', '0', '12.5', '1,200'])('leaves the plain text %j as typed', (text) => {
    expect(calculatedText(text)).toBe(text);
  });

  it.each(['1200+', '100-500', '500-500', '1/3'])(
    'leaves %s as typed, which is invalid or comes to 0 or less',
    (text) => {
      expect(calculatedText(text)).toBe(text);
    },
  );
});

describe('calculatedAmount', () => {
  it('gives the amount of a valid expression', () => {
    expect(calculatedAmount('1200+350')).toBe(1550);
  });

  it.each(['500', '1200+', '500-500'])('gives nothing for %s', (text) => {
    expect(calculatedAmount(text)).toBeUndefined();
  });
});

describe('an amount field that accepts 0', () => {
  it.each(['500-500', '1/3'])('calculates %j to 0', (text) => {
    expect(calculatedAmount(text, 'accepted')).toBe(0);
    expect(calculatedText(text, 'accepted')).toBe('0');
  });

  it.each(['100-500', '1200+', '0'])('leaves %j as typed', (text) => {
    expect(calculatedText(text, 'accepted')).toBe(text);
  });
});

describe('isRefusedText', () => {
  it.each(['1200+', '500-500', '1+1', '12.5', '1,200', '   ', 'abc', '9007199254740992'])('refuses %j', (text) => {
    expect(isRefusedText(text)).toBe(true);
  });

  it.each(['', '0', '500'])('takes %j, which the form checks as before', (text) => {
    expect(isRefusedText(text)).toBe(false);
  });
});

describe('holdsExpression', () => {
  it('finds an expression left among the amounts', () => {
    expect(holdsExpression(['500', '1200+'])).toBe(true);
  });

  it('finds none among plain amounts, blank ones included', () => {
    expect(holdsExpression(['500', '', '12.5'])).toBe(false);
  });
});
