import type { Judgement } from './books-comparison.ts';
import { KNOWN_FORMAT_VERSION } from './entry-balance.ts';
import { isRecord } from './verify-e2e-liveness.ts';

type Day = { readonly day: string; readonly amount: number };

type AccountFigure = {
  readonly name: string;
  readonly balance: number;
};

type SeedUserFigures = {
  readonly accounts: ReadonlyMap<string, AccountFigure>;
  readonly onReferenceDate: Day;
  readonly onLatestDay: Day | null;
};

type Figures = ReadonlyMap<string, SeedUserFigures>;

const SHAPE = 'does not list Seed Users with their Account balances and Net worth.';

const dayOf = (value: unknown): Day | undefined =>
  isRecord(value) && typeof value['day'] === 'string' && typeof value['amount'] === 'number'
    ? { day: value['day'], amount: value['amount'] }
    : undefined;

function accountsOf(value: unknown): ReadonlyMap<string, AccountFigure> | undefined {
  if (!Array.isArray(value)) return undefined;
  const accounts = new Map<string, AccountFigure>();
  for (const account of value as readonly unknown[]) {
    if (
      !isRecord(account) ||
      typeof account['account'] !== 'string' ||
      typeof account['name'] !== 'string' ||
      typeof account['balance'] !== 'number'
    ) {
      return undefined;
    }
    accounts.set(account['account'], { name: account['name'], balance: account['balance'] });
  }
  return accounts;
}

function figuresOf(seedUsers: readonly unknown[]): Figures | undefined {
  const figures = new Map<string, SeedUserFigures>();
  for (const seedUser of seedUsers) {
    if (!isRecord(seedUser) || typeof seedUser['seedUser'] !== 'string') return undefined;
    const accounts = accountsOf(seedUser['accounts']);
    const onReferenceDate = dayOf(seedUser['netWorthOnReferenceDate']);
    const latest = seedUser['netWorthOnLatestDay'];
    const onLatestDay = latest === null ? null : dayOf(latest);
    if (accounts === undefined || onReferenceDate === undefined || onLatestDay === undefined) return undefined;
    figures.set(seedUser['seedUser'], { accounts, onReferenceDate, onLatestDay });
  }
  return figures;
}

type Parsed = { readonly version: unknown; readonly figures: Figures } | string;

function parse(side: 'base' | 'head', summary: string): Parsed {
  let parsed: unknown;
  try {
    parsed = JSON.parse(summary);
  } catch {
    return `The ${side} summary of the books is not JSON.`;
  }
  if (!isRecord(parsed)) return `The ${side} summary ${SHAPE}`;
  const version = parsed['formatVersion'];
  if (version !== KNOWN_FORMAT_VERSION) {
    return `The ${side} summary has format version ${version === undefined ? 'none' : JSON.stringify(version)}, and this check reads only ${String(KNOWN_FORMAT_VERSION)}.`;
  }
  const seedUsers = parsed['seedUsers'];
  const figures = Array.isArray(seedUsers) ? figuresOf(seedUsers as readonly unknown[]) : undefined;
  return figures === undefined ? `The ${side} summary ${SHAPE}` : { version, figures };
}

const describeDay = (figure: Day | null): string =>
  figure === null ? 'absent' : `${String(figure.amount)} on ${figure.day}`;

const sameDay = (before: Day | null, after: Day | null): boolean =>
  before === null || after === null
    ? before === after
    : before.day === after.day && before.amount === after.amount;

function differencesOf(seedUser: string, before: SeedUserFigures, after: SeedUserFigures): readonly string[] {
  const found: string[] = [];
  const ids = [...new Set([...before.accounts.keys(), ...after.accounts.keys()])].toSorted();
  for (const id of ids) {
    const was = before.accounts.get(id);
    const is = after.accounts.get(id);
    if (was?.balance !== is?.balance) {
      found.push(
        `Seed User ${seedUser}, Account ${(was ?? is)?.name ?? ''} (${id}): balance before ${was === undefined ? 'absent' : String(was.balance)}, after ${is === undefined ? 'absent' : String(is.balance)}`,
      );
    }
  }
  if (!sameDay(before.onReferenceDate, after.onReferenceDate)) {
    found.push(
      `Seed User ${seedUser}, Net worth on the reference date: before ${describeDay(before.onReferenceDate)}, after ${describeDay(after.onReferenceDate)}`,
    );
  }
  if (!sameDay(before.onLatestDay, after.onLatestDay)) {
    found.push(
      `Seed User ${seedUser}, Net worth on the latest day of an Entry: before ${describeDay(before.onLatestDay)}, after ${describeDay(after.onLatestDay)}`,
    );
  }
  return found;
}

function seedUserDifferences(before: Figures, after: Figures): readonly string[] {
  const names = [...new Set([...before.keys(), ...after.keys()])].toSorted();
  return names.flatMap((name) => {
    const was = before.get(name);
    const is = after.get(name);
    if (was === undefined) return [`Seed User ${name}: absent before, present after`];
    if (is === undefined) return [`Seed User ${name}: present before, absent after`];
    return differencesOf(name, was, is);
  });
}

export type BalancesComparison = {
  readonly skipped: boolean;
  readonly judgement: Judgement;
};

export const SKIPPED_NOTE =
  'Account balances and Net worth were not compared: the base commit has no db:summarize.';

export function compareBalances(
  base: string | undefined,
  head: string,
  declaredBy: readonly string[],
): BalancesComparison {
  const none: Judgement = { problems: [], covered: [], unused: [] };
  if (base === undefined) return { skipped: true, judgement: none };
  const before = parse('base', base);
  const after = parse('head', head);
  const unreadable = [before, after].filter((each): each is string => typeof each === 'string');
  if (typeof before === 'string' || typeof after === 'string') {
    return { skipped: false, judgement: { ...none, problems: unreadable } };
  }
  const differences = seedUserDifferences(before.figures, after.figures);
  if (differences.length === 0) {
    return {
      skipped: false,
      judgement: { ...none, unused: declaredBy.map((tag) => `${tag} declares changesBalances, which did not happen`) },
    };
  }
  return declaredBy.length === 0
    ? { skipped: false, judgement: { ...none, problems: differences } }
    : {
        skipped: false,
        judgement: { ...none, covered: differences.map((line) => `${line} (declared by ${declaredBy.join(', ')})`) },
      };
}
