import { ok, type DomainError, type Language, type Money, type Result } from '@repo/contracts';
import { type Account } from '@repo/core/accounts';
import { calendarMonth, daysAfter, monthsAfter } from '@repo/core/entries';
import { MONEY_ZERO, moneyToMinorUnits, negateMoney } from '@repo/core/money';
import { type LogicalBooks } from './books';
import { recentBudgets } from './budgets';
import { buildTypicalChart, type AccountKey } from './chart';
import { createDenomination } from './denomination';
import { createLedger } from './ledger';
import { createMonthFrame, runInDayOrder, type Event } from './month-frame';
import { createPhraser } from './phrasing';
import { firstWording, monthly, templatesOf } from './templates';
import { createLogicalIds } from './logical-ids';
import { createRandom } from './random';
import { chooseInstrument, spendingOf, type Instrument } from './spending';
import { VOCABULARY } from './vocabulary';
import { type FixedKind } from './vocabulary-types';

export type TypicalInput = {
  readonly seed: number;
  readonly referenceDate: string;
  readonly language: Language;
};

const HISTORY_MONTHS = 24;
const FUTURE_MONTHS = 6;
const LAST_MONTH = HISTORY_MONTHS + FUTURE_MONTHS;
const EVERYDAY_PER_MONTH = { min: 66, max: 84 } as const;
const UTILITIES_FORECAST = 140;
const INTEREST_FORECAST = 30;

const UNBUDGETED: readonly AccountKey[] = ['bonus', 'bankFees', 'taxi'];
const CARDS = ['creditCardPayable', 'rewardsCard', 'storeCard'] as const;

export function generateTypical({
  seed,
  referenceDate,
  language,
}: TypicalInput): Result<LogicalBooks, DomainError> {
  const startsOn = monthsAfter(calendarMonth(referenceDate).from, -HISTORY_MONTHS);
  const ids = createLogicalIds();
  const chart = buildTypicalChart(startsOn, language, ids);
  if (!chart.ok) {
    return chart;
  }
  const random = createRandom(seed);
  const ledger = createLedger({ accounts: chart.value.accounts, referenceDate, random, ids });
  const vocabulary = VOCABULARY[language];
  const { amount, scaled, atLeastOneStep } = createDenomination(language, ledger);
  const phrase = createPhraser(random);
  const account = chart.value.account;

  const rounded = (value: Money, numerator: number, denominator: number): Money =>
    atLeastOneStep(scaled(value, numerator, denominator));
  const unit = amount(100);
  const reserve = amount(300);
  const owed = new Map<string, Money>();

  const move = (
    date: string,
    kind: FixedKind,
    debit: AccountKey,
    credit: AccountKey,
    value: Money,
  ): void => {
    ledger.move(date, phrase(vocabulary.fixed[kind]), account[debit], account[credit], value);
  };

  const fundBank = (date: string, need: Money): void => {
    const shortfall = ledger.subtract(ledger.add(need, reserve), ledger.balance(account.bankDeposits));
    if (moneyToMinorUnits(shortfall) <= 0) {
      return;
    }
    const pull = ledger.roundUp(shortfall, unit);
    const fromSavings =
      moneyToMinorUnits(ledger.subtract(ledger.balance(account.savings), pull)) >=
      moneyToMinorUnits(amount(1000));
    move(
      date,
      fromSavings ? 'fundPull' : 'emergencyPull',
      'bankDeposits',
      fromSavings ? 'savings' : 'emergencyFund',
      pull,
    );
  };

  const topUp = (date: string, target: 'cash' | 'mobileWallet' | 'transitCard', need: Money): void => {
    const missing = ledger.subtract(need, ledger.balance(account[target]));
    if (moneyToMinorUnits(missing) <= 0) {
      return;
    }
    const kind = { cash: 'cashWithdrawal', mobileWallet: 'walletTopUp', transitCard: 'transitTopUp' } as const;
    const base = { cash: 100, mobileWallet: 40, transitCard: 30 } as const;
    const usual = amount(base[target]);
    const value = moneyToMinorUnits(missing) > moneyToMinorUnits(usual) ? missing : usual;
    fundBank(date, value);
    move(date, kind[target], target, 'bankDeposits', value);
  };

  const paidBy = (date: string, instrument: Instrument, value: Money): Account => {
    if (instrument === 'cash' || instrument === 'mobileWallet' || instrument === 'transitCard') {
      topUp(date, instrument, value);
    }
    return account[instrument];
  };

  const owe = (card: Instrument, month: number, value: Money): void => {
    if (card === 'creditCardPayable' || card === 'rewardsCard' || card === 'storeCard') {
      const key = `${card}:${String(month)}`;
      owed.set(key, ledger.add(owed.get(key) ?? MONEY_ZERO, value));
    }
  };

  const payBill = (date: string, kind: FixedKind, expense: AccountKey, value: Money): void => {
    fundBank(date, value);
    move(date, kind, expense, 'bankDeposits', value);
  };

  const chargeCard = (
    date: string,
    month: number,
    kind: FixedKind,
    expense: AccountKey,
    value: Money,
  ): void => {
    move(date, kind, expense, 'creditCardPayable', value);
    owe('creditCardPayable', month, value);
  };

  const opening = (): void => {
    const assets = [
      ['bankDeposits', amount(8500)],
      ['savings', amount(14000)],
      ['emergencyFund', amount(6000)],
      ['cash', amount(250)],
    ] as const;
    const card = amount(620);
    const equity = ledger.subtract(ledger.sum(assets.map(([, value]) => value)), card);
    const wording = phrase(vocabulary.fixed.openingBalances, 1);
    ledger.post({
      date: startsOn,
      title: wording.title,
      memo: wording.memo,
      lines: [
        ...assets.map(([key, value]) => ({ account: account[key], side: 'debit' as const, amount: value })),
        { account: account.creditCardPayable, side: 'credit', amount: card },
        { account: account.openingBalanceEquity, side: 'credit', amount: equity },
      ],
    });
    owed.set('creditCardPayable:-1', card);
  };

  const monthEvents = (month: number): Event[] => {
    const frame = createMonthFrame(startsOn, month);
    const { last, dateOn, schedule, events } = frame;
    const calendarMonthNumber = frame.calendar;
    const forecast = (day: number): boolean => dateOn(day) > referenceDate;

    const raised = month >= 12;
    schedule(1, () => {
      payBill(dateOn(1), 'rent', 'rent', amount(raised ? 1200 : 1150));
    });
    if (month === 10) {
      schedule(2, () => {
        const wording = phrase(vocabulary.fixed.phonePurchase);
        ledger.post({
          date: dateOn(2),
          title: wording.title,
          memo: wording.memo,
          lines: [
            { account: account.otherLivingExpenses, side: 'debit', amount: amount(900) },
            { account: account.phoneInstallment, side: 'credit', amount: amount(900) },
          ],
        });
      });
    }
    if (month >= 1) {
      schedule(3, () => {
        fundBank(dateOn(3), amount(500));
        move(dateOn(3), 'savingsTransfer', 'savings', 'bankDeposits', amount(500));
        if (month % 3 === 0) {
          fundBank(dateOn(3), amount(200));
          move(dateOn(3), 'emergencyTransfer', 'emergencyFund', 'bankDeposits', amount(200));
        }
        if (month >= 4) {
          fundBank(dateOn(3), amount(150));
          move(dateOn(3), 'travelTransfer', 'travelFund', 'bankDeposits', amount(150));
        }
      });
    }
    schedule(5, () => {
      payBill(dateOn(5), 'internet', 'internet', amount(42));
      if (month >= 11 && month <= 22) {
        fundBank(dateOn(5), amount(75));
        move(dateOn(5), 'phoneInstallment', 'phoneInstallment', 'bankDeposits', amount(75));
      }
    });
    schedule(8, () => {
      chargeCard(dateOn(8), month, 'phone', 'phone', amount(48));
    });
    schedule(10, () => {
      for (const card of CARDS) {
        const statement = owed.get(`${card}:${String(month - 1)}`) ?? MONEY_ZERO;
        if (moneyToMinorUnits(statement) > 0) {
          fundBank(dateOn(10), statement);
          move(dateOn(10), 'cardPayment', card, 'bankDeposits', statement);
        }
      }
    });
    schedule(12, () => {
      const { titles, memos } = vocabulary.subscriptions;
      const services = [
        [titles[0], 15],
        [titles[1], 10],
        [titles[2], 3],
      ] as const;
      for (const [title, base] of services) {
        const value = amount(base);
        ledger.post({
          date: dateOn(12),
          title,
          memo: random.chance(0.6) ? random.pick(memos) : '',
          lines: [
            { account: account.subscriptions, side: 'debit', amount: value },
            { account: account.creditCardPayable, side: 'credit', amount: value },
          ],
        });
        owe('creditCardPayable', month, value);
      }
    });
    schedule(15, () => {
      const base = forecast(15) ? UTILITIES_FORECAST : random.int(95, 190);
      payBill(dateOn(15), 'utilities', 'utilities', amount(base));
    });
    schedule(20, () => {
      payBill(dateOn(20), 'insurance', 'insurance', amount(88));
    });
    schedule(25, () => {
      const gross = amount(raised ? 4700 : 4400);
      const deduction = rounded(gross, 12, 100);
      const wording = phrase(vocabulary.fixed.salary);
      ledger.post({
        date: dateOn(25),
        title: wording.title,
        memo: wording.memo,
        lines: [
          { account: account.bankDeposits, side: 'debit', amount: ledger.subtract(gross, deduction) },
          { account: account.payrollDeductions, side: 'debit', amount: deduction },
          { account: account.salary, side: 'credit', amount: gross },
        ],
      });
    });
    if (calendarMonthNumber === 6 || calendarMonthNumber === 12) {
      schedule(28, () => {
        move(dateOn(28), 'bonus', 'bankDeposits', 'bonus', amount(1800));
      });
    }
    if (calendarMonthNumber % 3 === 0) {
      schedule(last, () => {
        const base = forecast(last) ? INTEREST_FORECAST : random.int(18, 45);
        move(dateOn(last), 'interest', 'savings', 'interestIncome', amount(base));
      });
    }
    if (calendarMonthNumber === 3) {
      schedule(14, () => {
        payBill(dateOn(14), 'bankFee', 'bankFees', amount(30));
      });
    }
    const freelanceDay = random.int(5, 22);
    if (random.chance(0.35) && !forecast(freelanceDay)) {
      schedule(freelanceDay, () => {
        move(dateOn(freelanceDay), 'freelance', 'bankDeposits', 'freelanceIncome', amount(random.int(150, 650)));
      });
    }

    if (month <= HISTORY_MONTHS) {
      const lastSpendDay = frame.lastDayUpTo(referenceDate);
      const planned = random.int(EVERYDAY_PER_MONTH.min, EVERYDAY_PER_MONTH.max);
      const count = frame.prorate(planned, lastSpendDay);
      for (let each = 0; each < count; each += 1) {
        const day = random.int(1, lastSpendDay);
        schedule(day, () => {
          spend(dateOn(day), day, month, lastSpendDay, schedule, dateOn);
        });
      }
    }
    return events;
  };

  const spend = (
    date: string,
    day: number,
    month: number,
    lastDay: number,
    schedule: (day: number, run: () => void) => void,
    dateOn: (day: number) => string,
  ): void => {
    const spending = spendingOf(random);
    const value = amount(random.int(spending.range.min, spending.range.max));
    const instrument = chooseInstrument({
      random,
      kind: spending.kind,
      month,
      canPay: (key) =>
        key === 'bankDeposits'
          ? moneyToMinorUnits(ledger.balance(account.bankDeposits)) >=
            moneyToMinorUnits(ledger.add(value, reserve))
          : moneyToMinorUnits(ledger.balance(account.travelFund)) >= moneyToMinorUnits(value),
    });
    const source = paidBy(date, instrument, value);
    const wording = phrase(vocabulary.spending[spending.kind], 0.4);
    ledger.post({
      date,
      title: wording.title,
      memo: wording.memo,
      lines: [
        { account: account[spending.expense], side: 'debit', amount: value },
        { account: source, side: 'credit', amount: value },
      ],
    });
    owe(instrument, month, value);

    const refundDay = day + random.int(1, 5);
    if (spending.refundable && refundDay <= lastDay && random.chance(0.06)) {
      const returned = random.chance(0.5) ? value : rounded(value, 1, 2);
      schedule(refundDay, () => {
        const refund = phrase(vocabulary.fixed.refund);
        ledger.post({
          date: dateOn(refundDay),
          title: refund.title,
          memo: refund.memo,
          lines: [
            { account: source, side: 'debit', amount: returned },
            { account: account[spending.expense], side: 'credit', amount: returned },
          ],
        });
        owe(instrument, month, negateMoney(returned));
      });
    }
  };

  opening();
  for (let month = 0; month <= LAST_MONTH; month += 1) {
    runInDayOrder(monthEvents(month));
  }

  const entries = ledger.finish();
  if (!entries.ok) {
    return entries;
  }
  const lastUtilityBill = entries.value.findLast((entry) =>
    entry.lines.some((line) => line.account === account.utilities.id),
  );
  const templates = templatesOf(
    [
      {
        ...firstWording(vocabulary.fixed.salary),
        repeat: monthly(daysAfter(startsOn, 24), { weekend: 'before' }),
        lines: [
          { account: account.bankDeposits, side: 'debit', amount: null },
          { account: account.payrollDeductions, side: 'debit', amount: null },
          { account: account.salary, side: 'credit', amount: null },
        ],
      },
      {
        ...firstWording(vocabulary.fixed.rent),
        repeat: monthly(startsOn, { weekend: 'after' }),
        lines: [
          { account: account.rent, side: 'debit', amount: amount(1200) },
          { account: account.bankDeposits, side: 'credit', amount: amount(1200) },
        ],
      },
      {
        ...firstWording(vocabulary.fixed.utilities),
        title: lastUtilityBill?.title ?? vocabulary.fixed.utilities.titles[0],
        repeat: monthly(daysAfter(startsOn, 14)),
        lines: [
          { account: account.utilities, side: 'debit', amount: null },
          { account: account.bankDeposits, side: 'credit', amount: null },
        ],
      },
      {
        ...firstWording(vocabulary.spending.groceries),
        lines: [
          { account: account.food, side: 'debit', amount: null },
          { account: account.creditCardPayable, side: 'credit', amount: null },
        ],
      },
      {
        ...firstWording(vocabulary.fixed.savingsTransfer),
        lines: [
          { account: account.savings, side: 'debit', amount: amount(500) },
          { account: account.bankDeposits, side: 'credit', amount: amount(500) },
        ],
      },
      {
        ...firstWording(vocabulary.fixed.gym),
        repeat: monthly(monthsAfter(calendarMonth(referenceDate).from, -1), { weekend: 'after' }),
        lines: [
          { account: account.entertainment, side: 'debit', amount: null },
          { account: account.bankDeposits, side: 'credit', amount: null },
        ],
      },
    ],
    chart.value.accounts,
    ids,
  );
  if (!templates.ok) {
    return templates;
  }
  const budgets = recentBudgets({
    chart: chart.value,
    entries: entries.value,
    referenceDate,
    unbudgeted: UNBUDGETED.map((key) => account[key].id),
    language,
  });
  if (!budgets.ok) {
    return budgets;
  }
  return ok({
    startsOn,
    starting: chart.value.starting,
    added: chart.value.added,
    entries: entries.value,
    templates: templates.value,
    budgets: budgets.value,
  });
}
