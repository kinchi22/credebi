import {
  amountTextSchema,
  domainError,
  err,
  ok,
  type DomainError,
  type Money,
  type Result,
} from '@repo/contracts';
import { money, roundedQuotient } from './money';

type Fraction = {
  readonly numerator: bigint;
  readonly denominator: bigint;
};

const PASTED_OPERATORS: readonly (readonly [string, string])[] = [
  ['\u00D7', '*'],
  ['\u00F7', '/'],
  ['\u2212', '-'],
];

const OPERATOR_OR_PARENTHESIS = new RegExp(
  `[-+*/()${PASTED_OPERATORS.map(([pasted]) => pasted).join('')}]`,
);

const SPACE_WITHIN_OR_BETWEEN_NUMBERS = /[\d.]\s+[\d.]/;

const TOKEN = /\d+(?:\.\d+)?|\.\d+|[-+*/()]/g;

const LONGEST_EXPRESSION = 100;

const NOT_AN_AMOUNT = domainError(
  'INVALID_AMOUNT',
  'An amount is digits alone, or a well-formed expression that comes to 0 or more.',
);

export function isAmountExpression(text: string): boolean {
  return OPERATOR_OR_PARENTHESIS.test(text);
}

function tokensOf(text: string): readonly string[] | undefined {
  if (SPACE_WITHIN_OR_BETWEEN_NUMBERS.test(text)) {
    return undefined;
  }
  const compact = PASTED_OPERATORS.reduce(
    (read, [pasted, operator]) => read.replaceAll(pasted, operator),
    text.replaceAll(/\s/g, ''),
  );
  const tokens = [...compact.matchAll(TOKEN)].map(([token]) => token);
  return tokens.join('') === compact ? tokens : undefined;
}

function literal(token: string): Fraction | undefined {
  const [whole, decimals = ''] = token.split('.');
  return /\d/.test(token)
    ? { numerator: BigInt(`${String(whole)}${decimals}`), denominator: 10n ** BigInt(decimals.length) }
    : undefined;
}

const negated = ({ numerator, denominator }: Fraction): Fraction => ({
  numerator: -numerator,
  denominator,
});

const added = (left: Fraction, right: Fraction): Fraction => ({
  numerator: left.numerator * right.denominator + right.numerator * left.denominator,
  denominator: left.denominator * right.denominator,
});

const multiplied = (left: Fraction, right: Fraction): Fraction => ({
  numerator: left.numerator * right.numerator,
  denominator: left.denominator * right.denominator,
});

function divided(left: Fraction, right: Fraction): Fraction | undefined {
  if (right.numerator === 0n) {
    return undefined;
  }
  const sign = right.numerator < 0n ? -1n : 1n;
  return multiplied(left, { numerator: sign * right.denominator, denominator: sign * right.numerator });
}

function valueOf(tokens: readonly string[]): Fraction | undefined {
  let next = 0;

  const sum = (): Fraction | undefined => {
    let value = product();
    while (value !== undefined && (tokens[next] === '+' || tokens[next] === '-')) {
      const operator = tokens[next++];
      const right = product();
      value = right && added(value, operator === '+' ? right : negated(right));
    }
    return value;
  };

  const product = (): Fraction | undefined => {
    let value = factor();
    while (value !== undefined && (tokens[next] === '*' || tokens[next] === '/')) {
      const operator = tokens[next++];
      const right = factor();
      value = right && (operator === '*' ? multiplied(value, right) : divided(value, right));
    }
    return value;
  };

  const factor = (): Fraction | undefined => {
    const token = tokens[next++] ?? '';
    if (token === '+') {
      return factor();
    }
    if (token === '-') {
      const value = factor();
      return value && negated(value);
    }
    if (token === '(') {
      const value = sum();
      return tokens[next++] === ')' ? value : undefined;
    }
    return literal(token);
  };

  const value = sum();
  return next === tokens.length ? value : undefined;
}

function evaluated(text: string): Result<bigint, DomainError> {
  const tokens = text.length > LONGEST_EXPRESSION ? undefined : tokensOf(text);
  const value = tokens && valueOf(tokens);
  if (value === undefined) {
    return err(NOT_AN_AMOUNT);
  }
  const rounded = roundedQuotient(value.numerator, value.denominator);
  return rounded < 0n ? err(NOT_AN_AMOUNT) : ok(rounded);
}

function plain(text: string): Result<bigint, DomainError> {
  return amountTextSchema.safeParse(text).success ? ok(BigInt(text)) : err(NOT_AN_AMOUNT);
}

export function readAmountText(text: string): Result<Money, DomainError> {
  const read = isAmountExpression(text) ? evaluated(text) : plain(text);
  if (!read.ok) {
    return read;
  }
  return money(Number(read.value));
}
