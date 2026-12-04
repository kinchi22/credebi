import {
  ok,
  type AccountGroupId,
  type AccountType,
  type DomainError,
  type Language,
  type Result,
} from '@repo/contracts';
import {
  addedAccount,
  addedGroup,
  startingChart,
  type Account,
  type AccountGroup,
  type Chart,
  type StartingChartCopy,
} from '@repo/core/accounts';
import { calendarDay, monthOf, yearOf } from '@repo/core/entries';
import { type LogicalIds } from './logical-ids';
import { startingChartCopy } from './starting-copy';
import { VOCABULARY } from './vocabulary';
import { type AddedAccountKey, type AddedGroupKey } from './vocabulary-types';

const STARTING_KEYS = {
  cash: 'cash',
  bank: 'bankDeposits',
  creditCard: 'creditCardPayable',
  openingEquity: 'openingBalanceEquity',
  salary: 'salary',
  groceries: 'food',
  transit: 'transportation',
  household: 'otherLivingExpenses',
} as const satisfies Record<string, keyof StartingChartCopy>;

type StartingKey = keyof typeof STARTING_KEYS;

export type AccountKey = StartingKey | AddedAccountKey;

type StartingGroup = 'cashAndDeposits' | 'livingExpenses';

type Placement = {
  readonly key: AddedAccountKey;
  readonly accountType: AccountType;
  readonly group: AddedGroupKey | StartingGroup | null;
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

export const monthStart = (startsOn: string, month: number): string =>
  calendarDay(yearOf(startsOn), monthOf(startsOn) - 1 + month, 1);

const monthDay = (startsOn: string, month: number, day: number): string =>
  calendarDay(yearOf(startsOn), monthOf(startsOn) - 1 + month, day);

export function buildTypicalChart(
  startsOn: string,
  language: Language,
  ids: LogicalIds,
): Result<TypicalChart, DomainError> {
  const copy = startingChartCopy(language);
  const vocabulary = VOCABULARY[language];
  const starting = startingChart(startsOn, copy, ids);

  let chart: Chart = starting;
  const groups = new Map<AddedGroupKey | StartingGroup, AccountGroup>([
    ...startingGroups(starting, copy),
  ]);
  for (const [key, accountType] of Object.entries(GROUP_TYPES) as [AddedGroupKey, AccountType][]) {
    const group = addedGroup(
      chart,
      accountType,
      { name: vocabulary.groups[key], description: '' },
      ids.newAccountGroupId(),
    );
    if (!group.ok) {
      return group;
    }
    groups.set(key, group.value);
    chart = { ...chart, groups: [...chart.groups, group.value] };
  }

  const byKey = new Map<AccountKey, Account>(
    (Object.entries(STARTING_KEYS) as [StartingKey, keyof StartingChartCopy][]).flatMap(
      ([key, node]) => {
        const found = starting.accounts.find(({ name }) => name === copy[node].name);
        return found === undefined ? [] : [[key, found] as const];
      },
    ),
  );
  for (const placement of PLACEMENTS) {
    const groupId: AccountGroupId | null =
      placement.group === null ? null : (groups.get(placement.group)?.id ?? null);
    const account = addedAccount(
      chart,
      placement.accountType,
      {
        name: vocabulary.accounts[placement.key],
        description: '',
        groupId,
        activeFrom: monthStart(startsOn, placement.fromMonth),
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
    byKey.set(placement.key, account.value);
    chart = { ...chart, accounts: [...chart.accounts, account.value] };
  }

  const account = Object.fromEntries(byKey) as Record<AccountKey, Account>;
  return ok({
    starting,
    added: {
      groups: chart.groups.filter(({ id }) => !starting.groups.some((group) => group.id === id)),
      accounts: chart.accounts.filter(({ id }) => !starting.accounts.some((each) => each.id === id)),
    },
    accounts: chart.accounts,
    account,
  });
}

function startingGroups(
  starting: Chart,
  copy: StartingChartCopy,
): readonly (readonly [StartingGroup, AccountGroup])[] {
  return (['cashAndDeposits', 'livingExpenses'] as const).flatMap((node) => {
    const found = starting.groups.find(({ name }) => name === copy[node].name);
    return found === undefined ? [] : [[node, found] as const];
  });
}
