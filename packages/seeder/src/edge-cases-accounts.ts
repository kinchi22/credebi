import { type OwnCase, type SharedCase } from './edge-spec';

const BIGGEST = 4_000_000_000_000_000;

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
      { kind: 'balances', on: '2024-06-09', absent: [deposit.name] },
      { kind: 'balances', on: '2024-06-10', accounts: { [deposit.name]: 500 } },
      { kind: 'balances', on: '2024-06-19', accounts: { [deposit.name]: 500 } },
      { kind: 'balances', on: '2024-06-20', accounts: { [deposit.name]: 0 } },
      { kind: 'balances', on: '2024-06-21', absent: [deposit.name] },
      { kind: 'income', from: '2024-06-01', to: '2024-06-09', absent: [trial.name] },
      { kind: 'income', from: '2024-06-10', to: '2024-06-20', accounts: { [trial.name]: 65 } },
      { kind: 'income', from: '2024-06-20', to: '2024-06-20', accounts: { [trial.name]: 25 } },
      { kind: 'income', from: '2024-06-21', to: '2024-06-30', absent: [trial.name] },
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
        accounts: { [grouped.name]: 20, [loose.name]: 10 },
        groups: { [filled.name]: 20 },
        absent: [emptyExpenses.name],
        ungrouped: [loose.name],
      },
      { kind: 'balances', on: '2025-06-30', accounts: { [asset.name]: 70 }, absent: [emptyAssets.name] },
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
      { kind: 'balances', on: '2024-10-05', accounts: { [zero.name]: 100, [overdrawn.name]: 0 } },
      {
        kind: 'balances',
        on: '2024-10-31',
        accounts: { [zero.name]: 0, [overdrawn.name]: -110, [overpaid.name]: -30 },
      },
      { kind: 'income', from: '2024-10-01', to: '2024-10-31', accounts: { [spending.name]: 180 }, expense: 180 },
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
        accounts: { [spending.name]: 40, [income.name]: 0 },
        revenue: 0,
        expense: 40,
        netIncome: -40,
        shares: { [income.name]: null, [spending.name]: 100 },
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
        accounts: { [over.name]: 150, [below.name]: -50, [overSpending.name]: 30, [belowSpending.name]: -10 },
        revenue: 100,
        expense: 20,
        netIncome: 80,
        shares: { [over.name]: 150, [below.name]: -50, [overSpending.name]: 150, [belowSpending.name]: -50 },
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
    book.move('2024-03-01', text('windfallFirst'), vault, windfall, BIGGEST);
    book.move('2024-03-02', text('windfallSecond'), vault, windfall, BIGGEST);
    book.move('2024-03-03', text('smallest'), spending, vault, 1);
    const left = 2 * BIGGEST - 1;
    return [
      { kind: 'balances', on: '2024-03-31', accounts: { [vault.name]: left } },
      {
        kind: 'income',
        from: '2024-03-01',
        to: '2024-03-31',
        accounts: { [windfall.name]: 2 * BIGGEST, [spending.name]: 1 },
        revenue: 2 * BIGGEST,
        expense: 1,
        netIncome: left,
        shares: { [windfall.name]: 100 },
      },
      {
        kind: 'trend',
        from: '2024-03',
        to: '2024-03',
        count: 1,
        months: { '2024-03': { assets: left, liabilities: 0, netWorth: left } },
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
    const month = (assets: number, liabilities: number) => ({
      assets,
      liabilities,
      netWorth: assets - liabilities,
    });
    return [
      {
        kind: 'trend',
        from: '2019-12',
        to: '2024-04',
        count: 53,
        months: {
          '2019-12': month(0, 0),
          '2020-01': month(1000, 0),
          '2021-02': month(1000, 0),
          '2021-03': month(1200, 200),
          '2023-11': month(1200, 200),
          '2023-12': month(1000, 0),
          '2024-01': month(1000, 0),
          '2024-02': month(700, 0),
          '2024-04': month(700, 0),
        },
      },
      { kind: 'balances', on: '2024-02-28', accounts: { [reserve.name]: 1000 } },
      { kind: 'balances', on: '2024-02-29', accounts: { [reserve.name]: 700 } },
    ];
  },
};
