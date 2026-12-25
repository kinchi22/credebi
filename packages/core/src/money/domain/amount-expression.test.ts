import { describe, expect, it } from 'vitest';
import { isAmountExpression, readAmountText } from './amount-expression';

const comesTo = (text: string): number | string => {
  const result = readAmountText(text);
  return result.ok ? result.value : result.error.code;
};

const INVALID = 'INVALID_AMOUNT';

const TOO_LARGE = 'INVALID_INPUT';

const LARGEST = String(Number.MAX_SAFE_INTEGER);

describe('isAmountExpression', () => {
  it.each(['1+1', '2-1', '2*2', '4/2', '(5', '5)', '2\u00D73', '6\u00F73', '6\u22121', '-5', '+5'])(
    'takes %s, holding an operator or a parenthesis, as an expression',
    (text) => {
      expect(isAmountExpression(text)).toBe(true);
    },
  );

  it.each(['', '500', '12.5', '1,200', ' 12 ', 'abc', '2x3', '50%', '=5'])(
    'takes %j as a plain amount',
    (text) => {
      expect(isAmountExpression(text)).toBe(false);
    },
  );
});

describe('readAmountText of an expression', () => {
  it.each([
    ['1200+350+480', 2030],
    ['5000-1200', 3800],
    ['980*3', 2940],
    ['3600/3', 1200],
    ['1000+500*2', 2000],
    ['1000-500/2', 750],
    ['(1000+500)*2', 3000],
    ['10-3-2', 5],
    ['100/5/2', 10],
    ['100/5*2', 40],
    ['((1+2)*(3+4))', 21],
    ['(500)', 500],
  ])('takes precedence, associativity and parentheses into account in %s', (text, amount) => {
    expect(comesTo(text)).toBe(amount);
  });

  it.each([
    ['-500+1000', 500],
    ['+500', 500],
    ['5--3', 8],
    ['5-+3', 2],
    ['-(2-9)', 7],
    ['2*-3+10', 4],
    ['100/-2+60', 10],
    ['100/(1-3)*-1', 50],
  ])('accepts a unary sign in %s', (text, amount) => {
    expect(comesTo(text)).toBe(amount);
  });

  it.each([
    ['980\u00D73', 2940],
    ['3600\u00F73', 1200],
    ['5000\u22121200', 3800],
    ['2\u00D73\u00D74', 24],
    ['100\u00F75\u00F72', 10],
    ['10\u22123\u22122', 5],
    [' 1200 + 350 ', 1550],
    ['1200\u3000+\u00A0350', 1550],
    [' ( 1200 + 350 ) * 2 ', 3100],
    ['- 500 + 1000', 500],
    ['( .5 ) * 2000', 1000],
  ])('reads pasted operator signs and ignores spaces around operators and parentheses in %j', (text, amount) => {
    expect(comesTo(text)).toBe(amount);
  });

  it.each([
    ['980*1.1', 1078],
    ['.5*2000', 1000],
    ['.25*400', 100],
    ['0.25*400', 100],
    ['10.05*100', 1005],
    ['0.1+0.2+0.7', 1],
    ['1000/3*3', 1000],
    ['1/3+1/3+1/3', 1],
    ['1/0.5', 2],
  ])('calculates %s exactly', (text, amount) => {
    expect(comesTo(text)).toBe(amount);
  });

  it.each([
    ['1000/3', 333],
    ['2000/3', 667],
    ['5/2', 3],
    ['(0-5)/2+10', 8],
    ['1/2', 1],
    ['1/3', 0],
    ['500-500', 0],
    ['0-0.4', 0],
  ])('rounds %s once, at the end, half away from zero', (text, amount) => {
    expect(comesTo(text)).toBe(amount);
  });

  it.each(['1 200+1', '1200 350+10', '1. 5+1', '1 .5+1', '1+2  3', '1\u3000200+1', '(1 2)'])(
    'refuses %j, with a space inside a number or between two numbers',
    (text) => {
      expect(comesTo(text)).toBe(INVALID);
    },
  );

  it('lets an intermediate value be negative or larger than an amount can hold', () => {
    expect(comesTo('(3-10)*-1')).toBe(7);
    expect(comesTo(`${LARGEST}*${LARGEST}/${LARGEST}`)).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('accepts the largest amount and refuses one past it', () => {
    expect(comesTo(`${LARGEST}+0`)).toBe(Number.MAX_SAFE_INTEGER);
    expect(comesTo(`${LARGEST}+1`)).toBe(TOO_LARGE);
    expect(comesTo(`${LARGEST}+2`)).toBe(TOO_LARGE);
  });

  it.each(['100-500', '0-0.5', '-1'])('refuses %s, which comes to less than 0', (text) => {
    expect(comesTo(text)).toBe(INVALID);
  });

  it.each(['1200/0', '1/(2-2)', '0/0', '5/0.0', '1+1/0', '1/0*5', '1/0+5'])('refuses %s, a division by zero', (text) => {
    expect(comesTo(text)).toBe(INVALID);
  });

  it('accepts 100 characters and refuses 101', () => {
    expect(comesTo(`${'1+'.repeat(49)}10`)).toBe(59);
    expect(comesTo(`${'1+'.repeat(50)}1`)).toBe(INVALID);
  });

  it.each([
    '',
    ' ',
    '1200+',
    '*5',
    '5*',
    '5/',
    '()',
    '(5',
    '5)',
    '(5+1',
    '(5 6',
    '9(3',
    '9)3',
    '2(3+4)',
    '(3+4)2',
    '(1)(2)',
    '5**2',
    '1.*2',
    '1.',
    '.',
    '1..5+1',
    '1.5.5+1',
    '1,200+350',
    '2x3',
    '50%+1',
    '=1+1',
    '1+a',
    '\uFF11\uFF0B\uFF11',
    '1e3+1',
  ])('refuses the malformed text %j', (text) => {
    expect(comesTo(text)).toBe(INVALID);
  });
});

describe('readAmountText of a plain amount', () => {
  it.each([
    ['0', 0],
    ['500', 500],
    ['007', 7],
    [LARGEST, Number.MAX_SAFE_INTEGER],
  ])('reads the digits of %s', (text, amount) => {
    expect(comesTo(text)).toBe(amount);
  });

  it('reads plain digits past the 100 characters an expression is limited to', () => {
    expect(comesTo(`${'0'.repeat(101)}5`)).toBe(5);
  });

  it.each(['9007199254740992', '9007199254740993', '1'.repeat(400)])(
    'tells %s, larger than an amount can hold, apart from an invalid one',
    (text) => {
      expect(comesTo(text)).toBe(TOO_LARGE);
    },
  );

  it.each(['', '   ', ' 500', '12.5', '1,200', '1 200', 'abc', '1e3', '0x10'])('refuses %j', (text) => {
    expect(comesTo(text)).toBe(INVALID);
  });

  it('says what an amount is when it refuses text that is not one', () => {
    const result = readAmountText('1+');

    expect(result.ok ? '' : result.error.message).toContain('digits alone');
  });
});
