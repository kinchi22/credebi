import { type AssetsAndLiabilitiesTrendOutput, type MonthRangeQuery } from '@repo/contracts';
import { type MonthRangeAnswer } from './month-range';

export type ShowAssetsAndLiabilitiesTrend = (
  range: MonthRangeQuery,
) => Promise<AssetsAndLiabilitiesTrendOutput>;

export type AssetsAndLiabilitiesTrendAnswer = MonthRangeAnswer<AssetsAndLiabilitiesTrendOutput>;

export type DefaultTrend = {
  readonly answer: AssetsAndLiabilitiesTrendAnswer;
  readonly shownSeriesIds: readonly string[];
};
