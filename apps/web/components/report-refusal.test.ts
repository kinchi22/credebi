import { domainError, type DomainErrorCode, type Language } from '@repo/contracts';
import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';
import { CATALOGUES } from '../server/catalogues';
import { toTrpcError } from '../server/domain-error';
import { shownOrThrow, unanswered } from '../server/report-outcome';
import { reportRefusal, type Report } from './report-refusal';

type Catalogue = (typeof CATALOGUES)[Language];

const outcomeOf = (code: DomainErrorCode) => unanswered(toTrpcError(domainError(code, 'No.')));

function shown(report: Report, language: Language, code: DomainErrorCode): string {
  const translate = createTranslator({ locale: language, messages: CATALOGUES[language] });
  const refusal = reportRefusal(report, outcomeOf(code));
  return translate(refusal.key, refusal.values);
}

const REPORTS: readonly {
  readonly report: Report;
  readonly english: string;
  readonly messageOf: (catalogue: Catalogue) => string;
}[] = [
  {
    report: 'incomeStatementTrend',
    english: 'That trend was not shown. Its amounts add up to more than an amount can hold. Check your entries for an amount that is too large.',
    messageOf: (catalogue) => catalogue.incomeStatementTrend.tooLarge,
  },
  {
    report: 'assetsAndLiabilitiesTrend',
    english: 'That trend was not shown. Its amounts add up to more than an amount can hold. Check your entries for an amount that is too large.',
    messageOf: (catalogue) => catalogue.assetsAndLiabilitiesTrend.tooLarge,
  },
  {
    report: 'incomeStatement',
    english: 'That statement was not shown. Its amounts add up to more than an amount can hold. Check your entries for an amount that is too large.',
    messageOf: (catalogue) => catalogue.incomeStatement.tooLarge,
  },
  {
    report: 'assetsAndLiabilities',
    english: 'That report was not shown. Its amounts add up to more than an amount can hold. Check your entries for an amount that is too large.',
    messageOf: (catalogue) => catalogue.assetsAndLiabilities.tooLarge,
  },
  {
    report: 'budget',
    english: 'That budget was not shown. Its amounts add up to more than an amount can hold. Check your entries and budgets for an amount that is too large.',
    messageOf: (catalogue) => catalogue.budget.periodTooLarge,
  },
  {
    report: 'budgetPlan',
    english: "That budget was not shown. Last month's amounts add up to more than an amount can hold. Check last month's entries for an amount that is too large.",
    messageOf: (catalogue) => catalogue.budget.planTooLarge,
  },
];

describe('a report whose amounts add up past what an amount can hold', () => {
  it.each(REPORTS)('says so for $report in English', ({ report, english }) => {
    expect(shown(report, 'en', 'INVALID_AMOUNT')).toBe(english);
  });

  it.each((['ko', 'ja'] as const).flatMap((language) => REPORTS.map((page) => ({ ...page, language }))))(
    'says so for $report in $language',
    ({ report, language, messageOf }) => {
      expect(shown(report, language, 'INVALID_AMOUNT')).toBe(messageOf(CATALOGUES[language]));
    },
  );

  it.each(REPORTS)('offers no retry for $report', () => {
    const answer = { outcome: outcomeOf('INVALID_AMOUNT') };

    expect(shownOrThrow(answer, 'Not loaded.')).toBe(answer);
  });
});

describe('a report asked for with an invalid request', () => {
  it.each([
    { report: 'incomeStatementTrend', guidance: 'Check the months:' },
    { report: 'assetsAndLiabilitiesTrend', guidance: 'Check the months:' },
    { report: 'incomeStatement', guidance: 'Check the day range:' },
    { report: 'assetsAndLiabilities', guidance: 'Check the date:' },
    { report: 'budget', guidance: 'Check the months:' },
    { report: 'budgetPlan', guidance: 'Check the month:' },
  ] as const)('keeps the guidance on what was asked for $report', ({ report, guidance }) => {
    expect(shown(report, 'en', 'INVALID_INPUT')).toContain(guidance);
  });

  it.each(['incomeStatementTrend', 'assetsAndLiabilitiesTrend', 'budget'] as const)(
    'names the most months %s covers',
    (report) => {
      expect(shown(report, 'en', 'INVALID_INPUT')).toContain('at most 600 months');
    },
  );
});
