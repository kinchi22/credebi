import { figures, type BudgetExpectation } from './edge-catalog';
import { type SharedCase } from './edge-spec';

export const BUDGET_PASSED: SharedCase = {
  id: 'budget-passed',
  purpose:
    'A month in which an expense Account spent more than its Budget and another spent less: the first is over at 130%, the second is not.',
  build: ({ book, text, common: { wallet } }) => {
    const passed = book.account('expense', text('budgetPassedAccount'));
    const kept = book.account('expense', text('budgetKeptAccount'));
    book.budget('2025-11', [
      { account: passed, amount: 100 },
      { account: kept, amount: 80 },
    ]);
    book.move('2025-11-03', text('budgetPassedBill'), passed, wallet, 130);
    book.move('2025-11-04', text('budgetKeptBill'), kept, wallet, 60);
    return [
      {
        kind: 'budget',
        from: '2025-11',
        to: '2025-11',
        accounts: [
          { of: passed, ...figures(100, 130, 130) },
          { of: kept, ...figures(80, 60, 75) },
        ],
      },
    ];
  },
};

export const ZERO_BUDGET_WITH_SPENDING: SharedCase = {
  id: 'zero-budget-with-spending',
  purpose:
    'An expense Account with spending in a month and no Budget, which counts as a Budget of 0: its actual is shown and it has no percentage.',
  build: ({ book, text, common: { wallet } }) => {
    const unplanned = book.account('expense', text('unplannedAccount'));
    book.move('2025-11-07', text('unplannedBill'), unplanned, wallet, 45);
    return [{ kind: 'budget', from: '2025-11', to: '2025-11', accounts: [{ of: unplanned, ...figures(0, 45, null) }] }];
  },
};

export const NEGATIVE_ACTUAL: SharedCase = {
  id: 'negative-actual',
  purpose:
    'A budgeted expense Account whose refund is larger than what it spent in the month, so its actual is below 0 and so is its percentage.',
  build: ({ book, text, common: { wallet } }) => {
    const refunded = book.account('expense', text('refundedAccount'));
    book.budget('2025-11', [{ account: refunded, amount: 50 }]);
    book.move('2025-11-10', text('refundedBill'), refunded, wallet, 20);
    book.move('2025-11-18', text('refund'), wallet, refunded, 45);
    return [{ kind: 'budget', from: '2025-11', to: '2025-11', accounts: [{ of: refunded, ...figures(50, -25, -50) }] }];
  },
};

export const ACCOUNT_ENDED_WHILE_BUDGETED: SharedCase = {
  id: 'account-ended-while-budgeted',
  purpose:
    'An expense Account budgeted for October to December 2025 and then ended on 15 November. October and November show its Budget; December leaves it out and does not count the Budget stored for it, so over the three months its Budget is 200.',
  build: ({ book, text, common: { wallet } }) => {
    const ended = book.account('expense', text('endedBudgetAccount'));
    for (const month of ['2025-10', '2025-11', '2025-12']) {
      book.budget(month, [{ account: ended, amount: 100 }]);
    }
    book.move('2025-10-05', text('endedBudgetBill'), ended, wallet, 80);
    book.move('2025-11-10', text('endedBudgetLastBill'), ended, wallet, 40);
    book.end(ended, '2025-11-15');
    const shown = (month: string, actual: number): BudgetExpectation => ({
      kind: 'budget',
      from: month,
      to: month,
      accounts: [{ of: ended, ...figures(100, actual, actual) }],
    });
    return [
      shown('2025-10', 80),
      shown('2025-11', 40),
      { kind: 'budget', from: '2025-12', to: '2025-12', plannedExpense: 0, absent: [ended] },
      { kind: 'budget', from: '2025-10', to: '2025-12', accounts: [{ of: ended, ...figures(200, 120, 60) }] },
    ];
  },
};

export const UNBUDGETED_MONTHS: SharedCase = {
  id: 'unbudgeted-months',
  purpose:
    'March to June 2026: March has a Budget, April has spending and no Budget, May has neither, and June has spending while its only Budget is for an Account that ended in May, so April and June are the Unbudgeted months.',
  build: ({ book, text, common: { wallet } }) => {
    const planned = book.account('expense', text('unbudgetedPlannedAccount'));
    const ended = book.account('expense', text('unbudgetedEndedAccount'));
    book.budget('2026-03', [{ account: planned, amount: 100 }]);
    book.budget('2026-06', [{ account: ended, amount: 100 }]);
    book.move('2026-03-05', text('unbudgetedPlannedBill'), planned, wallet, 70);
    book.move('2026-04-05', text('unbudgetedAloneBill'), planned, wallet, 30);
    book.move('2026-06-05', text('unbudgetedAfterBill'), planned, wallet, 20);
    book.end(ended, '2026-05-31');
    return [
      {
        kind: 'budget',
        from: '2026-03',
        to: '2026-06',
        accounts: [
          { of: planned, ...figures(100, 120, 120) },
          { of: ended, ...figures(0, 0, null) },
        ],
        unbudgetedMonths: ['2026-04', '2026-06'],
      },
    ];
  },
};

export const MONTH_PLANNED_AT_A_LOSS: SharedCase = {
  id: 'month-planned-at-a-loss',
  purpose:
    'A month whose planned expense is larger than its planned revenue, so the planned Net income is below 0 and has no percentage, while the actual Net income is a gain.',
  build: ({ book, text, common: { wallet } }) => {
    const pay = book.account('revenue', text('lossPayAccount'));
    const rent = book.account('expense', text('lossRentAccount'));
    book.budget('2025-09', [
      { account: pay, amount: 100 },
      { account: rent, amount: 150 },
    ]);
    book.move('2025-09-01', text('lossPay'), wallet, pay, 120);
    book.move('2025-09-02', text('lossRent'), rent, wallet, 90);
    return [
      {
        kind: 'budget',
        from: '2025-09',
        to: '2025-09',
        revenue: figures(100, 120, 120),
        expense: figures(150, 90, 60),
        netIncome: figures(-50, 30, null),
      },
    ];
  },
};
