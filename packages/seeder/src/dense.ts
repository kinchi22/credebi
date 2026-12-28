import {
  domainError,
  err,
  ok,
  type DomainError,
  type Language,
  type Money,
  type Result,
} from '@repo/contracts';
import { calendarMonth, daysAfter, monthsAfter } from '@repo/core/entries';
import { type LogicalBooks } from './books';
import { recentBudgets } from './budgets';
import { createDenseActions, type DenseActions } from './dense-actions';
import { buildDenseChart } from './dense-chart';
import { fixedEventsIn, MOST_FIXED_ENTRIES_PER_MONTH } from './dense-schedule';
import { createDenomination, type Denomination } from './denomination';
import { createLedger, type Ledger } from './ledger';
import { createLogicalIds } from './logical-ids';
import { createMonthFrame, runInDayOrder, type Event } from './month-frame';
import { createRandom, type Random } from './random';
import { firstWording, monthly, templatesOf } from './templates';
import { checkVolume, type Volume } from './volume';
import { VOCABULARY } from './vocabulary';

export type DenseInput = {
  readonly seed: number;
  readonly referenceDate: string;
  readonly language: Language;
  readonly volume: Volume;
  readonly templates?: boolean;
  readonly budgets?: boolean;
};

const AVERAGE_EVERYDAY_AMOUNT = 30;
const FIXED_OUTFLOW = 4000;
const INCOME_MARGIN = { numerator: 27, denominator: 20 } as const;

type MonthPlan = {
  readonly startsOn: string;
  readonly referenceDate: string;
  readonly everydayPerMonth: number;
  readonly random: Random;
  readonly actions: DenseActions;
};

function eventsOfMonth(month: number, plan: MonthPlan): Event[] {
  const frame = createMonthFrame(plan.startsOn, month, plan.referenceDate);
  for (const { key, day } of fixedEventsIn({ month, calendar: frame.calendar })) {
    frame.schedule(day, () => {
      plan.actions.fixed[key](frame.dateOn(day), month);
    });
  }
  const lastDay = frame.lastDayUpTo(plan.referenceDate);
  const count = frame.prorate(plan.everydayPerMonth, lastDay);
  for (let each = 0; each < count; each += 1) {
    const day = plan.random.int(1, lastDay);
    frame.schedule(day, () => {
      plan.actions.spend(frame.dateOn(day), month, true);
    });
  }
  return frame.events;
}

function topUp(missing: number, months: number, plan: MonthPlan): void {
  for (let each = 0; each < missing; each += 1) {
    const month = plan.random.int(0, months - 1);
    const frame = createMonthFrame(plan.startsOn, month);
    const day = plan.random.int(1, frame.lastDayUpTo(plan.referenceDate));
    plan.actions.spend(frame.dateOn(day), month, false);
  }
}

function plannedSalary(everydayPerMonth: number, ledger: Ledger, { amount, scaled }: Denomination): Money {
  const spending = scaled(amount(AVERAGE_EVERYDAY_AMOUNT), everydayPerMonth, 1);
  return scaled(ledger.add(amount(FIXED_OUTFLOW), spending), INCOME_MARGIN.numerator, INCOME_MARGIN.denominator);
}

export function generateDense({
  seed,
  referenceDate,
  language,
  volume,
  templates: withTemplates = false,
  budgets: withBudgets = false,
}: DenseInput): Result<LogicalBooks, DomainError> {
  const checked = checkVolume(volume);
  if (!checked.ok) {
    return checked;
  }
  const { months, accounts, entries } = checked.value;
  const startsOn = monthsAfter(calendarMonth(referenceDate).from, 1 - months);
  const ids = createLogicalIds();
  const chart = buildDenseChart(startsOn, language, ids, { months, accounts });
  if (!chart.ok) {
    return chart;
  }
  const random = createRandom(seed);
  const ledger = createLedger({ accounts: chart.value.accounts, referenceDate, random, ids });
  const everydayPerMonth = Math.floor((entries - MOST_FIXED_ENTRIES_PER_MONTH * months) / months);
  const denomination = createDenomination(language, ledger);
  const actions = createDenseActions({
    ledger,
    denomination,
    chart: chart.value,
    random,
    vocabulary: VOCABULARY[language],
    salary: plannedSalary(everydayPerMonth, ledger, denomination),
  });
  const plan: MonthPlan = { startsOn, referenceDate, everydayPerMonth, random, actions };

  actions.opening(startsOn);
  for (let month = 0; month < months; month += 1) {
    runInDayOrder(eventsOfMonth(month, plan));
  }
  const missing = entries - ledger.posted().length;
  if (missing < 0) {
    return err(domainError('INVALID_INPUT', 'The books came out larger than the Entries asked for.'));
  }
  topUp(missing, months, plan);

  const finished = ledger.finish();
  if (!finished.ok) {
    return finished;
  }
  const { account } = chart.value;
  const { amount } = denomination;
  const vocabulary = VOCABULARY[language];
  const templates = withTemplates
    ? templatesOf(
        [
          {
            ...vocabulary.dense.events.mortgage,
            repeat: monthly(startsOn, { weekend: 'after' }),
            lines: [
              { account: account.mortgage, side: 'debit', amount: null },
              { account: account.mortgageInterest, side: 'debit', amount: null },
              { account: account.bankDeposits, side: 'credit', amount: null },
            ],
          },
          {
            ...firstWording(vocabulary.fixed.internet),
            repeat: monthly(daysAfter(startsOn, 4)),
            lines: [
              { account: account.internet, side: 'debit', amount: amount(55) },
              { account: account.bankDeposits, side: 'credit', amount: amount(55) },
            ],
          },
          {
            ...firstWording(vocabulary.fixed.phone),
            repeat: monthly(daysAfter(startsOn, 5)),
            lines: [
              { account: account.phone, side: 'debit', amount: amount(60) },
              { account: account.bankDeposits, side: 'credit', amount: amount(60) },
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
            ...firstWording(vocabulary.spending.groceries),
            lines: [
              { account: account.food, side: 'debit', amount: null },
              { account: account.bankDeposits, side: 'credit', amount: null },
            ],
          },
        ],
        chart.value.accounts,
        ids,
      )
    : ok([]);
  if (!templates.ok) {
    return templates;
  }
  const budgets = withBudgets
    ? recentBudgets({
        chart: chart.value,
        entries: finished.value,
        referenceDate,
        unbudgeted: [account.unrealized.id, account.propertyTax.id, account.maintenance.id],
        language,
      })
    : ok([]);
  if (!budgets.ok) {
    return budgets;
  }
  return ok({
    startsOn,
    starting: chart.value.starting,
    added: chart.value.added,
    entries: finished.value,
    templates: templates.value,
    budgets: budgets.value,
  });
}
