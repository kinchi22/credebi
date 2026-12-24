import {
  budgetQuerySchema,
  parseBudgetQuery,
  saveBudgetInputSchema,
  type BudgetPlanOutput,
  type BudgetQuery,
  type BudgetReportOutput,
  type DomainErrorCode,
  type SaveBudgetRequest,
  type SearchQuery,
} from '@repo/contracts';
import { fromTrpcError } from './domain-error';
import { parsedOrEmpty, unanswered, type Unanswered } from './report-outcome';

export type ShowBudgetReport = (query: BudgetQuery) => Promise<BudgetReportOutput>;

export type ShowBudgetPlan = (query: BudgetQuery) => Promise<BudgetPlanOutput>;

type MonthAnswer<Shown> =
  | { readonly outcome: 'answered'; readonly month: string; readonly shown: Shown }
  | { readonly outcome: Unanswered; readonly month?: string };

export type BudgetAnswer = MonthAnswer<BudgetReportOutput>;

export type BudgetPlanAnswer = MonthAnswer<BudgetPlanOutput>;

type Unsaved = 'refused' | 'tooLarge' | 'signedOut' | 'failed';

export type BudgetSave = { readonly outcome: 'saved' | Unsaved };

const UNSAVED: Partial<Record<DomainErrorCode, Unsaved>> = {
  INVALID_INPUT: 'refused',
  INVALID_AMOUNT: 'tooLarge',
  UNAUTHENTICATED: 'signedOut',
};

export function monthOfQuery(query: SearchQuery): string | undefined {
  return parsedOrEmpty(parseBudgetQuery(query)).month;
}

async function answerMonth<Shown>(
  show: (query: BudgetQuery) => Promise<Shown>,
  query: SearchQuery,
): Promise<MonthAnswer<Shown>> {
  const asked = parseBudgetQuery(query);
  if (!asked.ok) {
    return { outcome: 'refused' };
  }

  const { month } = asked.value;
  try {
    return { outcome: 'answered', month, shown: await show(asked.value) };
  } catch (thrown) {
    return { outcome: unanswered(thrown), month };
  }
}

export function answerBudget(show: ShowBudgetReport, query: SearchQuery): Promise<BudgetAnswer> {
  return answerMonth(show, query);
}

export async function answerDefaultMonth(show: ShowBudgetReport, month: unknown): Promise<BudgetAnswer> {
  const parsed = budgetQuerySchema.safeParse({ month });
  return parsed.success ? answerBudget(show, parsed.data) : { outcome: 'refused' };
}

export function answerBudgetPlan(show: ShowBudgetPlan, query: SearchQuery): Promise<BudgetPlanAnswer> {
  return answerMonth(show, query);
}

export async function keepBudget(
  save: (request: SaveBudgetRequest) => Promise<void>,
  request: unknown,
): Promise<BudgetSave> {
  const parsed = saveBudgetInputSchema.safeParse(request);
  if (!parsed.success) {
    return { outcome: 'failed' };
  }

  try {
    await save(parsed.data);
  } catch (thrown) {
    return { outcome: UNSAVED[fromTrpcError(thrown).code] ?? 'failed' };
  }
  return { outcome: 'saved' };
}
