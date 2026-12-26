'use server';

import { type BudgetAnswer } from '../../../../server/budget';
import { createContext } from '../../../../server/context';
import { answerDefaultMonthRange } from '../../../../server/month-range';
import { BUDGET_PATH } from '../../../../server/return-path';
import { createCaller } from '../../../../server/root-router';
import { withSectionFault } from '../../../../server/section-fault-request';
import { orSignIn } from '../../../../server/sign-in-redirect';

export async function showDefaultPeriod(range: unknown): Promise<BudgetAnswer> {
  const caller = createCaller(await createContext());
  return withSectionFault('budget.report', () =>
    answerDefaultMonthRange((asked) => orSignIn(caller.budget.report(asked), BUDGET_PATH), range),
  );
}
