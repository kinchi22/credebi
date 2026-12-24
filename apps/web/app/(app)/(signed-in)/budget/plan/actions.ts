'use server';

import { revalidatePath } from 'next/cache';
import { keepBudget, type BudgetSave } from '../../../../../server/budget';
import { createContext } from '../../../../../server/context';
import { BUDGET_PATH } from '../../../../../server/return-path';
import { createCaller } from '../../../../../server/root-router';

export async function saveBudget(request: unknown): Promise<BudgetSave> {
  const caller = createCaller(await createContext());
  const saved = await keepBudget((input) => caller.budget.save(input), request);
  if (saved.outcome === 'saved') {
    revalidatePath(BUDGET_PATH);
  }
  return saved;
}
