import {
  domainError,
  err,
  ok,
  type AccountType,
  type DomainError,
  type Language,
  type Result,
} from '@repo/contracts';
import {
  addedAccount,
  addedGroup,
  startingNodes,
  type Account,
  type AccountGroup,
  type Chart,
  type StartingGroupNode,
} from '@repo/core/accounts';
import { daysAfter, monthsAfter } from '@repo/core/entries';
import { type LogicalIds } from './logical-ids';
import { startingChartCopy } from './starting-copy';
import { VOCABULARY } from './vocabulary';
import {
  ADDED_ACCOUNTS,
  ADDED_GROUPS,
  type AddedAccountKey,
  type AddedGroupKey,
} from './vocabulary-types';

type StartingKey =
  | 'cash'
  | 'bank'
  | 'creditCard'
  | 'openingEquity'
  | 'salary'
  | 'groceries'
  | 'transit'
  | 'household';

export type AccountKey = StartingKey | AddedAccountKey;

type Placement = {
  readonly key: AddedAccountKey;
  readonly accountType: AccountType;
  readonly group: AddedGroupKey | StartingGroupNode | null;
  readonly fromMonth: number;
  readonly until?: { readonly month: number; readonly day: number };
};

const GROUP_TYPES: Readonly<Record<AddedGroupKey, AccountType>> = {
  savings: 'asset',
  prepaid: 'asset',
  housing: 'expense',
  lifestyle: 'expense',
  health: 'expense',
};

const PLACEMENTS: readonly Placement[] = [
  { key: 'savings', accountType: 'asset', group: 'savings', fromMonth: 0 },
  { key: 'emergencyFund', accountType: 'asset', group: 'savings', fromMonth: 0 },
  { key: 'travelFund', accountType: 'asset', group: 'savings', fromMonth: 4 },
  { key: 'transitCard', accountType: 'asset', group: 'prepaid', fromMonth: 0 },
  { key: 'mobileWallet', accountType: 'asset', group: 'prepaid', fromMonth: 0 },
  { key: 'rewardsCard', accountType: 'liability', group: null, fromMonth: 8 },
  { key: 'storeCard', accountType: 'liability', group: null, fromMonth: 0, until: { month: 12, day: 15 } },
  {
    key: 'phoneInstallment',
    accountType: 'liability',
    group: null,
    fromMonth: 10,
    until: { month: 22, day: 20 },
  },
  { key: 'bonus', accountType: 'revenue', group: null, fromMonth: 0 },
  { key: 'interestIncome', accountType: 'revenue', group: null, fromMonth: 0 },
  { key: 'freelanceIncome', accountType: 'revenue', group: null, fromMonth: 0 },
  { key: 'diningOut', accountType: 'expense', group: 'livingExpenses', fromMonth: 0 },
  { key: 'cafe', accountType: 'expense', group: 'livingExpenses', fromMonth: 0 },
  { key: 'rent', accountType: 'expense', group: 'housing', fromMonth: 0 },
  { key: 'utilities', accountType: 'expense', group: 'housing', fromMonth: 0 },
  { key: 'phone', accountType: 'expense', group: 'housing', fromMonth: 0 },
  { key: 'internet', accountType: 'expense', group: 'housing', fromMonth: 0 },
  { key: 'clothing', accountType: 'expense', group: 'lifestyle', fromMonth: 0 },
  { key: 'entertainment', accountType: 'expense', group: 'lifestyle', fromMonth: 0 },
  { key: 'subscriptions', accountType: 'expense', group: 'lifestyle', fromMonth: 0 },
  { key: 'gifts', accountType: 'expense', group: 'lifestyle', fromMonth: 0 },
  { key: 'travel', accountType: 'expense', group: 'lifestyle', fromMonth: 0 },
  { key: 'medical', accountType: 'expense', group: 'health', fromMonth: 0 },
  { key: 'insurance', accountType: 'expense', group: 'health', fromMonth: 0 },
  { key: 'payrollDeductions', accountType: 'expense', group: 'health', fromMonth: 0 },
  { key: 'taxi', accountType: 'expense', group: null, fromMonth: 0 },
  { key: 'bankFees', accountType: 'expense', group: null, fromMonth: 0 },
];

export type TypicalChart = {
  readonly starting: Chart;
  readonly added: Chart;
  readonly accounts: readonly Account[];
  readonly account: Readonly<Record<AccountKey, Account>>;
};

const monthDay = (startsOn: string, month: number, day: number): string =>
  daysAfter(monthsAfter(startsOn, month), day - 1);

function completeRecord<Key extends string, Value>(
  keys: readonly Key[],
  found: ReadonlyMap<Key, Value>,
): Result<Record<Key, Value>, DomainError> {
  const missing = keys.filter((key) => !found.has(key));
  return missing.length > 0
    ? err(domainError('INVALID_INPUT', `The chart lacks ${missing.join(', ')}.`))
    : ok(Object.fromEntries(found) as Record<Key, Value>);
}

export function buildTypicalChart(
  startsOn: string,
  language: Language,
  ids: LogicalIds,
): Result<TypicalChart, DomainError> {
  const vocabulary = VOCABULARY[language];
  const nodes = startingNodes(startsOn, startingChartCopy(language), ids);
  const starting: Chart = {
    accounts: Object.values(nodes.accounts),
    groups: Object.values(nodes.groups),
  };
  const startingAccounts: Record<StartingKey, Account> = {
    cash: nodes.accounts.cash,
    bank: nodes.accounts.bankDeposits,
    creditCard: nodes.accounts.creditCardPayable,
    openingEquity: nodes.accounts.openingBalanceEquity,
    salary: nodes.accounts.salary,
    groceries: nodes.accounts.food,
    transit: nodes.accounts.transportation,
    household: nodes.accounts.otherLivingExpenses,
  };

  let chart: Chart = starting;
  const groups = new Map<AddedGroupKey | StartingGroupNode, AccountGroup>([
    ['cashAndDeposits', nodes.groups.cashAndDeposits],
    ['livingExpenses', nodes.groups.livingExpenses],
  ]);
  for (const key of ADDED_GROUPS) {
    const group = addedGroup(
      chart,
      GROUP_TYPES[key],
      { name: vocabulary.groups[key], description: '' },
      ids.newAccountGroupId(),
    );
    if (!group.ok) {
      return group;
    }
    groups.set(key, group.value);
    chart = { ...chart, groups: [...chart.groups, group.value] };
  }

  const placed = new Map<AddedAccountKey, Account>();
  for (const placement of PLACEMENTS) {
    const group = placement.group === null ? undefined : groups.get(placement.group);
    if (placement.group !== null && group === undefined) {
      return err(domainError('INVALID_INPUT', `The chart lacks the Account group ${placement.group}.`));
    }
    const account = addedAccount(
      chart,
      placement.accountType,
      {
        name: vocabulary.accounts[placement.key],
        description: '',
        groupId: group?.id ?? null,
        activeFrom: monthsAfter(startsOn, placement.fromMonth),
        activeUntil:
          placement.until === undefined
            ? null
            : monthDay(startsOn, placement.until.month, placement.until.day),
      },
      ids.newAccountId(),
    );
    if (!account.ok) {
      return account;
    }
    placed.set(placement.key, account.value);
    chart = { ...chart, accounts: [...chart.accounts, account.value] };
  }
  const added = completeRecord(ADDED_ACCOUNTS, placed);
  if (!added.ok) {
    return added;
  }

  return ok({
    starting,
    added: {
      groups: chart.groups.filter(({ id }) => !starting.groups.some((group) => group.id === id)),
      accounts: chart.accounts.filter(({ id }) => !starting.accounts.some((each) => each.id === id)),
    },
    accounts: chart.accounts,
    account: { ...startingAccounts, ...added.value },
  });
}
