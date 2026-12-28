import { z } from 'zod';
import { accountGroupIdSchema, accountIdSchema, type AccountGroupId, type AccountId } from './accounts';
import { calendarMonthSchema } from './calendar';
import { type SearchQuery } from './entries';
import { domainError, type DomainError } from './errors';
import { moneySchema, type Money } from './money';
import { err, ok, type Result } from './result';

export const BUDGET_FIELDS = { month: 'month' } as const;

export const budgetQuerySchema = z.object({ month: calendarMonthSchema });

export type BudgetQuery = z.infer<typeof budgetQuerySchema>;

export function parseBudgetQuery(query: SearchQuery): Result<BudgetQuery, DomainError> {
  const parsed = budgetQuerySchema.safeParse({ month: query[BUDGET_FIELDS.month] });
  return parsed.success ? ok(parsed.data) : err(domainError('INVALID_INPUT', 'The month is malformed.'));
}

const figuresSchema = z.object({ budget: moneySchema, actual: moneySchema });

const budgetAccountSchema = figuresSchema
  .extend({
    kind: z.literal('account'),
    account: accountIdSchema,
    name: z.string(),
  })
  .extend({ fixed: z.boolean() });

const budgetGroupSchema = figuresSchema.extend({
  kind: z.literal('group'),
  group: accountGroupIdSchema,
  name: z.string(),
  collapsed: z.boolean(),
  accounts: z.array(budgetAccountSchema),
});

const budgetSectionSchema = figuresSchema.extend({
  fixed: figuresSchema,
  variable: figuresSchema,
  rows: z.array(z.discriminatedUnion('kind', [budgetAccountSchema, budgetGroupSchema])),
});

export const budgetReportSchema = z.object({
  revenue: budgetSectionSchema,
  expense: budgetSectionSchema,
  netIncome: figuresSchema,
});

export type BudgetReportOutput = z.infer<typeof budgetReportSchema>;
export type BudgetSectionOutput = z.infer<typeof budgetSectionSchema>;

const planAccountSchema = z.object({
  kind: z.literal('account'),
  account: accountIdSchema,
  name: z.string(),
  budget: moneySchema,
  lastBudget: moneySchema,
  lastActual: moneySchema,
});

const planGroupSchema = z.object({
  kind: z.literal('group'),
  group: accountGroupIdSchema,
  name: z.string(),
  accounts: z.array(planAccountSchema),
});

const planRowsSchema = z.array(z.discriminatedUnion('kind', [planAccountSchema, planGroupSchema]));

export const budgetPlanSchema = z.object({
  revenue: planRowsSchema,
  expense: planRowsSchema,
  hasLastMonth: z.boolean(),
});

export type BudgetPlanOutput = z.infer<typeof budgetPlanSchema>;

export const saveBudgetInputSchema = budgetQuerySchema.extend({
  amounts: z.array(z.object({ account: accountIdSchema, amount: moneySchema })),
});

export const setBudgetsInputSchema = saveBudgetInputSchema.extend({
  amounts: saveBudgetInputSchema.shape.amounts.min(1),
});

export type SaveBudgetRequest = z.input<typeof saveBudgetInputSchema>;

type BuiltAccount<Extra> = {
  readonly kind: 'account';
  readonly account: AccountId;
  readonly name: string;
} & Extra;

type BuiltGroup<Extra> = {
  readonly kind: 'group';
  readonly group: AccountGroupId;
  readonly name: string;
  readonly accounts: readonly BuiltAccount<Extra>[];
} & Extra;

type Figures = { readonly budget: Money; readonly actual: Money };

type BuiltBudgetAccount = BuiltAccount<Figures & { readonly fixed: boolean }>;

type BuiltBudgetGroup = Omit<BuiltGroup<Figures>, 'accounts'> & {
  readonly collapsed: boolean;
  readonly accounts: readonly BuiltBudgetAccount[];
};

type BuiltSection = Figures & {
  readonly fixed: Figures;
  readonly variable: Figures;
  readonly rows: readonly (BuiltBudgetAccount | BuiltBudgetGroup)[];
};

type PlanFigures = { readonly budget: Money; readonly lastBudget: Money; readonly lastActual: Money };

type BuiltPlanRows = readonly (
  | BuiltAccount<PlanFigures>
  | {
      readonly kind: 'group';
      readonly group: AccountGroupId;
      readonly name: string;
      readonly accounts: readonly BuiltAccount<PlanFigures>[];
    }
)[];

export function toBudgetReport(report: {
  readonly revenue: BuiltSection;
  readonly expense: BuiltSection;
  readonly netIncome: Figures;
}): BudgetReportOutput {
  return budgetReportSchema.parse(report);
}

export function toBudgetPlan(plan: {
  readonly revenue: BuiltPlanRows;
  readonly expense: BuiltPlanRows;
  readonly hasLastMonth: boolean;
}): BudgetPlanOutput {
  return budgetPlanSchema.parse(plan);
}
