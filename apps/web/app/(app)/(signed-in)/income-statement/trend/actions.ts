'use server';

import { trendUnitSchema, type IncomeStatementTrendOutput } from '@repo/contracts';
import { createContext } from '../../../../../server/context';
import { answerDefaultMonthRange, type MonthRangeAnswer } from '../../../../../server/month-range';
import { INCOME_STATEMENT_TREND_PATH } from '../../../../../server/return-path';
import { createCaller } from '../../../../../server/root-router';
import { withSectionFault } from '../../../../../server/section-fault-request';
import { orSignIn } from '../../../../../server/sign-in-redirect';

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
        orSignIn(caller.entries.incomeStatementTrend({ ...months, unit: asked.data }), INCOME_STATEMENT_TREND_PATH),
      range,
    ),
  );
}
