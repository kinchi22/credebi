import {
  type AccountGroupId,
  type AccountType,
  type DomainError,
  type Language,
  type Result,
  domainError,
  err,
  ok,
} from '@repo/contracts';
import {
  addedAccount,
  addedGroup,
  startingNodes,
  type Account,
  type AccountGroup,
  type Chart,
  type StartingAccountNode,
} from '@repo/core/accounts';
import { daysAfter, monthsAfter } from '@repo/core/entries';
import { completeRecord } from './chart';
import { CAR_MONTH } from './dense-schedule';
import { withFixedSalary } from './fixed-salary';
import { type LogicalIds } from './logical-ids';
import { startingChartCopy } from './starting-copy';
import { VOCABULARY } from './vocabulary';
import {
  DENSE_ACCOUNTS,
  DENSE_GROUPS,
  SPEND_KINDS,
  type DenseAccountKey,
  type DenseGroupKey,
  type SpendKind,
} from './vocabulary-types';

export const STARTING_ACCOUNT_COUNT = 8;
export const MIN_ACCOUNTS = STARTING_ACCOUNT_COUNT + DENSE_ACCOUNTS.length + SPEND_KINDS.length;

const GROUP_TYPES: Readonly<Record<DenseGroupKey, AccountType>> = {
  savings: 'asset',
  investments: 'asset',
  property: 'asset',
  loans: 'liability',
  bills: 'expense',
  lifestyle: 'expense',
};

type Placement = {
  readonly key: DenseAccountKey;
  readonly accountType: AccountType;
  readonly group: DenseGroupKey | null;
  readonly fromMonth?: number;
  readonly fixed?: true;
};

const PLACEMENTS: readonly Placement[] = [
  { key: 'savings', accountType: 'asset', group: 'savings' },
  { key: 'emergencyFund', accountType: 'asset', group: 'savings' },
  { key: 'brokerage', accountType: 'asset', group: 'investments' },
  { key: 'indexFunds', accountType: 'asset', group: 'investments' },
  { key: 'retirement', accountType: 'asset', group: 'investments' },
  { key: 'home', accountType: 'asset', group: 'property' },
  { key: 'car', accountType: 'asset', group: 'property', fromMonth: CAR_MONTH },
  { key: 'mortgage', accountType: 'liability', group: 'loans' },
  { key: 'carLoan', accountType: 'liability', group: 'loans', fromMonth: CAR_MONTH },
  { key: 'studentLoan', accountType: 'liability', group: 'loans' },
  { key: 'unrealized', accountType: 'revenue', group: null },
  { key: 'dividendIncome', accountType: 'revenue', group: null },
  { key: 'interestIncome', accountType: 'revenue', group: null },
  { key: 'bonus', accountType: 'revenue', group: null },
  { key: 'mortgageInterest', accountType: 'expense', group: 'bills', fixed: true },
  { key: 'carLoanInterest', accountType: 'expense', group: 'bills', fromMonth: CAR_MONTH, fixed: true },
  { key: 'studentLoanInterest', accountType: 'expense', group: 'bills', fixed: true },
  { key: 'propertyTax', accountType: 'expense', group: 'bills' },
  { key: 'utilities', accountType: 'expense', group: 'bills' },
  { key: 'internet', accountType: 'expense', group: 'bills', fixed: true },
  { key: 'phone', accountType: 'expense', group: 'bills', fixed: true },
  { key: 'insurance', accountType: 'expense', group: 'bills', fixed: true },
  { key: 'maintenance', accountType: 'expense', group: 'bills' },
];

const UNGROUPED_EVERY = 7;
const LATE_EVERY = 5;
const CLOSED_EVERY = 9;
const LATE_SHARE = 0.35;
const CLOSED_SHARE = 0.75;
const CLOSED_DAY = 15;

export type DenseChart = {
  readonly starting: Chart;
  readonly added: Chart;
  readonly accounts: readonly Account[];
  readonly account: Readonly<Record<StartingAccountNode | DenseAccountKey, Account>>;
  readonly fillers: Readonly<Record<SpendKind, Fillers>>;
};

export type Fillers = readonly [Account, ...Account[]];

export type DenseShape = {
  readonly months: number;
  readonly accounts: number;
};

export function buildDenseChart(
  startsOn: string,
  language: Language,
  ids: LogicalIds,
  { months, accounts }: DenseShape,
): Result<DenseChart, DomainError> {
  const vocabulary = VOCABULARY[language].dense;
  const nodes = withFixedSalary(startingNodes(startsOn, startingChartCopy(language), ids));
  const starting = nodes.chart;
  let chart: Chart = starting;

  const added = new Map<DenseGroupKey, AccountGroup>();
  for (const key of DENSE_GROUPS) {
    const group = addedGroup(
      chart,
      GROUP_TYPES[key],
      { name: vocabulary.groups[key], description: '' },
      ids.newAccountGroupId(),
    );
    if (!group.ok) {
      return group;
    }
    added.set(key, group.value);
    chart = { ...chart, groups: [...chart.groups, group.value] };
  }
  const groups = completeRecord(DENSE_GROUPS, added);
  if (!groups.ok) {
    return groups;
  }

  const place = (
    accountType: AccountType,
    name: string,
    groupId: AccountGroupId | null,
    from: number,
    until: number | undefined,
    fixed: boolean,
  ): Result<Account, DomainError> => {
    const account = addedAccount(
      chart,
      accountType,
      {
        name,
        description: '',
        groupId,
        activeFrom: monthsAfter(startsOn, from),
        activeUntil: until === undefined ? null : daysAfter(monthsAfter(startsOn, until), CLOSED_DAY - 1),
        fixed,
      },
      ids.newAccountId(),
    );
    if (account.ok) {
      chart = { ...chart, accounts: [...chart.accounts, account.value] };
    }
    return account;
  };

  const placed = new Map<DenseAccountKey, Account>();
  for (const placement of PLACEMENTS) {
    const account = place(
      placement.accountType,
      vocabulary.accounts[placement.key],
      placement.group === null ? null : groups.value[placement.group].id,
      placement.fromMonth ?? 0,
      undefined,
      placement.fixed ?? false,
    );
    if (!account.ok) {
      return account;
    }
    placed.set(placement.key, account.value);
  }

  const lifestyle = groups.value.lifestyle.id;
  const filled = new Map<SpendKind, Account[]>(SPEND_KINDS.map((kind) => [kind, []]));
  const fillerCount = accounts - STARTING_ACCOUNT_COUNT - DENSE_ACCOUNTS.length;
  for (let index = 0; index < fillerCount; index += 1) {
    const kind = SPEND_KINDS[index % SPEND_KINDS.length];
    const bucket = kind === undefined ? undefined : filled.get(kind);
    if (kind === undefined || bucket === undefined) {
      return err(domainError('INVALID_INPUT', 'The chart has no spending kind to name an Account after.'));
    }
    const variant = index >= SPEND_KINDS.length;
    const account = place(
      'expense',
      `${vocabulary.labels[kind]} ${String(Math.floor(index / SPEND_KINDS.length) + 1)}`,
      index % UNGROUPED_EVERY === UNGROUPED_EVERY - 1 ? null : lifestyle,
      variant && index % LATE_EVERY === LATE_EVERY - 1 ? Math.floor(months * LATE_SHARE) : 0,
      variant && index % CLOSED_EVERY === CLOSED_EVERY - 1 ? Math.floor(months * CLOSED_SHARE) : undefined,
      false,
    );
    if (!account.ok) {
      return account;
    }
    bucket.push(account.value);
  }

  const named = completeRecord(DENSE_ACCOUNTS, placed);
  if (!named.ok) {
    return named;
  }
  const nonEmpty = new Map<SpendKind, Fillers>();
  for (const [kind, bucket] of filled) {
    const [head, ...tail] = bucket;
    if (head === undefined) {
      return err(domainError('INVALID_INPUT', `The chart has no Account to spend ${kind} on.`));
    }
    nonEmpty.set(kind, [head, ...tail]);
  }
  const fillers = completeRecord(SPEND_KINDS, nonEmpty);
  if (!fillers.ok) {
    return fillers;
  }
  return ok({
    starting,
    added: {
      groups: chart.groups.filter(({ id }) => !starting.groups.some((group) => group.id === id)),
      accounts: chart.accounts.filter(({ id }) => !starting.accounts.some((each) => each.id === id)),
    },
    accounts: chart.accounts,
    account: { ...nodes.accounts, ...named.value },
    fillers: fillers.value,
  });
}
