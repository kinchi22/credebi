'use server';

import { TREND_UNIT_FIELD, trendUnitSchema, type IncomeStatementTrendOutput, type TrendUnit } from '@repo/contracts';
import { createContext } from '../../../../../server/context';
import { answerDefaultMonthRange, type MonthRangeAnswer } from '../../../../../server/month-range';
import { INCOME_STATEMENT_TREND_PATH, pathWithQuery } from '../../../../../server/return-path';
import { createCaller } from '../../../../../server/root-router';
import { withSectionFault } from '../../../../../server/section-fault-request';
import { orSignIn } from '../../../../../server/sign-in-redirect';

const pathOf = (unit: TrendUnit): string =>
  unit === 'month'
    ? INCOME_STATEMENT_TREND_PATH
    : pathWithQuery(INCOME_STATEMENT_TREND_PATH, { [TREND_UNIT_FIELD]: unit });

export async function showDefaultIncomeStatementTrendRange(
  range: unknown,
  unit: unknown,
): Promise<MonthRangeAnswer<IncomeStatementTrendOutput>> {
  const asked = trendUnitSchema.safeParse(unit);
  if (!asked.success) {
    return { outcome: 'refused', range: {} };
  }
  const caller = createCaller(await createContext());
  return withSectionFault('income-statement-trend.report', () =>
    answerDefaultMonthRange(
      (months) =>
        orSignIn(caller.entries.incomeStatementTrend({ ...months, unit: asked.data }), pathOf(asked.data)),
      range,
    ),
  );
}
