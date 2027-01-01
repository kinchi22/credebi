import { domainError, type DomainErrorCode, type Language } from '@repo/contracts';
import { NextIntlClientProvider } from 'next-intl';
import { createElement, type ComponentProps, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { answerAssetsAndLiabilities } from '../server/assets-and-liabilities';
import { answerBudgetPlan } from '../server/budget';
import { CATALOGUES } from '../server/catalogues';
import { toTrpcError } from '../server/domain-error';
import { answerIncomeStatement } from '../server/income-statement';
import { answerMonthRange } from '../server/month-range';
import { shownOrThrow } from '../server/report-outcome';
import { AssetsAndLiabilitiesOutcome } from './assets-and-liabilities-tables';
import { AssetsAndLiabilitiesTrendOutcome } from './assets-and-liabilities-trend-outcome';
import { BudgetPlanRefusal } from './budget-plan-refusal';
import { BudgetOutcome } from './budget-tables';
import { IncomeStatementOutcome } from './income-statement-tables';
import { IncomeStatementTrendOutcome } from './income-statement-trend-outcome';
import { DANGER_TEXT } from './text-classes';

type Catalogue = (typeof CATALOGUES)[Language];

const MONTHS = { from: '2026-06', to: '2026-07' };
const keep = (): Promise<void> => Promise.resolve();

const refusedWith = (code: DomainErrorCode) => (): Promise<never> =>
  Promise.reject(toTrpcError(domainError(code, 'No.')));

const answered = async <Answer extends { readonly outcome: string }>(answer: Promise<Answer>) =>
  shownOrThrow(await answer, 'Not loaded.');

const PAGES: Readonly<Record<string, (code: DomainErrorCode) => Promise<ReactNode>>> = {
  'Income statement trend': async (code) =>
    createElement(IncomeStatementTrendOutcome, {
      answer: await answered(answerMonthRange(refusedWith(code), MONTHS)),
      series: { shown: [], keep },
    }),
  'Assets and liabilities trend': async (code) =>
    createElement(AssetsAndLiabilitiesTrendOutcome, {
      answer: await answered(answerMonthRange(refusedWith(code), MONTHS)),
      lines: { shown: [], keep },
    }),
  'Income statement': async (code) =>
    createElement(IncomeStatementOutcome, {
      answer: await answered(answerIncomeStatement(refusedWith(code), { from: '2026-06-01', to: '2026-06-30' })),
      keep,
    }),
  'Assets and liabilities': async (code) =>
    createElement(AssetsAndLiabilitiesOutcome, {
      answer: await answered(answerAssetsAndLiabilities(refusedWith(code), { date: '2026-06-30' })),
      keep,
    }),
  'Budget page': async (code) =>
    createElement(BudgetOutcome, { answer: await answered(answerMonthRange(refusedWith(code), MONTHS)), keep }),
  'Budget plan': async (code) => {
    const answer = await answered(answerBudgetPlan(refusedWith(code), { month: '2026-06' }));
    return createElement(BudgetPlanRefusal, { outcome: answer.outcome === 'answered' ? 'unavailable' : answer.outcome });
  },
};

async function shown(page: string, language: Language, code: DomainErrorCode): Promise<string> {
  const node = await PAGES[page]?.(code);
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, { locale: language, messages: CATALOGUES[language] as NonNullable<ComponentProps<typeof NextIntlClientProvider>['messages']>, timeZone: 'UTC', children: node }),
  );
}

const alert = (message: string): string =>
  `<p role="alert" class="${DANGER_TEXT}">${message.replaceAll("'", '&#x27;')}</p>`;

const ENGLISH: Readonly<Record<string, string>> = {
  'Income statement trend': 'That trend was not shown. Its amounts add up to more than an amount can hold. Check your entries for an amount that is too large.',
  'Assets and liabilities trend': 'That trend was not shown. Its amounts add up to more than an amount can hold. Check your entries for an amount that is too large.',
  'Income statement': 'That statement was not shown. Its amounts add up to more than an amount can hold. Check your entries for an amount that is too large.',
  'Assets and liabilities': 'That report was not shown. Its amounts add up to more than an amount can hold. Check your entries for an amount that is too large.',
  'Budget page': 'That budget was not shown. Its amounts add up to more than an amount can hold. Check your entries and budgets for an amount that is too large.',
  'Budget plan': "That budget was not shown. Last month's amounts add up to more than an amount can hold. Check last month's entries for an amount that is too large.",
};

const TRANSLATED: Readonly<Record<string, (catalogue: Catalogue) => string>> = {
  'Income statement trend': (catalogue) => catalogue.incomeStatementTrend.tooLarge,
  'Assets and liabilities trend': (catalogue) => catalogue.assetsAndLiabilitiesTrend.tooLarge,
  'Income statement': (catalogue) => catalogue.incomeStatement.tooLarge,
  'Assets and liabilities': (catalogue) => catalogue.assetsAndLiabilities.tooLarge,
  'Budget page': (catalogue) => catalogue.budget.periodTooLarge,
  'Budget plan': (catalogue) => catalogue.budget.planTooLarge,
};

describe('a report whose amounts add up past what an amount can hold', () => {
  it.each(Object.entries(ENGLISH))('says so on the %s, as an alert with nothing to retry', async (page, message) => {
    expect(await shown(page, 'en', 'INVALID_AMOUNT')).toBe(alert(message));
  });

  it.each(
    (['ko', 'ja'] as const).flatMap((language) =>
      Object.entries(TRANSLATED).map(([page, messageOf]) => ({ language, page, messageOf })),
    ),
  )('says so on the $page in $language', async ({ language, page, messageOf }) => {
    expect(await shown(page, language, 'INVALID_AMOUNT')).toBe(alert(messageOf(CATALOGUES[language])));
  });

  it.each(Object.keys(PAGES))('keeps the guidance on the dates of an invalid request on the %s', async (page) => {
    const markup = await shown(page, 'en', 'INVALID_INPUT');

    expect(markup).toMatch(/Check the (day range|date|months?):/);
  });
});
