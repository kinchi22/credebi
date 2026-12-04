import { type Money } from '@repo/contracts';
import { isActiveOn, type Account } from '@repo/core/accounts';
import { MONEY_ZERO, isZeroMoney, moneyToMinorUnits, negateMoney } from '@repo/core/money';
import { type DenseChart, type Fillers } from './dense-chart';
import { CAR_MONTH, type FixedKey } from './dense-schedule';
import { type Denomination } from './denomination';
import { type Ledger, type Wording } from './ledger';
import { createPhraser } from './phrasing';
import { type Random } from './random';
import { spendingOf } from './spending';
import { type DenseEventKey, type Vocabulary } from './vocabulary-types';

type Loan = {
  readonly principal: number;
  readonly basisPoints: number;
  readonly payment: number;
};

const MORTGAGE: Loan = { principal: 240000, basisPoints: 450, payment: 1216 };
const CAR_LOAN: Loan = { principal: 22000, basisPoints: 600, payment: 425 };
const STUDENT_LOAN: Loan = { principal: 18000, basisPoints: 500, payment: 191 };
const HOME_VALUE = 320000;
const CAR_VALUE = 28000;
const BASIS_POINTS_PER_MONTH = 120000;
const BASIS_POINTS = 10000;
const CARD_SHARE_DENOMINATOR = 100;

export type DenseSetup = {
  readonly ledger: Ledger;
  readonly denomination: Denomination;
  readonly chart: DenseChart;
  readonly random: Random;
  readonly vocabulary: Vocabulary;
  readonly salary: Money;
};

export type DenseActions = {
  readonly opening: (date: string) => void;
  readonly fixed: Readonly<Record<FixedKey, (date: string, month: number) => void>>;
  readonly spend: (date: string, month: number, onCard: boolean) => void;
};

export function createDenseActions({
  ledger,
  denomination,
  chart,
  random,
  vocabulary,
  salary,
}: DenseSetup): DenseActions {
  const { amount, scaled, atLeastOneStep } = denomination;
  const { account, fillers } = chart;
  const phrase = createPhraser(random);
  const owedOnCard = new Map<number, Money>();

  const title = (key: DenseEventKey): Wording => vocabulary.dense.events[key];
  const move = (date: string, wording: Wording, debit: Account, credit: Account, value: Money): void => {
    ledger.move(date, wording, debit, credit, value);
  };
  const pay = (date: string, wording: Wording, expense: Account, value: Money): void => {
    move(date, wording, expense, account.bankDeposits, value);
  };

  const repay = (date: string, wording: Wording, loan: Loan, liability: Account, interestExpense: Account): void => {
    const owed = negateMoney(ledger.balance(liability));
    if (moneyToMinorUnits(owed) <= 0) {
      return;
    }
    const interest = scaled(owed, loan.basisPoints, BASIS_POINTS_PER_MONTH);
    const wanted = atLeastOneStep(ledger.subtract(amount(loan.payment), interest));
    const principal = moneyToMinorUnits(wanted) < moneyToMinorUnits(owed) ? wanted : owed;
    ledger.post({
      date,
      ...wording,
      lines: [
        { account: liability, side: 'debit', amount: principal },
        ...(isZeroMoney(interest)
          ? []
          : [{ account: interestExpense, side: 'debit' as const, amount: interest }]),
        { account: account.bankDeposits, side: 'credit', amount: ledger.add(principal, interest) },
      ],
    });
  };

  const revalue = (date: string, wording: Wording, asset: Account, basisPoints: number): void => {
    const change = scaled(ledger.balance(asset), basisPoints, BASIS_POINTS);
    if (isZeroMoney(change)) {
      return;
    }
    if (moneyToMinorUnits(change) > 0) {
      move(date, wording, asset, account.unrealized, change);
    } else {
      move(date, wording, account.unrealized, asset, negateMoney(change));
    }
  };

  const opening = (date: string): void => {
    const assets = [
      [account.bankDeposits, amount(15000)],
      [account.savings, amount(20000)],
      [account.emergencyFund, amount(12000)],
      [account.brokerage, amount(40000)],
      [account.indexFunds, amount(25000)],
      [account.retirement, amount(55000)],
      [account.home, amount(HOME_VALUE)],
    ] as const;
    const liabilities = [
      [account.mortgage, amount(MORTGAGE.principal)],
      [account.studentLoan, amount(STUDENT_LOAN.principal)],
    ] as const;
    const equity = ledger.subtract(
      ledger.sum(assets.map(([, value]) => value)),
      ledger.sum(liabilities.map(([, value]) => value)),
    );
    ledger.post({
      date,
      ...phrase(vocabulary.fixed.openingBalances, 1),
      lines: [
        ...assets.map(([each, value]) => ({ account: each, side: 'debit' as const, amount: value })),
        ...liabilities.map(([each, value]) => ({ account: each, side: 'credit' as const, amount: value })),
        { account: account.openingBalanceEquity, side: 'credit', amount: equity },
      ],
    });
  };

  const pickBiased = (items: Fillers): Account => {
    const [head, ...tail] = items;
    return random.weighted([
      [head, items.length],
      ...tail.map((each, index): readonly [Account, number] => [each, items.length - 1 - index]),
    ]);
  };

  const spend = (date: string, month: number, onCard: boolean): void => {
    const spending = spendingOf(random);
    const [always, ...others] = fillers[spending.kind];
    const expense = pickBiased([always, ...others.filter((each) => isActiveOn(each, date))]);
    const value = amount(random.int(spending.range.min, spending.range.max));
    const onCredit = onCard && random.chance(spending.creditCard / CARD_SHARE_DENOMINATOR);
    ledger.move(
      date,
      phrase(vocabulary.spending[spending.kind], 0.4),
      expense,
      onCredit ? account.creditCardPayable : account.bankDeposits,
      value,
    );
    if (onCredit) {
      owedOnCard.set(month, ledger.add(owedOnCard.get(month) ?? MONEY_ZERO, value));
    }
  };

  const fixed: DenseActions['fixed'] = {
    mortgage: (date) => {
      repay(date, title('mortgage'), MORTGAGE, account.mortgage, account.mortgageInterest);
    },
    carLoan: (date) => {
      repay(date, title('carLoan'), CAR_LOAN, account.carLoan, account.carLoanInterest);
    },
    studentLoan: (date) => {
      repay(date, title('studentLoan'), STUDENT_LOAN, account.studentLoan, account.studentLoanInterest);
    },
    savingsDeposit: (date) => {
      move(date, phrase(vocabulary.fixed.savingsTransfer), account.savings, account.bankDeposits, amount(500));
    },
    brokerageBuy: (date) => {
      move(date, title('brokerageBuy'), account.brokerage, account.bankDeposits, amount(500));
    },
    retirementContribution: (date) => {
      move(date, title('retirementContribution'), account.retirement, account.bankDeposits, amount(300));
    },
    internet: (date) => {
      pay(date, phrase(vocabulary.fixed.internet), account.internet, amount(55));
    },
    phone: (date) => {
      pay(date, phrase(vocabulary.fixed.phone), account.phone, amount(60));
    },
    carPurchase: (date) => {
      ledger.post({
        date,
        ...title('carPurchase'),
        lines: [
          { account: account.car, side: 'debit', amount: amount(CAR_VALUE) },
          { account: account.carLoan, side: 'credit', amount: amount(CAR_LOAN.principal) },
          {
            account: account.bankDeposits,
            side: 'credit',
            amount: ledger.subtract(amount(CAR_VALUE), amount(CAR_LOAN.principal)),
          },
        ],
      });
    },
    cardPayment: (date, month) => {
      const statement = owedOnCard.get(month - 1) ?? MONEY_ZERO;
      if (moneyToMinorUnits(statement) > 0) {
        move(date, phrase(vocabulary.fixed.cardPayment), account.creditCardPayable, account.bankDeposits, statement);
      }
    },
    propertyTax: (date) => {
      pay(date, title('propertyTax'), account.propertyTax, amount(900));
    },
    utilities: (date) => {
      pay(date, phrase(vocabulary.fixed.utilities), account.utilities, amount(random.int(120, 260)));
    },
    insurance: (date) => {
      pay(date, phrase(vocabulary.fixed.insurance), account.insurance, amount(180));
    },
    maintenance: (date) => {
      if (random.chance(0.5)) {
        pay(date, title('maintenance'), account.maintenance, amount(random.int(80, 700)));
      }
    },
    salary: (date) => {
      move(date, phrase(vocabulary.fixed.salary), account.bankDeposits, account.salary, salary);
    },
    bonus: (date) => {
      move(date, phrase(vocabulary.fixed.bonus), account.bankDeposits, account.bonus, atLeastOneStep(scaled(salary, 2, 5)));
    },
    indexBuy: (date) => {
      move(date, title('indexBuy'), account.indexFunds, account.bankDeposits, amount(900));
    },
    dividends: (date) => {
      const dividend = atLeastOneStep(scaled(ledger.balance(account.brokerage), 3, 1000));
      move(date, title('dividends'), account.bankDeposits, account.dividendIncome, dividend);
    },
    savingsInterest: (date) => {
      const interest = atLeastOneStep(scaled(ledger.balance(account.savings), 4, 1000));
      move(date, phrase(vocabulary.fixed.interest), account.savings, account.interestIncome, interest);
    },
    brokerageValuation: (date) => {
      revalue(date, title('brokerageValuation'), account.brokerage, random.int(-300, 400));
    },
    indexValuation: (date) => {
      revalue(date, title('indexValuation'), account.indexFunds, random.int(-300, 400));
    },
    retirementValuation: (date) => {
      revalue(date, title('retirementValuation'), account.retirement, random.int(-250, 350));
    },
    carValuation: (date, month) => {
      if (month > CAR_MONTH) {
        revalue(date, title('carValuation'), account.car, -random.int(80, 140));
      }
    },
    homeValuation: (date) => {
      revalue(date, title('homeValuation'), account.home, random.int(-200, 800));
    },
  };

  return { opening, fixed, spend };
}
