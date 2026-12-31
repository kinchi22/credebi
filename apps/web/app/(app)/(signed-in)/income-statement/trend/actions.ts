'use server';

import { type IncomeStatementTrendOutput } from '@repo/contracts';
import { createContext } from '../../../../../server/context';
import { answerDefaultMonthRange, type MonthRangeAnswer } from '../../../../../server/month-range';
import { INCOME_STATEMENT_TREND_PATH } from '../../../../../server/return-path';
import { createCaller } from '../../../../../server/root-router';
import { withSectionFault } from '../../../../../server/section-fault-request';
import { orSignIn } from '../../../../../server/sign-in-redirect';

export async function showDefaultIncomeStatementTrendRange(
  range: unknown,
): Promise<MonthRangeAnswer<IncomeStatementTrendOutput>> {
  const caller = createCaller(await createContext());
  return withSectionFault('income-statement-trend.report', () =>
    answerDefaultMonthRange(
      (asked) => orSignIn(caller.entries.incomeStatementTrend(asked), INCOME_STATEMENT_TREND_PATH),
      range,
    ),
  );
}
