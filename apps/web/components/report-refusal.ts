import { MOST_RANGE_MONTHS } from '@repo/core/entries';
import { type Unanswered } from '../server/report-outcome';

const RANGE_VALUES = { most: String(MOST_RANGE_MONTHS) };

const REFUSALS = {
  incomeStatement: {
    refused: 'incomeStatement.refused',
    tooLarge: 'incomeStatement.tooLarge',
  },
  incomeStatementTrend: {
    refused: 'incomeStatementTrend.refused',
    tooLarge: 'incomeStatementTrend.tooLarge',
  },
  assetsAndLiabilities: {
    refused: 'assetsAndLiabilities.refused',
    tooLarge: 'assetsAndLiabilities.tooLarge',
  },
  assetsAndLiabilitiesTrend: {
    refused: 'assetsAndLiabilitiesTrend.refused',
    tooLarge: 'assetsAndLiabilitiesTrend.tooLarge',
  },
  budget: {
    refused: 'budget.periodRefused',
    tooLarge: 'budget.periodTooLarge',
  },
  accountTrend: {
    refused: 'entrySearch.refused',
    tooLarge: 'accountTrend.tooLarge',
  },
  budgetPlan: {
    refused: 'budget.refused',
    tooLarge: 'budget.planTooLarge',
  },
} as const;

export type Report = keyof typeof REFUSALS;

type Refusal = {
  readonly key: (typeof REFUSALS)[Report]['refused' | 'tooLarge'];
  readonly values: typeof RANGE_VALUES;
};

export function reportRefusal(report: Report, outcome: Unanswered): Refusal {
  return { key: REFUSALS[report][outcome === 'tooLarge' ? 'tooLarge' : 'refused'], values: RANGE_VALUES };
}
