import { z } from 'zod';
import {
  accountGroupIdSchema,
  accountIdSchema,
  accountTypeSchema,
  type AccountGroupId,
  type AccountId,
} from './accounts';
import { type Brand } from './brand';
import { calendarDaySchema, calendarMonthSchema } from './calendar';
import { DOMAIN_ERROR_CODES, domainError, type DomainError } from './errors';
import { uuidV7Schema } from './id';
import { moneySchema, type Money } from './money';
import { err, ok, type Result } from './result';
import { entryFormModeSchema, type EntryFormMode } from './settings';

export type EntryId = Brand<string, 'EntryId'>;
export const entryIdSchema = uuidV7Schema.transform((id): EntryId => id as EntryId);

export const sideSchema = z.enum(['debit', 'credit']);
export type Side = z.infer<typeof sideSchema>;

export const entryDateSchema = calendarDaySchema;

export const entryLineSchema = z.object({
  account: z.string(),
  side: sideSchema,
  amount: moneySchema,
});

export type EntryLineInput = z.infer<typeof entryLineSchema>;

export const postedLineSchema = z.object({
  account: accountIdSchema,
  accountName: z.string(),
  side: sideSchema,
  amount: moneySchema,
});

export type PostedLine = z.infer<typeof postedLineSchema>;

export const postEntryInputSchema = z.object({
  entryDate: entryDateSchema,
  title: z.string(),
  memo: z.string(),
  lines: z.array(entryLineSchema),
});

export type PostEntryInput = z.infer<typeof postEntryInputSchema>;

export const addEntryInputSchema = postEntryInputSchema.extend({
  confirmedRepeat: z.boolean().default(false),
});

export const REQUEST_KEY_MAX_LENGTH = 255;

export const requestKeySchema = z.string().min(1).max(REQUEST_KEY_MAX_LENGTH);

export const createEntryInputSchema = postEntryInputSchema.extend({
  title: z.string().default(''),
  memo: z.string().default(''),
  requestKey: requestKeySchema.optional(),
});

export const deleteEntryInputSchema = z.object({
  id: entryIdSchema,
});

export type DeleteEntryInput = z.infer<typeof deleteEntryInputSchema>;

export const deleteEntriesInputSchema = z.object({
  ids: z.array(entryIdSchema).min(1),
});

export type DeleteEntriesInput = z.infer<typeof deleteEntriesInputSchema>;

export const entriesChangeSchema = z
  .object({
    entryDate: entryDateSchema.optional(),
    title: z.string().optional(),
    memo: z.string().optional(),
    accountReplacement: z.object({ from: accountIdSchema, to: accountIdSchema }).optional(),
  })
  .refine((change) => Object.values(change).some((value) => value !== undefined));

export const editEntriesInputSchema = z.object({
  ids: z.array(entryIdSchema).min(1),
  change: entriesChangeSchema,
});

export type EditEntriesInput = z.infer<typeof editEntriesInputSchema>;

export type RefusedEntry = {
  readonly id: EntryId;
  readonly error: DomainError;
  readonly inactive?: readonly string[] | undefined;
  readonly meetsOnBothSides?: boolean | undefined;
};

export const refusedEntriesSchema = z.object({
  refused: z.array(
    z.object({
      id: entryIdSchema,
      code: z.enum(DOMAIN_ERROR_CODES),
      inactive: z.array(z.string()).readonly().optional(),
      meetsOnBothSides: z.boolean().optional(),
    }),
  ),
});

export type RefusedEntries = z.infer<typeof refusedEntriesSchema>;

export const editedEntriesSchema = refusedEntriesSchema.extend({
  changed: z.number().int().nonnegative(),
});

export const editEntryInputSchema = postEntryInputSchema.extend({
  id: entryIdSchema,
});

export type EditEntryInput = z.infer<typeof editEntryInputSchema>;

export const correctEntryInputSchema = createEntryInputSchema
  .omit({ requestKey: true })
  .extend({ id: entryIdSchema });

export const postedEntrySchema = z.object({
  id: entryIdSchema,
  entryDate: entryDateSchema,
  title: z.string(),
  memo: z.string(),
  lines: z.array(postedLineSchema),
  total: moneySchema,
  createdAt: z.iso.datetime(),
});

export type PostedEntry = z.infer<typeof postedEntrySchema>;

export const addedEntrySchema = z.object({
  outcome: z.enum(['posted', 'repeated']),
  entry: postedEntrySchema,
});

export function toPostedEntry(entry: {
  readonly id: EntryId;
  readonly entryDate: string;
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly {
    readonly account: AccountId;
    readonly accountName: string;
    readonly side: Side;
    readonly amount: Money;
  }[];
  readonly total: Money;
  readonly createdAt: Date;
}): PostedEntry {
  return {
    id: entry.id,
    entryDate: entry.entryDate,
    title: entry.title,
    memo: entry.memo,
    lines: entry.lines.map((line) => ({
      account: line.account,
      accountName: line.accountName,
      side: line.side,
      amount: line.amount,
    })),
    total: entry.total,
    createdAt: entry.createdAt.toISOString(),
  };
}

export const loggedEntrySchema = postedEntrySchema.extend({
  enteredAt: z.iso.datetime(),
});

export type LoggedEntry = z.infer<typeof loggedEntrySchema>;

export function toLoggedEntry(entry: Parameters<typeof toPostedEntry>[0] & { readonly enteredAt: Date }): LoggedEntry {
  return { ...toPostedEntry(entry), enteredAt: entry.enteredAt.toISOString() };
}

export const entryLogCursorSchema = z.object({
  enteredAt: z.iso.datetime(),
  id: entryIdSchema,
});

export type EntryLogCursorInput = z.infer<typeof entryLogCursorSchema>;

export const entryLogShownSchema = z.number().int().nonnegative();

export const entryLogInputSchema = z
  .union([
    z.strictObject({ through: entryLogCursorSchema }),
    z.strictObject({ after: entryLogCursorSchema.optional(), shown: entryLogShownSchema.default(0) }),
  ])
  .optional();

export type EntryLogInput = z.infer<typeof entryLogInputSchema>;

export const pagedListEndSchema = z.enum(['more', 'end', 'limit']);

export type PagedListEnd = z.infer<typeof pagedListEndSchema>;

export const entryLogSchema = z.object({
  entries: z.array(loggedEntrySchema),
  end: pagedListEndSchema,
});

export type EntryLogOutput = z.infer<typeof entryLogSchema>;

export const titleLineSchema = postedLineSchema.omit({ accountName: true });

export type TitleLine = z.infer<typeof titleLineSchema>;

export const suggestedAccountsSchema = z.object({
  debit: z.array(accountIdSchema),
  credit: z.array(accountIdSchema),
});

export type SuggestedAccounts = z.infer<typeof suggestedAccountsSchema>;

export const offeredTitleSchema = z.object({
  title: z.string(),
  lines: z.array(titleLineSchema),
  suggested: suggestedAccountsSchema,
});

export type OfferedTitle = z.infer<typeof offeredTitleSchema>;

export const SEARCH_CRITERIA_FIELDS = {
  from: 'from',
  to: 'to',
  account: 'account',
  title: 'title',
  memo: 'memo',
} as const;

export const searchCriteriaSchema = z.object({
  from: entryDateSchema.optional(),
  to: entryDateSchema.optional(),
  account: z.string().optional(),
  title: z.string().optional(),
  memo: z.string().optional(),
});

export type SearchCriteriaInput = z.infer<typeof searchCriteriaSchema>;

export const searchCursorSchema = z.object({
  entryDate: entryDateSchema,
  enteredAt: z.iso.datetime(),
  id: entryIdSchema,
});

export type SearchCursorInput = z.infer<typeof searchCursorSchema>;

export const searchWindowSchema = z.union([
  z.strictObject({ through: searchCursorSchema }),
  z.strictObject({ after: searchCursorSchema.optional(), shown: entryLogShownSchema.default(0) }),
]);

export type SearchWindowInput = z.infer<typeof searchWindowSchema>;

export const searchPageInputSchema = searchCriteriaSchema.extend({ window: searchWindowSchema.optional() });

export type SearchPageInput = z.infer<typeof searchPageInputSchema>;

const matchCountSchema = z.number().int().nonnegative();

export const searchPageSchema = z.object({
  entries: z.array(loggedEntrySchema),
  end: pagedListEndSchema,
  matchCount: matchCountSchema.optional(),
});

export type SearchPageOutput = z.infer<typeof searchPageSchema>;

export type SearchQuery = {
  readonly [name: string]: string | readonly string[] | undefined;
};

const asked = (value: unknown): unknown => (value === '' ? undefined : value);

export function parseSearchQuery(
  query: Readonly<Record<string, unknown>>,
): Result<SearchCriteriaInput, DomainError> {
  const parsed = searchCriteriaSchema.safeParse({
    from: asked(query[SEARCH_CRITERIA_FIELDS.from]),
    to: asked(query[SEARCH_CRITERIA_FIELDS.to]),
    account: asked(query[SEARCH_CRITERIA_FIELDS.account]),
    title: asked(query[SEARCH_CRITERIA_FIELDS.title]),
    memo: asked(query[SEARCH_CRITERIA_FIELDS.memo]),
  });

  return parsed.success
    ? ok(parsed.data)
    : err(domainError('INVALID_INPUT', 'The search criteria are malformed.'));
}

export const INCOME_STATEMENT_FIELDS = {
  from: 'from',
  to: 'to',
} as const;

export const incomeStatementQuerySchema = z.object({
  from: entryDateSchema,
  to: entryDateSchema,
});

export type IncomeStatementQuery = z.infer<typeof incomeStatementQuerySchema>;

export function parseIncomeStatementQuery(
  query: SearchQuery,
): Result<IncomeStatementQuery, DomainError> {
  const parsed = incomeStatementQuerySchema.safeParse({
    from: query[INCOME_STATEMENT_FIELDS.from],
    to: query[INCOME_STATEMENT_FIELDS.to],
  });

  return parsed.success
    ? ok(parsed.data)
    : err(domainError('INVALID_INPUT', 'The statement period is malformed.'));
}

export const ASSETS_AND_LIABILITIES_FIELDS = {
  date: 'date',
} as const;

export const assetsAndLiabilitiesQuerySchema = z.object({
  date: entryDateSchema,
});

export type AssetsAndLiabilitiesQuery = z.infer<typeof assetsAndLiabilitiesQuerySchema>;

export function parseAssetsAndLiabilitiesQuery(
  query: SearchQuery,
): Result<AssetsAndLiabilitiesQuery, DomainError> {
  const parsed = assetsAndLiabilitiesQuerySchema.safeParse({
    date: query[ASSETS_AND_LIABILITIES_FIELDS.date],
  });

  return parsed.success
    ? ok(parsed.data)
    : err(domainError('INVALID_INPUT', 'The report date is malformed.'));
}

export const MONTH_RANGE_FIELDS = {
  from: 'from',
  to: 'to',
} as const;

export const monthRangeQuerySchema = z.object({
  from: calendarMonthSchema,
  to: calendarMonthSchema,
});

export type MonthRangeQuery = z.infer<typeof monthRangeQuerySchema>;

export function parseMonthRangeQuery(
  query: SearchQuery,
): Result<MonthRangeQuery, DomainError> {
  const parsed = monthRangeQuerySchema.safeParse({
    from: query[MONTH_RANGE_FIELDS.from],
    to: query[MONTH_RANGE_FIELDS.to],
  });

  return parsed.success
    ? ok(parsed.data)
    : err(domainError('INVALID_INPUT', 'The range of months is malformed.'));
}

export const trendMonthSchema = z.object({
  month: calendarMonthSchema,
  totalAssets: moneySchema,
  totalLiabilities: moneySchema,
  netWorth: moneySchema,
});

export type TrendMonthOutput = z.infer<typeof trendMonthSchema>;

export const assetsAndLiabilitiesTrendSchema = z.object({
  months: z.array(trendMonthSchema),
  recorded: z.boolean(),
});

export type AssetsAndLiabilitiesTrendOutput = z.infer<typeof assetsAndLiabilitiesTrendSchema>;

export function toAssetsAndLiabilitiesTrend(trend: {
  readonly months: readonly TrendMonthOutput[];
  readonly recorded: boolean;
}): AssetsAndLiabilitiesTrendOutput {
  return {
    months: trend.months.map(({ month, totalAssets, totalLiabilities, netWorth }) => ({
      month,
      totalAssets,
      totalLiabilities,
      netWorth,
    })),
    recorded: trend.recorded,
  };
}

const incomeStatementAmountsSchema = z.object({
  revenue: moneySchema,
  expense: moneySchema,
  netIncome: moneySchema,
});

export type IncomeStatementAmountsOutput = z.infer<typeof incomeStatementAmountsSchema>;

export const TREND_UNIT_FIELD = 'unit';

export const trendUnitSchema = z.enum(['month', 'quarter', 'year']);

export type TrendUnit = z.infer<typeof trendUnitSchema>;

export function parseTrendUnitQuery(query: SearchQuery): Result<TrendUnit, DomainError> {
  const parsed = trendUnitSchema.default('month').safeParse(query[TREND_UNIT_FIELD]);

  return parsed.success
    ? ok(parsed.data)
    : err(domainError('INVALID_INPUT', 'The unit of the trend is unknown.'));
}

export const incomeStatementTrendQuerySchema = monthRangeQuerySchema.extend({
  unit: trendUnitSchema,
});

const incomeStatementTrendPeriodSchema = incomeStatementAmountsSchema.extend({
  from: calendarMonthSchema,
  to: calendarMonthSchema,
  partial: z.boolean(),
});

export type IncomeStatementTrendPeriodOutput = z.infer<typeof incomeStatementTrendPeriodSchema>;

export const incomeStatementTrendSchema = z.object({
  unit: trendUnitSchema,
  total: incomeStatementAmountsSchema,
  periods: z.array(incomeStatementTrendPeriodSchema),
  recorded: z.boolean(),
});

export type IncomeStatementTrendOutput = z.infer<typeof incomeStatementTrendSchema>;

export function toIncomeStatementTrend(trend: {
  readonly unit: TrendUnit;
  readonly total: IncomeStatementAmountsOutput;
  readonly periods: readonly IncomeStatementTrendPeriodOutput[];
  readonly recorded: boolean;
}): IncomeStatementTrendOutput {
  const amounts = ({ revenue, expense, netIncome }: IncomeStatementAmountsOutput): IncomeStatementAmountsOutput => ({
    revenue,
    expense,
    netIncome,
  });
  return {
    unit: trend.unit,
    total: amounts(trend.total),
    periods: trend.periods.map((period) => ({
      from: period.from,
      to: period.to,
      partial: period.partial,
      ...amounts(period),
    })),
    recorded: trend.recorded,
  };
}

export const statementAccountSchema = z.object({
  kind: z.literal('account'),
  account: accountIdSchema,
  name: z.string(),
  total: moneySchema,
});

export type StatementAccountOutput = z.infer<typeof statementAccountSchema>;

export const statementGroupSchema = z.object({
  kind: z.literal('group'),
  group: accountGroupIdSchema,
  name: z.string(),
  total: moneySchema,
  collapsed: z.boolean(),
  accounts: z.array(statementAccountSchema),
});

export type StatementGroupOutput = z.infer<typeof statementGroupSchema>;

export const statementRowSchema = z.discriminatedUnion('kind', [
  statementAccountSchema,
  statementGroupSchema,
]);

export type StatementRowOutput = z.infer<typeof statementRowSchema>;

export const statementSectionSchema = z.object({
  total: moneySchema,
  rows: z.array(statementRowSchema),
});

export type StatementSectionOutput = z.infer<typeof statementSectionSchema>;

const incomeStatementAccountSchema = statementAccountSchema.extend({ fixed: z.boolean() });

type IncomeStatementAccountOutput = z.infer<typeof incomeStatementAccountSchema>;

const incomeStatementGroupSchema = statementGroupSchema.extend({
  accounts: z.array(incomeStatementAccountSchema),
});

const incomeStatementRowSchema = z.discriminatedUnion('kind', [
  incomeStatementAccountSchema,
  incomeStatementGroupSchema,
]);

type IncomeStatementRowOutput = z.infer<typeof incomeStatementRowSchema>;

const incomeStatementSectionSchema = z.object({
  total: moneySchema,
  fixed: moneySchema,
  variable: moneySchema,
  rows: z.array(incomeStatementRowSchema),
});

type IncomeStatementSectionOutput = z.infer<typeof incomeStatementSectionSchema>;

export const incomeStatementSchema = z.object({
  revenue: incomeStatementSectionSchema,
  expense: incomeStatementSectionSchema,
  netIncome: moneySchema,
});

export type IncomeStatementOutput = z.infer<typeof incomeStatementSchema>;

export const assetsAndLiabilitiesSchema = z.object({
  assets: statementSectionSchema,
  liabilities: statementSectionSchema,
  netWorth: moneySchema,
});

export type AssetsAndLiabilitiesOutput = z.infer<typeof assetsAndLiabilitiesSchema>;

type BuiltStatementAccount = {
  readonly kind: 'account';
  readonly account: AccountId;
  readonly name: string;
  readonly total: Money;
};

type BuiltStatementRow =
  | BuiltStatementAccount
  | {
      readonly kind: 'group';
      readonly group: AccountGroupId;
      readonly name: string;
      readonly total: Money;
      readonly collapsed: boolean;
      readonly accounts: readonly BuiltStatementAccount[];
    };

type BuiltStatementSection = {
  readonly total: Money;
  readonly rows: readonly BuiltStatementRow[];
};

const toStatementAccount = ({
  kind,
  account,
  name,
  total,
}: BuiltStatementAccount): StatementAccountOutput => ({ kind, account, name, total });

type BuiltStatementGroup<Account> = Omit<Extract<BuiltStatementRow, { readonly kind: 'group' }>, 'accounts'> & {
  readonly accounts: readonly Account[];
};

const toRowWith =
  <Account extends BuiltStatementAccount, Output>(toAccount: (account: Account) => Output) =>
  (row: Account | BuiltStatementGroup<Account>) =>
    row.kind === 'account'
      ? toAccount(row)
      : {
          kind: row.kind,
          group: row.group,
          name: row.name,
          total: row.total,
          collapsed: row.collapsed,
          accounts: row.accounts.map(toAccount),
        };

const toStatementRow = toRowWith(toStatementAccount);

const toStatementSection = ({ total, rows }: BuiltStatementSection): StatementSectionOutput => ({
  total,
  rows: rows.map(toStatementRow),
});

type BuiltIncomeAccount = BuiltStatementAccount & { readonly fixed: boolean };

type BuiltIncomeRow = BuiltIncomeAccount | BuiltStatementGroup<BuiltIncomeAccount>;

type BuiltIncomeSection = {
  readonly total: Money;
  readonly fixed: Money;
  readonly variable: Money;
  readonly rows: readonly BuiltIncomeRow[];
};

const toIncomeAccount = (row: BuiltIncomeAccount): IncomeStatementAccountOutput => ({
  ...toStatementAccount(row),
  fixed: row.fixed,
});

const toIncomeRow: (row: BuiltIncomeRow) => IncomeStatementRowOutput = toRowWith(toIncomeAccount);

const toIncomeSection = ({ total, fixed, variable, rows }: BuiltIncomeSection): IncomeStatementSectionOutput => ({
  total,
  fixed,
  variable,
  rows: rows.map(toIncomeRow),
});

export function toIncomeStatement(statement: {
  readonly revenue: BuiltIncomeSection;
  readonly expense: BuiltIncomeSection;
  readonly netIncome: Money;
}): IncomeStatementOutput {
  return {
    revenue: toIncomeSection(statement.revenue),
    expense: toIncomeSection(statement.expense),
    netIncome: statement.netIncome,
  };
}

export function toAssetsAndLiabilities(report: {
  readonly assets: BuiltStatementSection;
  readonly liabilities: BuiltStatementSection;
  readonly netWorth: Money;
}): AssetsAndLiabilitiesOutput {
  return {
    assets: toStatementSection(report.assets),
    liabilities: toStatementSection(report.liabilities),
    netWorth: report.netWorth,
  };
}

export const ENTRY_FORM_FIELDS = {
  entryFormMode: 'entryFormMode',
  entryDate: 'entryDate',
  title: 'title',
  memo: 'memo',
  account: 'account',
  side: 'side',
  amount: 'amount',
  debitAccount: 'debitAccount',
  creditAccount: 'creditAccount',
  confirmedRepeat: 'confirmedRepeat',
} as const;

export type SubmittedFields = {
  readonly get: (name: string) => unknown;
  readonly getAll: (name: string) => readonly unknown[];
};

export const amountTextSchema = z.string().regex(/^[0-9]+$/);

export const typedAmountSchema = amountTextSchema.transform(Number).pipe(moneySchema);

export const rawFormLines: Readonly<
  Record<EntryFormMode, (form: SubmittedFields) => readonly unknown[]>
> = {
  'multi-line': (form) => {
    const accounts = form.getAll(ENTRY_FORM_FIELDS.account);
    const sides = form.getAll(ENTRY_FORM_FIELDS.side);
    const amounts = form.getAll(ENTRY_FORM_FIELDS.amount);
    const lineCount = Math.max(accounts.length, sides.length, amounts.length);
    return Array.from({ length: lineCount }, (_, index) => ({
      account: accounts[index],
      side: sides[index],
      amount: amounts[index],
    }));
  },
  'two-line': (form) => [
    {
      account: form.get(ENTRY_FORM_FIELDS.debitAccount),
      side: 'debit',
      amount: form.get(ENTRY_FORM_FIELDS.amount),
    },
    {
      account: form.get(ENTRY_FORM_FIELDS.creditAccount),
      side: 'credit',
      amount: form.get(ENTRY_FORM_FIELDS.amount),
    },
  ],
};

const entryFormSchema = z.object({
  entryDate: entryDateSchema,
  title: z.string(),
  memo: z.string(),
  lines: z.array(
    z.object({
      account: z.string(),
      side: sideSchema,
      amount: typedAmountSchema,
    }),
  ),
});

const refusedForm = (): Result<PostEntryInput, DomainError> =>
  err(domainError('INVALID_INPUT', 'The entry form is incomplete or malformed.'));

const parseEntryFormAs =
  (mode: EntryFormMode) =>
  (form: SubmittedFields): Result<PostEntryInput, DomainError> => {
    const parsed = entryFormSchema.safeParse({
      entryDate: form.get(ENTRY_FORM_FIELDS.entryDate),
      title: form.get(ENTRY_FORM_FIELDS.title),
      memo: form.get(ENTRY_FORM_FIELDS.memo),
      lines: rawFormLines[mode](form),
    });
    return parsed.success ? ok(parsed.data) : refusedForm();
  };

export const parseMultiLineEntryForm = parseEntryFormAs('multi-line');

export const parseTwoLineEntryForm = parseEntryFormAs('two-line');

const PARSE_BY_MODE: Readonly<
  Record<EntryFormMode, (form: SubmittedFields) => Result<PostEntryInput, DomainError>>
> = {
  'two-line': parseTwoLineEntryForm,
  'multi-line': parseMultiLineEntryForm,
};

export function parseEntryForm(form: SubmittedFields): Result<PostEntryInput, DomainError> {
  const mode = entryFormModeSchema.safeParse(form.get(ENTRY_FORM_FIELDS.entryFormMode));
  return mode.success ? PARSE_BY_MODE[mode.data](form) : refusedForm();
}

const balanceAccountTypeSchema = accountTypeSchema.extract(['asset', 'liability', 'equity']);

const balanceKindSchema = z.object({ figure: z.literal('balance'), accountType: balanceAccountTypeSchema });

const changeKindSchema = z.object({ figure: z.literal('change'), accountType: balanceAccountTypeSchema });

const amountKindSchema = z.object({
  figure: z.literal('amount'),
  accountType: accountTypeSchema.extract(['revenue', 'expense']),
});

const trendFigures = {
  days: z.array(z.object({ day: entryDateSchema, amount: moneySchema })),
  change: moneySchema,
};

const drawnAccountTrendSchema = z.discriminatedUnion('figure', [
  balanceKindSchema.extend({ ...trendFigures, balance: moneySchema }),
  changeKindSchema.extend(trendFigures),
  amountKindSchema.extend(trendFigures),
]);

const undrawn = { undrawn: z.enum(['sumTooLarge', 'rangeTooLong']) };

const undrawnAccountTrendSchema = z.discriminatedUnion('figure', [
  balanceKindSchema.extend(undrawn),
  changeKindSchema.extend(undrawn),
  amountKindSchema.extend(undrawn),
]);

export const accountTrendSchema = z.union([drawnAccountTrendSchema, undrawnAccountTrendSchema]).nullable();

export type DrawnAccountTrendOutput = z.infer<typeof drawnAccountTrendSchema>;

export type AccountTrendOutput = z.infer<typeof accountTrendSchema>;
