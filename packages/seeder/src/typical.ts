import { ok, type DomainError, type Language, type Result } from '@repo/contracts';
import { type Account } from '@repo/core/accounts';
import {
  calendarDay,
  dateOf,
  lastDateOfMonth,
  monthOf,
  yearOf,
} from '@repo/core/entries';
import { type LogicalBooks } from './books';
import { buildTypicalChart, monthStart, type AccountKey } from './chart';
import { createLedger } from './ledger';
import { createLogicalIds } from './logical-ids';
import { createRandom } from './random';
import { chooseInstrument, spendingOf, type Instrument } from './spending';
import { VOCABULARY } from './vocabulary';
import { type FixedKind, type Phrases } from './vocabulary-types';

export type TypicalInput = {
  readonly seed: number;
  readonly referenceDate: string;
  readonly language: Language;
};

const HISTORY_MONTHS = 24;
const FUTURE_MONTHS = 6;
const LAST_MONTH = HISTORY_MONTHS + FUTURE_MONTHS;
const EVERYDAY_PER_MONTH = { min: 66, max: 84 } as const;

const SCALES: Readonly<Record<Language, { readonly factor: number; readonly step: number }>> = {
  en: { factor: 1, step: 1 },
  ko: { factor: 1300, step: 100 },
  ja: { factor: 150, step: 10 },
};

const CARDS = ['creditCard', 'rewardsCard', 'storeCard'] as const;

type Event = { readonly day: number; readonly sequence: number; readonly run: () => void };

export function generateTypical({
  seed,
  referenceDate,
  language,
}: TypicalInput): Result<LogicalBooks, DomainError> {
  const startsOn = calendarDay(yearOf(referenceDate), monthOf(referenceDate) - 1 - HISTORY_MONTHS, 1);
  const ids = createLogicalIds();
  const chart = buildTypicalChart(startsOn, language, ids);
  if (!chart.ok) {
    return chart;
  }
  const random = createRandom(seed);
  const ledger = createLedger({ accounts: chart.value.accounts, referenceDate, random, ids });
  const vocabulary = VOCABULARY[language];
  const { factor, step } = SCALES[language];
  const account = chart.value.account;

  const amount = (base: number): number => Math.max(step, Math.round((base * factor) / step) * step);
  const unit = amount(100);
  const reserve = amount(300);
  const owed = new Map<string, number>();

  const phrase = (phrases: Phrases, memoChance = 0.6): { title: string; memo: string } => ({
    title: random.pick(phrases.titles),
    memo: random.chance(memoChance) ? random.pick(phrases.memos) : '',
  });

  const move = (
    date: string,
    kind: FixedKind,
    debit: AccountKey,
    credit: AccountKey,
    value: number,
    title?: string,
  ): void => {
    const wording = phrase(vocabulary.fixed[kind]);
    ledger.post({
      date,
      title: title ?? wording.title,
      memo: wording.memo,
      lines: [
        { account: account[debit], side: 'debit', amount: value },
        { account: account[credit], side: 'credit', amount: value },
      ],
    });
  };

  const fundBank = (date: string, need: number): void => {
    const shortfall = need + reserve - ledger.balance(account.bank);
    if (shortfall <= 0) {
      return;
    }
    const pull = Math.ceil(shortfall / unit) * unit;
    const from = ledger.balance(account.savings) - pull >= amount(1000) ? 'savings' : 'emergencyFund';
    move(date, 'fundPull', 'bank', from, pull);
  };

  const topUp = (
    date: string,
    target: 'cash' | 'mobileWallet' | 'transitCard',
    need: number,
  ): void => {
    const missing = need - ledger.balance(account[target]);
    if (missing <= 0) {
      return;
    }
    const kind = { cash: 'cashWithdrawal', mobileWallet: 'walletTopUp', transitCard: 'transitTopUp' } as const;
    const base = { cash: 100, mobileWallet: 40, transitCard: 30 } as const;
    const value = Math.max(missing, amount(base[target]));
    fundBank(date, value);
    move(date, kind[target], target, 'bank', value);
  };

  const paidBy = (date: string, instrument: Instrument, value: number): Account => {
    if (instrument === 'cash' || instrument === 'mobileWallet' || instrument === 'transitCard') {
      topUp(date, instrument, value);
    }
    return account[instrument];
  };

  const owe = (card: Instrument, month: number, value: number): void => {
    if (card === 'creditCard' || card === 'rewardsCard' || card === 'storeCard') {
      const key = `${card}:${String(month)}`;
      owed.set(key, (owed.get(key) ?? 0) + value);
    }
  };

  const payBill = (date: string, kind: FixedKind, expense: AccountKey, value: number): void => {
    fundBank(date, value);
    move(date, kind, expense, 'bank', value);
  };

  const chargeCard = (
    date: string,
    month: number,
    kind: FixedKind,
    expense: AccountKey,
    value: number,
    title?: string,
  ): void => {
    move(date, kind, expense, 'creditCard', value, title);
    owe('creditCard', month, value);
  };

  const opening = (): void => {
    const assets = [
      ['bank', amount(8500)],
      ['savings', amount(14000)],
      ['emergencyFund', amount(6000)],
      ['cash', amount(250)],
    ] as const;
    const card = amount(620);
    const equity = assets.reduce((sum, [, value]) => sum + value, 0) - card;
    const wording = phrase(vocabulary.fixed.openingBalances, 1);
    ledger.post({
      date: startsOn,
      title: wording.title,
      memo: wording.memo,
      lines: [
        ...assets.map(([key, value]) => ({ account: account[key], side: 'debit' as const, amount: value })),
        { account: account.creditCard, side: 'credit', amount: card },
        { account: account.openingEquity, side: 'credit', amount: equity },
      ],
    });
    owed.set('creditCard:-1', card);
  };

  const monthEvents = (month: number): Event[] => {
    const first = monthStart(startsOn, month);
    const last = lastDateOfMonth(yearOf(first), monthOf(first) - 1);
    const calendarMonth = monthOf(first);
    const dayOf = (day: number): string => calendarDay(yearOf(first), monthOf(first) - 1, Math.min(day, last));
    const events: Event[] = [];
    const schedule = (day: number, run: () => void): void => {
      events.push({ day: Math.min(day, last), sequence: events.length, run });
    };

    const raised = month >= 12;
    schedule(1, () => {
      payBill(dayOf(1), 'rent', 'rent', amount(raised ? 1200 : 1150));
    });
    if (month === 10) {
      schedule(2, () => {
        const wording = phrase(vocabulary.fixed.phonePurchase);
        ledger.post({
          date: dayOf(2),
          title: wording.title,
          memo: wording.memo,
          lines: [
            { account: account.household, side: 'debit', amount: amount(900) },
            { account: account.phoneInstallment, side: 'credit', amount: amount(900) },
          ],
        });
      });
    }
    if (month >= 1) {
      schedule(3, () => {
        fundBank(dayOf(3), amount(500));
        move(dayOf(3), 'savingsTransfer', 'savings', 'bank', amount(500));
        if (month % 3 === 0) {
          fundBank(dayOf(3), amount(200));
          move(dayOf(3), 'emergencyTransfer', 'emergencyFund', 'bank', amount(200));
        }
        if (month >= 4) {
          fundBank(dayOf(3), amount(150));
          move(dayOf(3), 'travelTransfer', 'travelFund', 'bank', amount(150));
        }
      });
    }
    schedule(5, () => {
      payBill(dayOf(5), 'internet', 'internet', amount(42));
      if (month >= 11 && month <= 22) {
        fundBank(dayOf(5), amount(75));
        move(dayOf(5), 'phoneInstallment', 'phoneInstallment', 'bank', amount(75));
      }
    });
    schedule(8, () => {
      chargeCard(dayOf(8), month, 'phone', 'phone', amount(48));
    });
    schedule(10, () => {
      for (const card of CARDS) {
        const statement = owed.get(`${card}:${String(month - 1)}`) ?? 0;
        if (statement > 0) {
          fundBank(dayOf(10), statement);
          move(dayOf(10), 'cardPayment', card, 'bank', statement);
        }
      }
    });
    schedule(12, () => {
      [15, 10, 3].forEach((base, index) => {
        const title = vocabulary.fixed.subscription.titles[index];
        chargeCard(dayOf(12), month, 'subscription', 'subscriptions', amount(base), title);
      });
    });
    schedule(15, () => {
      payBill(dayOf(15), 'utilities', 'utilities', amount(random.int(95, 190)));
    });
    schedule(20, () => {
      payBill(dayOf(20), 'insurance', 'insurance', amount(88));
    });
    schedule(25, () => {
      const gross = amount(raised ? 4700 : 4400);
      const deduction = Math.round((gross * 0.12) / step) * step;
      const wording = phrase(vocabulary.fixed.salary);
      ledger.post({
        date: dayOf(25),
        title: wording.title,
        memo: wording.memo,
        lines: [
          { account: account.bank, side: 'debit', amount: gross - deduction },
          { account: account.payrollDeductions, side: 'debit', amount: deduction },
          { account: account.salary, side: 'credit', amount: gross },
        ],
      });
    });
    if (calendarMonth === 6 || calendarMonth === 12) {
      schedule(28, () => {
        move(dayOf(28), 'bonus', 'bank', 'bonus', amount(1800));
      });
    }
    if (calendarMonth % 3 === 0) {
      schedule(last, () => {
        move(dayOf(last), 'interest', 'savings', 'interestIncome', amount(random.int(18, 45)));
      });
    }
    if (calendarMonth === 3) {
      schedule(14, () => {
        payBill(dayOf(14), 'bankFee', 'bankFees', amount(30));
      });
    }
    if (random.chance(0.35)) {
      const day = random.int(5, 22);
      schedule(day, () => {
        move(dayOf(day), 'freelance', 'bank', 'freelanceIncome', amount(random.int(150, 650)));
      });
    }

    if (month <= HISTORY_MONTHS) {
      const lastSpendDay = month === HISTORY_MONTHS ? dateOf(referenceDate) : last;
      const planned = random.int(EVERYDAY_PER_MONTH.min, EVERYDAY_PER_MONTH.max);
      const count = month === HISTORY_MONTHS ? Math.round((planned * lastSpendDay) / last) : planned;
      for (let each = 0; each < count; each += 1) {
        const day = random.int(1, lastSpendDay);
        schedule(day, () => {
          spend(dayOf(day), day, month, lastSpendDay, schedule, dayOf);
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
    dayOf: (day: number) => string,
  ): void => {
    const spending = spendingOf(random);
    const value = amount(random.int(spending.range.min, spending.range.max));
    const instrument = chooseInstrument({
      random,
      kind: spending.kind,
      month,
      value,
      balance: (key) => ledger.balance(account[key]),
      reserve,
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
      const returned = random.chance(0.5) ? value : Math.max(step, Math.round(value / 2 / step) * step);
      schedule(refundDay, () => {
        const refund = phrase(vocabulary.fixed.refund);
        ledger.post({
          date: dayOf(refundDay),
          title: refund.title,
          memo: refund.memo,
          lines: [
            { account: source, side: 'debit', amount: returned },
            { account: account[spending.expense], side: 'credit', amount: returned },
          ],
        });
        owe(instrument, month, -returned);
      });
    }
  };

  opening();
  for (let month = 0; month <= LAST_MONTH; month += 1) {
    const queue = monthEvents(month);
    while (queue.length > 0) {
      queue.sort((first, second) => first.day - second.day || first.sequence - second.sequence);
      queue.shift()?.run();
    }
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
