export const MARKDOWN_ONLY =
  "!(needs.classify.result == 'success' && needs.classify.outputs.markdown_only == 'true')";

export const jobBlock = (text: string, id: string): string => {
  const start = text.indexOf(`\n  ${id}:\n`);
  if (start === -1) throw new Error(`the job ${id} is missing`);
  const next = text.slice(start + 1).search(/\n {2}[\w-]+:\n/);
  return next === -1 ? text.slice(start) : text.slice(start, start + 1 + next);
};

export const stepsOf = (job: string): readonly string[] =>
  job
    .slice(job.indexOf('\n    steps:\n'))
    .split(/\n {6}- /)
    .slice(1)
    .map((step) => `- ${step}`);

export type Value = string | number | boolean | null | readonly Value[] | { readonly [key: string]: Value };

export type Context = { readonly [key: string]: Value };

const TOKEN = /\s*(\|\||&&|==|!=|!|\(|\)|,|\.|'(?:[^']|'')*'|\d+|[A-Za-z_][\w-]*)/y;

function tokenize(source: string): readonly string[] {
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.trimEnd().length) {
    const match = TOKEN.exec(source);
    if (match?.[1] === undefined) throw new Error(`cannot read the expression at ${String(TOKEN.lastIndex)}: ${source}`);
    tokens.push(match[1]);
  }
  return tokens;
}

export const truthy = (value: Value): boolean => value !== null && value !== false && value !== 0 && value !== '';

const equal = (left: Value, right: Value): boolean =>
  typeof left === 'string' && typeof right === 'string' ? left.toLowerCase() === right.toLowerCase() : left === right;

export const asText = (value: Value | undefined): string =>
  typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);

const FUNCTIONS: Record<string, (...args: Value[]) => Value> = {
  startsWith: (text, prefix) => asText(text).toLowerCase().startsWith(asText(prefix).toLowerCase()),
  fromJSON: (text) => JSON.parse(asText(text)) as Value,
  always: () => true,
  format: (template, ...args) => asText(template).replace(/\{(\d+)\}/g, (_, index: string) => asText(args[Number(index)])),
};

export function evaluate(source: string, context: Context): Value {
  const tokens = tokenize(source);
  let position = 0;
  const peek = (): string | undefined => tokens[position];
  const take = (expected?: string): string => {
    const token = tokens[position];
    if (token === undefined || (expected !== undefined && token !== expected)) {
      throw new Error(`expected ${expected ?? 'a token'} at ${String(position)} in ${source}`);
    }
    position += 1;
    return token;
  };

  const primary = (): Value => {
    const token = take();
    if (token === '(') {
      const inner = or();
      take(')');
      return inner;
    }
    if (token === '!') return !truthy(primary());
    if (token.startsWith("'")) return token.slice(1, -1).replaceAll("''", "'");
    if (/^\d+$/.test(token)) return Number(token);
    if (peek() === '(') {
      take('(');
      const args: Value[] = [];
      while (peek() !== ')') {
        args.push(or());
        if (peek() === ',') take(',');
      }
      take(')');
      const call = FUNCTIONS[token];
      if (call === undefined) throw new Error(`unknown function ${token}`);
      return call(...args);
    }
    let value: Value = context[token] ?? null;
    while (peek() === '.') {
      take('.');
      const key = take();
      value = value !== null && typeof value === 'object' && !Array.isArray(value)
        ? ((value as Context)[key] ?? null)
        : null;
    }
    return value;
  };

  const comparison = (): Value => {
    const left = primary();
    const operator = peek();
    if (operator === '==' || operator === '!=') {
      take();
      const right = primary();
      return operator === '==' ? equal(left, right) : !equal(left, right);
    }
    return left;
  };

  const and = (): Value => {
    let value = comparison();
    while (peek() === '&&') {
      take();
      const right = comparison();
      value = truthy(value) ? right : value;
    }
    return value;
  };

  const or = (): Value => {
    let value = and();
    while (peek() === '||') {
      take();
      const right = and();
      value = truthy(value) ? value : right;
    }
    return value;
  };

  const result = or();
  if (position !== tokens.length) throw new Error(`unread tokens in ${source}`);
  return result;
}

export const interpolate = (text: string, context: Context): Value => {
  const whole = /^\$\{\{([\s\S]*)\}\}$/.exec(text.trim());
  if (whole?.[1] !== undefined) return evaluate(whole[1], context);
  return text.replace(/\$\{\{([\s\S]*?)\}\}/g, (_, inner: string) => asText(evaluate(inner, context)));
};

export const field = (text: string, key: string): string | undefined => {
  const match = new RegExp(`(?:^|\\n)\\s*(?:- )?${key}: (>-\\n)?([\\s\\S]*?)(?=\\n\\s*(?:- )?[\\w-]+:|\\n\\s*#|$)`).exec(text);
  return match?.[2]?.replace(/\s*\n\s*/g, ' ').trim();
};

export const required = (value: string | undefined, what: string): string => {
  if (value === undefined) throw new Error(`${what} is missing from the workflow`);
  return value;
};

export const stepNamed = (steps: readonly string[], name: string): string =>
  required(steps.find((step) => step.includes(`name: ${name}\n`)), `the step ${name}`);
