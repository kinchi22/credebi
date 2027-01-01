import { total } from './edge-catalog';
import { type OwnCase, type SharedCase } from './edge-spec';


export const ACTIVE_PERIOD_BOUNDARIES: SharedCase = {
  id: 'active-period-boundaries',
  purpose:
    'Accounts whose Active period runs from 10 to 20 June 2024, inclusive, used on both of those days and shown on neither side of them.',
  build: ({ book, text, common: { wallet } }) => {
    const period = { from: '2024-06-10', until: '2024-06-20' };
    const deposit = book.account('asset', text('deposit'), period);
    const trial = book.account('expense', text('trialSpending'), period);
    book.move('2024-06-10', text('depositOpened'), deposit, book.equity, 500);
    book.move('2024-06-15', text('trialBill'), trial, wallet, 40);
    book.move('2024-06-20', text('trialLastBill'), trial, wallet, 25);
    book.move('2024-06-20', text('depositClosed'), wallet, deposit, 500);
    return [
      { kind: 'balances', on: '2024-06-09', absent: [deposit] },
      { kind: 'balances', on: '2024-06-10', accounts: [total(deposit, 500)] },
      { kind: 'balances', on: '2024-06-19', accounts: [total(deposit, 500)] },
      { kind: 'balances', on: '2024-06-20', accounts: [total(deposit, 0)] },
      { kind: 'balances', on: '2024-06-21', absent: [deposit] },
      { kind: 'income', from: '2024-06-01', to: '2024-06-09', absent: [trial] },
      { kind: 'income', from: '2024-06-10', to: '2024-06-20', accounts: [total(trial, 65)] },
      { kind: 'income', from: '2024-06-20', to: '2024-06-20', accounts: [total(trial, 25)] },
      { kind: 'income', from: '2024-06-21', to: '2024-06-30', absent: [trial] },
    ];
  },
};

export const EMPTY_GROUPS_AND_UNGROUPED: SharedCase = {
  id: 'empty-groups-and-ungrouped',
  purpose:
    'Account groups that hold no Account, one that holds one, and Accounts that sit in no group: a statement shows no empty group and lists an ungrouped Account on its own.',
  build: ({ book, text }) => {
    const emptyExpenses = book.group('expense', text('emptyExpenseGroup'));
    const emptyAssets = book.group('asset', text('emptyAssetGroup'));
    const filled = book.group('expense', text('filledGroup'));
    const grouped = book.account('expense', text('groupedSpending'), { group: filled });
    const loose = book.account('expense', text('looseSpending'));
    const asset = book.account('asset', text('looseAsset'));
    book.move('2025-06-01', text('fundedLoose'), asset, book.equity, 100);
    book.move('2025-06-05', text('groupedBill'), grouped, asset, 20);
    book.move('2025-06-06', text('looseBill'), loose, asset, 10);
    return [
      {
        kind: 'income',
        from: '2025-06-01',
        to: '2025-06-30',
        accounts: [total(grouped, 20), total(loose, 10)],
        groups: [total(filled, 20)],
        absent: [emptyExpenses],
        ungrouped: [loose],
      },
      { kind: 'balances', on: '2025-06-30', accounts: [total(asset, 70)], absent: [emptyAssets] },
    ];
  },
};

export const ZERO_AND_NEGATIVE_BALANCES: SharedCase = {
  id: 'zero-and-negative-balances',
  purpose: 'An asset spent down to exactly zero, an asset overdrawn, and a liability paid beyond what it held.',
  build: ({ book, text, common: { spending } }) => {
    const zero = book.account('asset', text('zeroAccount'));
    const overdrawn = book.account('asset', text('overdrawnAccount'));
    const overpaid = book.account('liability', text('overpaidCard'));
    book.move('2024-10-05', text('zeroFunded'), zero, book.equity, 100);
    book.move('2024-10-06', text('zeroSpent'), spending, zero, 100);
    book.move('2024-10-07', text('overdraft'), spending, overdrawn, 80);
    book.move('2024-10-08', text('overpay'), overpaid, overdrawn, 30);
    return [
      { kind: 'balances', on: '2024-10-05', accounts: [total(zero, 100), total(overdrawn, 0)] },
      {
        kind: 'balances',
        on: '2024-10-31',
        accounts: [total(zero, 0), total(overdrawn, -110), total(overpaid, -30)],
      },
      { kind: 'income', from: '2024-10-01', to: '2024-10-31', accounts: [total(spending, 180)], expense: 180 },
    ];
  },
};

export const ZERO_DENOMINATOR: SharedCase = {
  id: 'zero-denominator',
  purpose: 'A month of spending and no income: every revenue Share is undefined because total revenue is zero.',
  build: ({ book, text, common: { wallet, income, spending } }) => {
    book.move('2024-11-12', text('spendOnly'), spending, wallet, 40);
    return [
      {
        kind: 'income',
        from: '2024-11-01',
        to: '2024-11-30',
        accounts: [total(spending, 40), total(income, 0)],
        revenue: 0,
        expense: 40,
        netIncome: -40,
        shares: [{ of: income, share: undefined }, { of: spending, share: 100 }],
      },
    ];
  },
};

export const SHARES_BEYOND_RANGE: SharedCase = {
  id: 'shares-beyond-range',
  purpose:
    'Shares over 100% and below 0%: an Account whose total is larger than its type and one whose total is negative, in revenue and in expense.',
  build: ({ book, text, common: { wallet } }) => {
    const over = book.account('revenue', text('overIncome'));
    const below = book.account('revenue', text('belowIncome'));
    const overSpending = book.account('expense', text('overSpending'));
    const belowSpending = book.account('expense', text('belowSpending'));
    const day = '2025-04-10';
    book.move(day, text('overIncomeEntry'), wallet, over, 150);
    book.move(day, text('belowIncomeEntry'), below, wallet, 50);
    book.move(day, text('overSpendingEntry'), overSpending, wallet, 30);
    book.move(day, text('belowSpendingEntry'), wallet, belowSpending, 10);
    return [
      {
        kind: 'income',
        from: '2025-04-01',
        to: '2025-04-30',
        accounts: [total(over, 150), total(below, -50), total(overSpending, 30), total(belowSpending, -10)],
        revenue: 100,
        expense: 20,
        netIncome: 80,
        shares: [{ of: over, share: 150 }, { of: below, share: -50 }, { of: overSpending, share: 150 }, { of: belowSpending, share: -50 }],
      },
    ];
  },
};

export const FIXED_AND_VARIABLE: SharedCase = {
  id: 'fixed-and-variable',
  purpose:
    'An Account group holding a fixed and a variable Account, and a fixed Account outside it, where a refund larger than the fixed spending takes the fixed total below zero.',
  build: ({ book, text, common: { wallet } }) => {
    const group = book.group('expense', text('splitGroup'));
    const rent = book.account('expense', text('fixedSpending'), { group, fixed: true });
    const meals = book.account('expense', text('variableSpending'), { group });
    const insurance = book.account('expense', text('looseFixedSpending'), { fixed: true });
    book.move('2026-01-03', text('fixedBill'), rent, wallet, 40);
    book.move('2026-01-09', text('variableBill'), meals, wallet, 90);
    book.move('2026-01-11', text('looseFixedBill'), insurance, wallet, 30);
    book.move('2026-01-20', text('looseFixedRefund'), wallet, insurance, 100);
    return [
      {
        kind: 'income',
        from: '2026-01-01',
        to: '2026-01-31',
        accounts: [total(rent, 40), total(meals, 90), total(insurance, -70)],
        groups: [total(group, 130)],
        ungrouped: [insurance],
        expense: 60,
        fixedExpense: -30,
        variableExpense: 90,
      },
    ];
  },
};

export const LARGE_AMOUNTS: OwnCase = {
  id: 'large-amounts',
  part: 'large-amounts',
  purpose:
    'Amounts near the largest an Entry line can hold, and the smallest one unit. Held in a Seed User of its own, because a balance this large stays in every total after its day.',
  build: ({ book, text }) => {
    const vault = book.account('asset', text('vault'));
    const windfall = book.account('revenue', text('windfall'));
    const spending = book.account('expense', text('smallSpending'));
    book.move('2025-09-01', text('windfallFirst'), vault, windfall, 4_000_000_000_000_000);
    book.move('2025-09-02', text('windfallSecond'), vault, windfall, 4_000_000_000_000_000);
    book.move('2025-09-03', text('smallest'), spending, vault, 1);
    return [
      { kind: 'balances', on: '2025-09-30', accounts: [total(vault, 7_999_999_999_999_999)] },
      {
        kind: 'income',
        from: '2025-09-01',
        to: '2025-09-30',
        accounts: [total(windfall, 8_000_000_000_000_000), total(spending, 1)],
        revenue: 8_000_000_000_000_000,
        expense: 1,
        netIncome: 7_999_999_999_999_999,
        shares: [{ of: windfall, share: 100 }],
      },
      {
        kind: 'trend',
        from: '2025-09',
        to: '2025-09',
        count: 1,
        months: {
          '2025-09': { assets: 7_999_999_999_999_999, liabilities: 0, netWorth: 7_999_999_999_999_999 },
        },
      },
    ];
  },
};

export const SPARSE_TIME_SERIES: OwnCase = {
  id: 'sparse-time-series',
  part: 'sparse-time-series',
  purpose:
    'Four Entries over four years, so most months of a trend move nothing and the Net worth carries over unchanged. Held in a Seed User of its own, because a trend sums every Account.',
  build: ({ book, text }) => {
    const reserve = book.account('asset', text('reserve'));
    const loan = book.account('liability', text('loan'));
    const spending = book.account('expense', text('rareSpending'));
    book.move('2020-01-15', text('reserveFunded'), reserve, book.equity, 1000);
    book.move('2021-03-31', text('loanTaken'), reserve, loan, 200);
    book.move('2023-12-31', text('loanRepaid'), loan, reserve, 200);
    book.move('2024-02-29', text('reserveSpent'), spending, reserve, 300);
    return [
      {
        kind: 'trend',
        from: '2019-12',
        to: '2024-04',
        count: 53,
        months: {
          '2019-12': { assets: 0, liabilities: 0, netWorth: 0 },
          '2020-01': { assets: 1000, liabilities: 0, netWorth: 1000 },
          '2021-02': { assets: 1000, liabilities: 0, netWorth: 1000 },
          '2021-03': { assets: 1200, liabilities: 200, netWorth: 1000 },
          '2023-11': { assets: 1200, liabilities: 200, netWorth: 1000 },
          '2023-12': { assets: 1000, liabilities: 0, netWorth: 1000 },
          '2024-01': { assets: 1000, liabilities: 0, netWorth: 1000 },
          '2024-02': { assets: 700, liabilities: 0, netWorth: 700 },
          '2024-04': { assets: 700, liabilities: 0, netWorth: 700 },
        },
      },
      { kind: 'balances', on: '2024-02-28', accounts: [total(reserve, 1000)] },
      { kind: 'balances', on: '2024-02-29', accounts: [total(reserve, 700)] },
    ];
  },
};

export const SCALE_BREAK: OwnCase = {
  id: 'scale-break',
  part: 'scale-break',
  purpose:
    'One asset far larger than four others, alone in an Account group, the largest of those four far larger than the rest, and two liabilities far larger than three others, so a Scale break shows in both sections. Held in a Seed User of its own, because another balance could change where a section breaks or what it is scaled to.',
  build: ({ book, text }) => {
    const property = book.group('asset', text('breakGroup'));
    const home = book.account('asset', text('breakHome'), { group: property });
    const deposit = book.account('asset', text('breakDeposit'));
    const rainyDay = book.account('asset', text('breakRainyDay'));
    const travel = book.account('asset', text('breakTravel'));
    const jar = book.account('asset', text('breakJar'));
    const mortgage = book.account('liability', text('breakMortgage'));
    const tenant = book.account('liability', text('breakTenantDeposit'));
    const card = book.account('liability', text('breakCard'));
    const instalments = book.account('liability', text('breakInstalments'));
    const friend = book.account('liability', text('breakFriendLoan'));
    const assets = [
      [home, 835_000],
      [deposit, 90_000],
      [rainyDay, 15_000],
      [travel, 12_000],
      [jar, 9_000],
    ] as const;
    const liabilities = [
      [mortgage, 500_000],
      [tenant, 300_000],
      [card, 9_000],
      [instalments, 5_000],
      [friend, 2_000],
    ] as const;
    const day = '2025-03-01';
    for (const [account, amount] of assets) {
      book.move(day, text('breakOpening'), account, book.equity, amount);
    }
    for (const [account, amount] of liabilities) {
      book.move(day, text('breakOpening'), book.equity, account, amount);
    }
    return [
      {
        kind: 'balances',
        on: '2025-03-31',
        accounts: [...assets, ...liabilities].map(([account, amount]) => total(account, amount)),
        groups: [total(property, 835_000)],
      },
    ];
  },
};
