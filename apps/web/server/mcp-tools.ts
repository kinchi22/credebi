import {
  type CallToolResult,
  type McpServer,
  type StandardSchemaWithJSON,
  type ToolAnnotations,
} from '@modelcontextprotocol/server';
import {
  assetsAndLiabilitiesQuerySchema,
  budgetQuerySchema,
  canBeFixed,
  correctEntryInputSchema,
  createEntryInputSchema,
  deleteEntryInputSchema,
  domainError,
  entryIdSchema,
  entryLineSchema,
  err,
  incomeStatementQuerySchema,
  ok,
  parseSearchQuery,
  searchCriteriaSchema,
  setBudgetsInputSchema,
  toAssetsAndLiabilities,
  toBudgetReport,
  toChart,
  toIncomeStatement,
  toPostedEntry,
  type ChartNodeOutput,
  type AccountOutput,
  type BudgetReportOutput,
  type DomainError,
  type IncomeStatementOutput,
  type Result,
  type Scope,
} from '@repo/contracts';
import {
  type AuthContext,
  type DeleteEntry,
  type Logger,
  type EditEntry,
  type GetAssetsAndLiabilities,
  type GetBudgetReport,
  type GetChart,
  type GetIncomeStatement,
  type PostEntry,
  type SearchEntries,
  type SetBudgets,
} from '@repo/core';
import { SEARCH_LIMIT } from '@repo/core/entries';
import { z } from 'zod';
import { reportUnexpected } from './unexpected-failure';

export type ToolDependencies = {
  readonly logger: Logger;
  readonly getChart: GetChart;
  readonly searchEntries: SearchEntries;
  readonly getAssetsAndLiabilities: GetAssetsAndLiabilities;
  readonly getIncomeStatement: GetIncomeStatement;
  readonly getBudgetReport: GetBudgetReport;
  readonly postEntry: PostEntry;
  readonly editEntry: EditEntry;
  readonly deleteEntry: DeleteEntry;
  readonly setBudgets: SetBudgets;
};

type McpTool = {
  readonly name: string;
  readonly scope: Scope;
  readonly register: (server: McpServer, auth: AuthContext, dependencies: ToolDependencies) => void;
};

const toolArgumentsSchema = z.record(z.string(), z.unknown());

type ToolArguments = z.output<typeof toolArgumentsSchema>;

function advertised(contract: z.ZodType): StandardSchemaWithJSON<ToolArguments> {
  return {
    '~standard': { ...toolArgumentsSchema['~standard'], jsonSchema: contract['~standard'].jsonSchema },
  };
}

function parsedBy<Contract extends z.ZodType>(
  name: string,
  contract: Contract,
): (args: ToolArguments) => Result<z.output<Contract>, DomainError> {
  return (args) => {
    const parsed = contract.safeParse(args);
    return parsed.success
      ? ok(parsed.data)
      : err(
          domainError(
            'INVALID_INPUT',
            `The arguments of ${name} are malformed: ${z.prettifyError(parsed.error)}`,
          ),
        );
  };
}

const without = (omitted: string) => (row: object) =>
  Object.fromEntries(Object.entries(row).filter(([key]) => key !== omitted));

const rowForTool = without('collapsed');

const unmarkedRowForTool = (
  row: IncomeStatementOutput['expense']['rows'][number] | BudgetReportOutput['expense']['rows'][number],
) =>
  row.kind === 'account'
    ? without('fixed')(row)
    : rowForTool({ ...row, accounts: row.accounts.map(without('fixed')) });

const sectionForTool = <Row extends object, Figures>(
  { rows, ...figures }: Figures & { readonly rows: readonly Row[] },
  forTool: (row: Row) => object = rowForTool,
) => ({
  ...figures,
  rows: rows.map((row) => forTool(row)),
});

const accountForTool = ({ fixed, ...account }: AccountOutput) =>
  canBeFixed(account.accountType) ? { ...account, fixed } : account;

const nodeForTool = (node: ChartNodeOutput) =>
  node.kind === 'account'
    ? { ...node, account: accountForTool(node.account) }
    : { ...node, accounts: node.accounts.map(accountForTool) };

function toolResult<T>(
  result: Result<T, DomainError>,
  map: (value: T) => Record<string, unknown>,
): CallToolResult {
  if (!result.ok) {
    return {
      isError: true,
      content: [{ type: 'text', text: `${result.error.code}: ${result.error.message}` }],
    };
  }
  const value = map(result.value);
  return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value };
}

function tool<Contract extends z.ZodType>(definition: {
  readonly name: string;
  readonly scope: Scope;
  readonly description: string;
  readonly inputSchema: Contract;
  readonly parse?: (args: ToolArguments) => Result<z.output<Contract>, DomainError>;
  readonly annotations: ToolAnnotations;
  readonly handle: (
    auth: AuthContext,
    dependencies: ToolDependencies,
    input: z.output<Contract>,
  ) => Promise<CallToolResult>;
}): McpTool {
  const { name, scope, description, inputSchema, annotations, handle } = definition;
  const parse = definition.parse ?? parsedBy(name, inputSchema);
  return {
    name,
    scope,
    register: (server, auth, dependencies) => {
      server.registerTool(
        name,
        { description, inputSchema: advertised(inputSchema), annotations },
        async (args) => {
          const input = parse(args);
          if (!input.ok) return toolResult(input, () => ({}));
          try {
            return await handle(auth, dependencies, input.value);
          } catch (thrown) {
            reportUnexpected(dependencies.logger, 'mcp.tool_failed', thrown, { procedure: name });
            throw thrown;
          }
        },
      );
    },
  };
}

const ACCOUNT_ID = 'Account id from list_accounts.';

const FIRST_DAY = 'First day, inclusive.';

const LAST_DAY = 'Last day, inclusive.';

const searchInputSchema = searchCriteriaSchema.extend({
  from: searchCriteriaSchema.shape.from.describe(FIRST_DAY),
  to: searchCriteriaSchema.shape.to.describe(LAST_DAY),
  account: searchCriteriaSchema.shape.account.describe(ACCOUNT_ID),
  title: searchCriteriaSchema.shape.title.describe('Matches the whole Title, ignoring case.'),
  memo: searchCriteriaSchema.shape.memo.describe('Matches a substring of the memo.'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(SEARCH_LIMIT)
    .optional()
    .describe(`The most Entries to answer, from 1 to ${String(SEARCH_LIMIT)}. Defaults to ${String(SEARCH_LIMIT)}.`),
});

const linesField = {
  lines: z
    .array(
      entryLineSchema.extend({
        account: entryLineSchema.shape.account.describe(ACCOUNT_ID),
        amount: entryLineSchema.shape.amount.describe('Minor units, greater than zero.'),
      }),
    )
    .describe('Two or more lines.'),
};

const createInputSchema = createEntryInputSchema.extend({
  ...linesField,
  requestKey: createEntryInputSchema.shape.requestKey.describe('Of your choosing, new for each Entry; makes a retry safe.'),
});

const entryIdField = entryIdSchema.describe('uuid v7 Entry id from search_entries.');

const correctInputSchema = correctEntryInputSchema.extend({ ...linesField, id: entryIdField });

const deleteInputSchema = deleteEntryInputSchema.extend({ id: entryIdField });

const incomeStatementInputSchema = incomeStatementQuerySchema.extend({
  from: incomeStatementQuerySchema.shape.from.describe(FIRST_DAY),
  to: incomeStatementQuerySchema.shape.to.describe(LAST_DAY),
});

const setBudgetsToolInputSchema = setBudgetsInputSchema.extend({
  month: setBudgetsInputSchema.shape.month.describe('YYYY-MM.'),
  amounts: z
    .array(
      setBudgetsInputSchema.shape.amounts.element.extend({
        account: setBudgetsInputSchema.shape.amounts.element.shape.account.describe(ACCOUNT_ID),
        amount: setBudgetsInputSchema.shape.amounts.element.shape.amount.describe(
          'Minor units, a whole number of 0 or more; 0 clears the Budget.',
        ),
      }),
    )
    .min(1),
});

function parseSearchInput(args: ToolArguments): Result<z.output<typeof searchInputSchema>, DomainError> {
  const criteria = parseSearchQuery(args);
  return criteria.ok
    ? parsedBy('search_entries', searchInputSchema)({ ...criteria.value, limit: args['limit'] })
    : criteria;
}

const MCP_TOOLS: readonly McpTool[] = [
  tool({
    name: 'list_accounts',
    scope: 'read',
    description:
      "Lists the User's Chart of accounts in order: each Account, alone or inside its Account group, with its id, name, description, Account type and Active period. A revenue or expense Account also says whether it is fixed, mostly the same amount from month to month, or variable.",
    inputSchema: z.object({}),
    annotations: { readOnlyHint: true },
    handle: async (auth, { getChart }) =>
      toolResult(await getChart(auth), (chart) => ({ chart: toChart(chart).map(nodeForTool) })),
  }),
  tool({
    name: 'search_entries',
    scope: 'read',
    description:
      "Searches the User's Entries, most recent first. Every criterion is optional. Answers each Entry with its lines, total and creation time, and truncated is true when more matched: narrow the range of days or raise limit to see the rest. Reversals and the Entries they reverse never appear.",
    inputSchema: searchInputSchema,
    parse: parseSearchInput,
    annotations: { readOnlyHint: true },
    handle: async (auth, { searchEntries }, { limit = SEARCH_LIMIT, ...criteria }) =>
      toolResult(await searchEntries(auth, criteria, limit + 1), (entries) => ({
        entries: entries.slice(0, limit).map(toPostedEntry),
        truncated: entries.length > limit,
      })),
  }),
  tool({
    name: 'get_assets_and_liabilities',
    scope: 'read',
    description:
      "Reads the User's Assets and liabilities at the end of a calendar day (YYYY-MM-DD): each section's total and its rows in Chart of accounts order, an Account group with its Accounts, and the net worth. Amounts are in minor units.",
    inputSchema: assetsAndLiabilitiesQuerySchema,
    annotations: { readOnlyHint: true },
    handle: async (auth, { getAssetsAndLiabilities }, { date }) =>
      toolResult(await getAssetsAndLiabilities(auth, date), (report) => {
        const { assets, liabilities, netWorth } = toAssetsAndLiabilities(report);
        return { assets: sectionForTool(assets), liabilities: sectionForTool(liabilities), netWorth };
      }),
  }),
  tool({
    name: 'get_income_statement',
    scope: 'read',
    description:
      "Reads the User's Income statement over a range of days: revenue and expense, each with its total, the fixed and the variable part of that total, and its rows in Chart of accounts order, an Account group with its Accounts, and the net income. The fixed part is what the Accounts marked as fixed add up to, the variable part what the others do. Amounts are in minor units.",
    inputSchema: incomeStatementInputSchema,
    annotations: { readOnlyHint: true },
    handle: async (auth, { getIncomeStatement }, range) =>
      toolResult(await getIncomeStatement(auth, range), (statement) => {
        const { revenue, expense, netIncome } = toIncomeStatement(statement);
        return {
          revenue: sectionForTool(revenue, unmarkedRowForTool),
          expense: sectionForTool(expense, unmarkedRowForTool),
          netIncome,
        };
      }),
  }),
  tool({
    name: 'get_budget',
    scope: 'read',
    description:
      "Reads the User's Budgets for one calendar month beside its actuals: revenue and expense, each with its budget, its actual, the budget and the actual of the fixed and of the variable part, and its rows in Chart of accounts order, an Account group with its Accounts, and the net income. A budget is what the User planned for an Account, 0 if none is set; an actual is what its Entries of that month add up to. The fixed part is what the Accounts marked as fixed add up to, the variable part what the others do. Amounts are in minor units.",
    inputSchema: budgetQuerySchema,
    annotations: { readOnlyHint: true },
    handle: async (auth, { getBudgetReport }, { month }) =>
      toolResult(await getBudgetReport(auth, { from: month, to: month }), (report) => {
        const { revenue, expense, netIncome } = toBudgetReport(report);
        return {
          revenue: sectionForTool(revenue, unmarkedRowForTool),
          expense: sectionForTool(expense, unmarkedRowForTool),
          netIncome,
        };
      }),
  }),
  tool({
    name: 'create_entry',
    scope: 'write',
    description:
      "Posts an Entry to the User's books and answers it as search_entries answers one. The debits must equal the credits, and every Account must be active on entryDate (a calendar day). A call repeating an earlier call's requestKey and content posts nothing and answers the Entry the earlier call posted; one repeating its requestKey with other content, or after that Entry was deleted or corrected, answers CONFLICT. Without a requestKey every call posts a new Entry, so do not repeat a call that succeeded.",
    inputSchema: createInputSchema,
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
    handle: async (auth, { postEntry }, { requestKey, ...draft }) =>
      toolResult(await postEntry(auth, draft, { requestKey }), ({ entry }) => toPostedEntry(entry)),
  }),
  tool({
    name: 'correct_entry',
    scope: 'write',
    description:
      "Corrects an Entry with a complete replacement and answers the replacement as search_entries answers an Entry, with its new id. Takes the fields of create_entry other than requestKey, under its line and Account rules, even when only the title or memo changes; an omitted title or memo becomes empty, so send them again to keep them. This tool destroys the Entry it names: the original is replaced by a Correction, its Reversal and the replacement are posted together, the replacement keeps the original's Entered at, and the original then appears nowhere. A replacement that changes nothing posts nothing and answers the Entry unchanged. Refuses an unknown id, another User's Entry, an Entry already deleted or corrected, and a Reversal. A repeated call is refused with CONFLICT and changes nothing; find the replacement with search_entries.",
    inputSchema: correctInputSchema,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
    handle: async (auth, { editEntry }, { id, ...draft }) =>
      toolResult(await editEntry(auth, id, draft), toPostedEntry),
  }),
  tool({
    name: 'delete_entry',
    scope: 'write',
    description:
      "Deletes an Entry and answers an empty object. This tool destroys the Entry: it is removed from the books by posting its Reversal, and both then appear nowhere, in search_entries or in either report. Refuses an unknown id, another User's Entry, an Entry already deleted or corrected, and a Reversal. A repeated call is refused with CONFLICT and changes nothing.",
    inputSchema: deleteInputSchema,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
    handle: async (auth, { deleteEntry }, { id }) =>
      toolResult(await deleteEntry(auth, id), () => ({})),
  }),
  tool({
    name: 'set_budgets',
    scope: 'write',
    description:
      'Sets the Budgets of one calendar month a call, for the Accounts it names, and answers an empty object. An Account not named keeps its Budget. Only a revenue or expense Account whose Active period reaches the month may have one. One invalid item refuses the whole call.',
    inputSchema: setBudgetsToolInputSchema,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
    handle: async (auth, { setBudgets }, input) =>
      toolResult(await setBudgets(auth, input), () => ({})),
  }),
];

export function scopeGranted(granted: readonly string[] | undefined, scope: Scope): boolean {
  return granted?.includes(scope) === true;
}

export function toolScope(name: string): Scope | undefined {
  return MCP_TOOLS.find((candidate) => candidate.name === name)?.scope;
}

export function registerTools(
  server: McpServer,
  auth: AuthContext,
  dependencies: ToolDependencies,
): void {
  for (const { scope, register } of MCP_TOOLS) {
    if (scopeGranted(auth.scopes, scope)) {
      register(server, auth, dependencies);
    }
  }
}
