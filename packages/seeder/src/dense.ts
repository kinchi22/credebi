import {
  domainError,
  err,
  ok,
  type DomainError,
  type Language,
  type Money,
  type Result,
} from '@repo/contracts';
import { isActiveOn, type Account } from '@repo/core/accounts';
import {
  calendarMonth,
  dateOf,
  daysAfter,
  lastDateOfMonth,
  monthOf,
  monthsAfter,
  yearOf,
} from '@repo/core/entries';
import { MONEY_ZERO, moneyToMinorUnits } from '@repo/core/money';
import { type LogicalBooks } from './books';
import { buildDenseChart, CAR_MONTH, MIN_ACCOUNTS } from './dense-chart';
import { createLedger } from './ledger';
import { createLogicalIds } from './logical-ids';
import { createRandom } from './random';
import { SCALES } from './scales';
import { type Volume } from './scenario';
import { spendingOf } from './spending';
import { VOCABULARY } from './vocabulary';
import { type DenseEventKey, type Phrases } from './vocabulary-types';

export type DenseInput = {
  readonly seed: number;
  readonly referenceDate: string;
  readonly language: Language;
  readonly volume: Volume;
};

export const COMPLEX_VOLUME: Volume = { months: 60, accounts: 70, entries: 8000 };

export const ILLUSTRATIVE_VOLUME: Volume = { months: 120, accounts: 200, entries: 50000 };

export const MIN_MONTHS = 12;
export const MAX_MONTHS = 600;
export const MAX_ACCOUNTS = 2000;
export const MAX_ENTRIES = 1_000_000;
export const MOST_FIXED_ENTRIES_PER_MONTH = 24;

const AVERAGE_EVERYDAY_AMOUNT = 30;
const FIXED_OUTFLOW = 4000;
const INCOME_MARGIN = 1.35;
const CARD_SHARE_DENOMINATOR = 100;

type Loan = {
  readonly principal: number;
  readonly annualRate: number;
  readonly months: number;
};

const MORTGAGE: Loan = { principal: 240000, annualRate: 0.045, months: 360 };
const CAR_LOAN: Loan = { principal: 22000, annualRate: 0.06, months: 60 };
const STUDENT_LOAN: Loan = { principal: 18000, annualRate: 0.05, months: 120 };
const HOME_VALUE = 320000;
const CAR_VALUE = 28000;

const annuity = ({ principal, annualRate, months }: Loan): number => {
  const monthly = annualRate / 12;
  return (principal * monthly) / (1 - (1 + monthly) ** -months);
};

export function checkVolume({ months, accounts, entries }: Volume): Result<Volume, DomainError> {
  const refuse = (message: string): Result<Volume, DomainError> =>
    err(domainError('INVALID_INPUT', message));
  if (!Number.isSafeInteger(months) || months < MIN_MONTHS || months > MAX_MONTHS) {
    return refuse(`Months is a whole number from ${String(MIN_MONTHS)} to ${String(MAX_MONTHS)}.`);
  }
  if (!Number.isSafeInteger(accounts) || accounts < MIN_ACCOUNTS || accounts > MAX_ACCOUNTS) {
    return refuse(`Accounts is a whole number from ${String(MIN_ACCOUNTS)} to ${String(MAX_ACCOUNTS)}.`);
  }
  const fewest = MOST_FIXED_ENTRIES_PER_MONTH * months;
  if (!Number.isSafeInteger(entries) || entries < fewest || entries > MAX_ENTRIES) {
    return refuse(
      `Entries is a whole number from ${String(fewest)}, ${String(MOST_FIXED_ENTRIES_PER_MONTH)} for each month, to ${String(MAX_ENTRIES)}.`,
    );
  }
  return ok({ months, accounts, entries });
}

type Event = { readonly day: number; readonly sequence: number; readonly run: () => void };

export function generateDense({
  seed,
  referenceDate,
  language,
  volume,
}: DenseInput): Result<LogicalBooks, DomainError> {
  const checked = checkVolume(volume);
  if (!checked.ok) {
    return checked;
  }
  const { months, accounts: accountCount, entries: entryCount } = checked.value;
  const startsOn = monthsAfter(calendarMonth(referenceDate).from, 1 - months);
  const ids = createLogicalIds();
  const chart = buildDenseChart(startsOn, language, ids, { months, accounts: accountCount });
  if (!chart.ok) {
    return chart;
  }
  const random = createRandom(seed);
  const ledger = createLedger({ accounts: chart.value.accounts, referenceDate, random, ids });
  const vocabulary = VOCABULARY[language];
  const { factor, step } = SCALES[language];
  const account = chart.value.account;
  const { fillers } = chart.value;

  const roundedUnits = (minorUnits: number): number => Math.max(step, Math.round(minorUnits / step) * step);
  const amount = (base: number): Money => ledger.of(roundedUnits(base * factor));
  const minor = (value: Money): number => moneyToMinorUnits(value);
  const owedOn = (liability: Account): number => 0 - minor(ledger.balance(liability));
  const owedOnCard = new Map<number, Money>();

  const everydayPerMonth = Math.floor((entryCount - MOST_FIXED_ENTRIES_PER_MONTH * months) / months);
  const salary = amount(Math.round((FIXED_OUTFLOW + AVERAGE_EVERYDAY_AMOUNT * everydayPerMonth) * INCOME_MARGIN));

  const title = (key: DenseEventKey): { title: string; memo: string } => vocabulary.dense.events[key];
  const phrased = (phrases: Phrases, memoChance = 0.6): { title: string; memo: string } => ({
    title: random.pick(phrases.titles),
    memo: random.chance(memoChance) ? random.pick(phrases.memos) : '',
  });

  const move = (
    date: string,
    wording: { readonly title: string; readonly memo: string },
    debit: Account,
    credit: Account,
    value: Money,
  ): void => {
    ledger.post({
      date,
      ...wording,
      lines: [
        { account: debit, side: 'debit', amount: value },
        { account: credit, side: 'credit', amount: value },
      ],
    });
  };

  const revalue = (
    date: string,
    wording: { readonly title: string; readonly memo: string },
    asset: Account,
    basisPoints: number,
  ): void => {
    const change = Math.round((minor(ledger.balance(asset)) * basisPoints) / 10000 / step) * step;
    if (change === 0) {
      return;
    }
    const value = ledger.of(Math.abs(change));
    if (change > 0) {
      move(date, wording, asset, account.unrealized, value);
    } else {
      move(date, wording, account.unrealized, asset, value);
    }
  };

  const repay = (
    date: string,
    wording: { readonly title: string; readonly memo: string },
    loan: Loan,
    liability: Account,
    interestExpense: Account,
  ): void => {
    const owed = owedOn(liability);
    if (owed <= 0) {
      return;
    }
    const interest = Math.round((owed * loan.annualRate) / 12 / step) * step;
    const scheduled = roundedUnits(annuity({ ...loan, principal: loan.principal * factor }));
    const principal = Math.min(owed, Math.max(step, scheduled - interest));
    ledger.post({
      date,
      ...wording,
      lines: [
        { account: liability, side: 'debit', amount: ledger.of(principal) },
        ...(interest > 0
          ? [{ account: interestExpense, side: 'debit' as const, amount: ledger.of(interest) }]
          : []),
        { account: account.bankDeposits, side: 'credit', amount: ledger.of(principal + interest) },
      ],
    });
  };

  const opening = (): void => {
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
    const wording = phrased(vocabulary.fixed.openingBalances, 1);
    ledger.post({
      date: startsOn,
      ...wording,
      lines: [
        ...assets.map(([each, value]) => ({ account: each, side: 'debit' as const, amount: value })),
        ...liabilities.map(([each, value]) => ({ account: each, side: 'credit' as const, amount: value })),
        { account: account.openingBalanceEquity, side: 'credit', amount: equity },
      ],
    });
  };

  const spend = (date: string, month: number, onCard: boolean): void => {
    const spending = spendingOf(random);
    const candidates = fillers[spending.kind].filter((each) => isActiveOn(each, date));
    const expense = candidates[Math.min(random.int(0, candidates.length - 1), random.int(0, candidates.length - 1))];
    if (expense === undefined) {
      return;
    }
    const value = amount(random.int(spending.range.min, spending.range.max));
    const paying = onCard && random.chance(spending.creditCard / CARD_SHARE_DENOMINATOR);
    const wording = phrased(vocabulary.spending[spending.kind], 0.4);
    ledger.post({
      date,
      ...wording,
      lines: [
        { account: expense, side: 'debit', amount: value },
        { account: paying ? account.creditCardPayable : account.bankDeposits, side: 'credit', amount: value },
      ],
    });
    if (paying) {
      owedOnCard.set(month, ledger.add(owedOnCard.get(month) ?? MONEY_ZERO, value));
    }
  };

  const monthEvents = (month: number): Event[] => {
    const first = monthsAfter(startsOn, month);
    const last = lastDateOfMonth(yearOf(first), monthOf(first) - 1);
    const calendar = monthOf(first);
    const dateOn = (day: number): string => daysAfter(first, Math.min(day, last) - 1);
    const events: Event[] = [];
    const schedule = (day: number, run: () => void): void => {
      if (dateOn(day) <= referenceDate) {
        events.push({ day: Math.min(day, last), sequence: events.length, run });
      }
    };
    const quarterEnd = calendar % 3 === 0;

    schedule(1, () => {
      repay(dateOn(1), title('mortgage'), MORTGAGE, account.mortgage, account.mortgageInterest);
    });
    if (month > CAR_MONTH) {
      schedule(2, () => {
        repay(dateOn(2), title('carLoan'), CAR_LOAN, account.carLoan, account.carLoanInterest);
      });
    }
    schedule(3, () => {
      repay(dateOn(3), title('studentLoan'), STUDENT_LOAN, account.studentLoan, account.studentLoanInterest);
    });
    if (month >= 1) {
      schedule(4, () => {
        move(dateOn(4), phrased(vocabulary.fixed.savingsTransfer), account.savings, account.bankDeposits, amount(500));
        move(dateOn(4), title('brokerageBuy'), account.brokerage, account.bankDeposits, amount(500));
        move(dateOn(4), title('retirementContribution'), account.retirement, account.bankDeposits, amount(300));
      });
    }
    schedule(5, () => {
      move(dateOn(5), phrased(vocabulary.fixed.internet), account.internet, account.bankDeposits, amount(55));
    });
    schedule(6, () => {
      move(dateOn(6), phrased(vocabulary.fixed.phone), account.phone, account.bankDeposits, amount(60));
    });
    if (month === CAR_MONTH) {
      schedule(10, () => {
        const wording = title('carPurchase');
        ledger.post({
          date: dateOn(10),
          ...wording,
          lines: [
            { account: account.car, side: 'debit', amount: amount(CAR_VALUE) },
            { account: account.carLoan, side: 'credit', amount: amount(CAR_LOAN.principal) },
            { account: account.bankDeposits, side: 'credit', amount: amount(CAR_VALUE - CAR_LOAN.principal) },
          ],
        });
      });
    }
    if (month >= 1) {
      schedule(10, () => {
        const statement = owedOnCard.get(month - 1) ?? MONEY_ZERO;
        if (minor(statement) > 0) {
          move(dateOn(10), phrased(vocabulary.fixed.cardPayment), account.creditCardPayable, account.bankDeposits, statement);
        }
      });
    }
    schedule(15, () => {
      move(dateOn(15), phrased(vocabulary.fixed.utilities), account.utilities, account.bankDeposits, amount(random.int(120, 260)));
    });
    schedule(20, () => {
      move(dateOn(20), phrased(vocabulary.fixed.insurance), account.insurance, account.bankDeposits, amount(180));
    });
    schedule(25, () => {
      move(dateOn(25), phrased(vocabulary.fixed.salary), account.bankDeposits, account.salary, salary);
    });
    if (calendar === 6 || calendar === 12) {
      schedule(26, () => {
        move(dateOn(26), phrased(vocabulary.fixed.bonus), account.bankDeposits, account.bonus, ledger.of(roundedUnits(minor(salary) * 0.4)));
      });
    }
    if (quarterEnd) {
      schedule(27, () => {
        move(dateOn(27), title('indexBuy'), account.indexFunds, account.bankDeposits, amount(900));
      });
      schedule(28, () => {
        const dividend = ledger.of(roundedUnits(minor(ledger.balance(account.brokerage)) * 0.003));
        move(dateOn(28), title('dividends'), account.bankDeposits, account.dividendIncome, dividend);
        move(dateOn(28), phrased(vocabulary.fixed.interest), account.savings, account.interestIncome, ledger.of(roundedUnits(minor(ledger.balance(account.savings)) * 0.004)));
      });
      schedule(14, () => {
        move(dateOn(14), title('propertyTax'), account.propertyTax, account.bankDeposits, amount(900));
      });
    }
    if (random.chance(0.5)) {
      const day = random.int(7, 24);
      const cost = random.int(80, 700);
      schedule(day, () => {
        move(dateOn(day), title('maintenance'), account.maintenance, account.bankDeposits, amount(cost));
      });
    }
    schedule(last, () => {
      const basis = (low: number, high: number): number => random.int(low, high);
      revalue(dateOn(last), title('brokerageValuation'), account.brokerage, basis(-300, 400));
      revalue(dateOn(last), title('indexValuation'), account.indexFunds, basis(-300, 400));
      revalue(dateOn(last), title('retirementValuation'), account.retirement, basis(-250, 350));
      if (month > CAR_MONTH) {
        revalue(dateOn(last), title('carValuation'), account.car, 0 - basis(80, 140));
      }
      if (calendar === 12) {
        revalue(dateOn(last), title('homeValuation'), account.home, basis(-200, 800));
      }
    });

    const lastSpendDay = dateOn(last) <= referenceDate ? last : dateOf(referenceDate);
    const count = Math.round((everydayPerMonth * lastSpendDay) / last);
    for (let each = 0; each < count; each += 1) {
      const day = random.int(1, lastSpendDay);
      events.push({
        day,
        sequence: events.length,
        run: () => {
          spend(dateOn(day), month, true);
        },
      });
    }
    return events;
  };

  opening();
  for (let month = 0; month < months; month += 1) {
    const queue = monthEvents(month).toSorted((first, second) => first.day - second.day || first.sequence - second.sequence);
    for (const event of queue) {
      event.run();
    }
  }

  const missing = entryCount - ledger.posted().length;
  if (missing < 0) {
    return err(domainError('INVALID_INPUT', 'The books came out larger than the Entries asked for.'));
  }
  for (let each = 0; each < missing; each += 1) {
    const month = random.int(0, months - 1);
    const first = monthsAfter(startsOn, month);
    const last = lastDateOfMonth(yearOf(first), monthOf(first) - 1);
    const lastDay = daysAfter(first, last - 1) <= referenceDate ? last : dateOf(referenceDate);
    spend(daysAfter(first, random.int(1, lastDay) - 1), month, false);
  }

  const entries = ledger.finish();
  if (!entries.ok) {
    return entries;
  }
  return ok({
    startsOn,
    starting: chart.value.starting,
    added: chart.value.added,
    entries: entries.value,
  });
}
