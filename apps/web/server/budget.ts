import {
  budgetQuerySchema,
  parseBudgetQuery,
  saveBudgetInputSchema,
  type BudgetPlanOutput,
  type BudgetQuery,
  type BudgetReportOutput,
  type SaveBudgetRequest,
  type SearchQuery,
} from '@repo/contracts';
import { fromTrpcError } from './domain-error';
import { parsedOrEmpty, unanswered, type Unanswered } from './report-outcome';

export type ShowBudgetReport = (query: BudgetQuery) => Promise<BudgetReportOutput>;

export type ShowBudgetPlan = (query: BudgetQuery) => Promise<BudgetPlanOutput>;

export type BudgetAnswer =
  | { readonly outcome: 'answered'; readonly month: string; readonly report: BudgetReportOutput }
  | { readonly outcome: Unanswered; readonly month?: string };

export type BudgetPlanAnswer =
  | { readonly outcome: 'answered'; readonly month: string; readonly plan: BudgetPlanOutput }
  | { readonly outcome: Unanswered; readonly month?: string };

export type BudgetSave = { readonly outcome: 'saved' } | { readonly outcome: 'rejected' };

export function monthOfQuery(query: SearchQuery): string | undefined {
  return parsedOrEmpty(parseBudgetQuery(query)).month;
}

export async function answerBudget(show: ShowBudgetReport, query: SearchQuery): Promise<BudgetAnswer> {
  const asked = parseBudgetQuery(query);
  if (!asked.ok) {
    return { outcome: 'refused' };
  }

  const { month } = asked.value;
  try {
    return { outcome: 'answered', month, report: await show(asked.value) };
  } catch (thrown) {
    return { outcome: unanswered(thrown), month };
  }
}

export async function answerDefaultMonth(show: ShowBudgetReport, month: unknown): Promise<BudgetAnswer> {
  const parsed = budgetQuerySchema.safeParse({ month });
  return parsed.success ? answerBudget(show, parsed.data) : { outcome: 'refused' };
}

export async function answerBudgetPlan(show: ShowBudgetPlan, query: SearchQuery): Promise<BudgetPlanAnswer> {
  const asked = parseBudgetQuery(query);
  if (!asked.ok) {
    return { outcome: 'refused' };
  }

  const { month } = asked.value;
  try {
    return { outcome: 'answered', month, plan: await show(asked.value) };
  } catch (thrown) {
    return { outcome: unanswered(thrown), month };
  }
}

export async function keepBudget(
  save: (request: SaveBudgetRequest) => Promise<void>,
  request: unknown,
): Promise<BudgetSave> {
  const parsed = saveBudgetInputSchema.safeParse(request);
  if (!parsed.success) {
    return { outcome: 'rejected' };
  }

  try {
    await save(parsed.data);
  } catch (thrown) {
    fromTrpcError(thrown);
    return { outcome: 'rejected' };
  }
  return { outcome: 'saved' };
}
