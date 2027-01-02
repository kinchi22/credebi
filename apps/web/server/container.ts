import 'server-only';
import {
  accountGroupIdSchema,
  accountIdSchema,
  connectionIdSchema,
  domainError,
  entryIdSchema,
  entryTemplateIdSchema,
  err,
  userIdSchema,
  type AccountGroupId,
  type AccountId,
} from '@repo/contracts';
import {
  createAddAccount,
  createAddAccountGroup,
  createAddEntryTemplate,
  createDeleteEntryTemplate,
  createEditEntryTemplate,
  createApproveAuthorization,
  createBeginAuthorization,
  createDenyAuthorization,
  createExchangeCode,
  createDeleteAccount,
  createDeleteAccountGroup,
  createBeginGoogleSignIn,
  createChangeChartView,
  createChangeEntryFormMode,
  createChangeLanguage,
  createDeleteEntries,
  createDeleteEntry,
  createEditAccount,
  createCollapseAccountGroup,
  createEditAccountGroup,
  createMoveChartNode,
  createEditEntry,
  createEditEntries,
  createFinishGoogleSignIn,
  createGetChart,
  createGetChartView,
  createGetHealth,
  createGetAssetsAndLiabilities,
  createGetAssetsAndLiabilitiesTrend,
  createGetIncomeStatementTrend,
  createGetIncomeStatement,
  createGetBudgetPlan,
  createGetBudgetReport,
  createSaveBudget,
  createSetBudgets,
  createGetEntryTemplates,
  createMoveEntryTemplate,
  createGetSettings,
  createGetTitles,
  createListConnections,
  createPostEntry,
  createRefreshAccessToken,
  createResolveAccessToken,
  createResolveSession,
  createRevokeConnection,
  createGetEntryLog,
  createGetEntrySearch,
  createGetAccountTrend,
  createSearchEntries,
  createDeleteUser,
  createGetAssistantState,
  createSendAssistantMessage,
  createPostProposedEntry,
  createGetUserEmail,
  createSendMessageToTheOwner,
  createSignOut,
  createTestSignIn,
  type AddAccount,
  type AddAccountGroup,
  type AddEntryTemplate,
  type DeleteEntryTemplate,
  type EditEntryTemplate,
  type ApproveAuthorization,
  type BeginAuthorization,
  type DenyAuthorization,
  type ExchangeCode,
  type DeleteAccount,
  type DeleteAccountGroup,
  type BeginGoogleSignIn,
  type ChangeChartView,
  type ChangeEntryFormMode,
  type ChangeLanguage,
  type DeleteEntries,
  type DeleteEntry,
  type EditAccount,
  type CollapseAccountGroup,
  type EditAccountGroup,
  type MoveChartNode,
  type EditEntry,
  type EditEntries,
  type FinishGoogleSignIn,
  type GetChart,
  type GetChartView,
  type GetHealth,
  type GetAssetsAndLiabilities,
  type GetAssetsAndLiabilitiesTrend,
  type GetIncomeStatementTrend,
  type GetIncomeStatement,
  type GetBudgetPlan,
  type GetBudgetReport,
  type SaveBudget,
  type SetBudgets,
  type GetSettings,
  type GetEntryTemplates,
  type MoveEntryTemplate,
  type GetTitles,
  type ListConnections,
  type Logger,
  type PostEntry,
  type RefreshAccessToken,
  type ResolveAccessToken,
  type ResolveSession,
  type RevokeConnection,
  type GetEntryLog,
  type GetEntrySearch,
  type GetAccountTrend,
  type SearchEntries,
  type DeleteUser,
  type GetAssistantState,
  type AssistantModel,
  type SendAssistantMessage,
  type PostProposedEntry,
  type GetUserEmail,
  type SendMessageToTheOwner,
  type SignOut,
  type TestSignIn,
} from '@repo/core';
import {
  createHttpClientDocuments,
  createOpenIdGoogleSignIn,
  createPostgresAuthorizationCodeRepository,
  createAnthropicAssistantModel,
  createPostgresAccountRepository,
  createPostgresAssistantAccess,
  createPostgresAssistantUsage,
  createPostgresBudgetRepository,
  createPostgresConnectionRepository,
  createPostgresChartViewRepository,
  createPostgresEntryRepository,
  createPostgresEntryTemplateRepository,
  createPostgresHealthProbe,
  createPostgresSessionRepository,
  createPostgresSettingsRepository,
  createPostgresAccountRemovalUnitOfWork,
  createPostgresUnitOfWork,
  createPostgresUserRepository,
  createRecordingMailer,
  createScriptedAssistantModel,
  createResendMailer,
  hashAccessToken,
  hashAuthorizationCode,
  hashRefreshToken,
  hashSessionToken,
  newAccessToken,
  newAuthorizationCode,
  newRefreshToken,
  newSessionToken,
  pkceChallengeOf,
} from '@repo/core/server';
import { v7 as uuidv7 } from 'uuid';
import { startingChartCopy } from './catalogues';
import { type Env, parseEnv, parseOperationalEnv } from './env';
import { createLogger, stderr } from './logger';
import { afterOrAwaited, withOperationalEvents } from './operational-events';
import {
  createSectionFaults,
  noSectionFaults,
  type Latch,
  type SectionFaults,
} from './section-faults';

export type Container = {
  readonly logger: Logger;
  readonly getHealth: GetHealth;
  readonly postEntry: PostEntry;
  readonly searchEntries: SearchEntries;
  readonly getEntryLog: GetEntryLog;
  readonly getEntrySearch: GetEntrySearch;
  readonly getAccountTrend: GetAccountTrend;
  readonly getIncomeStatement: GetIncomeStatement;
  readonly getBudgetReport: GetBudgetReport;
  readonly getBudgetPlan: GetBudgetPlan;
  readonly saveBudget: SaveBudget;
  readonly setBudgets: SetBudgets;
  readonly getAssetsAndLiabilities: GetAssetsAndLiabilities;
  readonly getAssetsAndLiabilitiesTrend: GetAssetsAndLiabilitiesTrend;
  readonly getIncomeStatementTrend: GetIncomeStatementTrend;
  readonly getTitles: GetTitles;
  readonly getEntryTemplates: GetEntryTemplates;
  readonly addEntryTemplate: AddEntryTemplate;
  readonly editEntryTemplate: EditEntryTemplate;
  readonly moveEntryTemplate: MoveEntryTemplate;
  readonly deleteEntryTemplate: DeleteEntryTemplate;
  readonly editEntry: EditEntry;
  readonly editEntries: EditEntries;
  readonly deleteEntry: DeleteEntry;
  readonly deleteEntries: DeleteEntries;
  readonly getChart: GetChart;
  readonly addAccount: AddAccount;
  readonly editAccount: EditAccount;
  readonly addAccountGroup: AddAccountGroup;
  readonly editAccountGroup: EditAccountGroup;
  readonly collapseAccountGroup: CollapseAccountGroup;
  readonly deleteAccount: DeleteAccount;
  readonly deleteAccountGroup: DeleteAccountGroup;
  readonly moveChartNode: MoveChartNode;
  readonly getSettings: GetSettings;
  readonly changeEntryFormMode: ChangeEntryFormMode;
  readonly changeLanguage: ChangeLanguage;
  readonly getChartView: GetChartView;
  readonly changeChartView: ChangeChartView;
  readonly resolveSession: ResolveSession;
  readonly beginGoogleSignIn: BeginGoogleSignIn;
  readonly finishGoogleSignIn: FinishGoogleSignIn;
  readonly testSignInOffered: boolean;
  readonly testSignIn: TestSignIn;
  readonly sectionFaults: SectionFaults;
  readonly signOut: SignOut;
  readonly deleteUser: DeleteUser;
  readonly getAssistantState: GetAssistantState;
  readonly sendAssistantMessage: SendAssistantMessage;
  readonly postProposedEntry: PostProposedEntry;
  readonly getUserEmail: GetUserEmail;
  readonly sendMessageToTheOwner: SendMessageToTheOwner;
  readonly beginAuthorization: BeginAuthorization;
  readonly approveAuthorization: ApproveAuthorization;
  readonly denyAuthorization: DenyAuthorization;
  readonly exchangeCode: ExchangeCode;
  readonly refreshAccessToken: RefreshAccessToken;
  readonly resolveAccessToken: ResolveAccessToken;
  readonly listConnections: ListConnections;
  readonly revokeConnection: RevokeConnection;
};

const noTestSignIn: TestSignIn = () =>
  Promise.resolve(err(domainError('NOT_FOUND', 'There is no test sign-in here.')));

const noAssistantModel: AssistantModel = {
  answer: () => Promise.resolve(err(domainError('DEPENDENCY_UNAVAILABLE', 'There is no model to answer.'))),
};

function assistantModelOf(key: string | null, scripted: boolean, logger: Logger): AssistantModel {
  if (key !== null) {
    return createAnthropicAssistantModel({ apiKey: key, logger });
  }
  return scripted ? createScriptedAssistantModel() : noAssistantModel;
}

const sectionLatches = globalThis as typeof globalThis & {
  __credebiSectionLatches?: Map<string, Latch>;
};

function sharedLatches(): Map<string, Latch> {
  sectionLatches.__credebiSectionLatches ??= new Map();
  return sectionLatches.__credebiSectionLatches;
}

export function createContainer({
  databaseUrl,
  google,
  resend,
  assistantAvailable,
  assistantScripted,
  assistantKey,
  testSignIn,
  sectionFaults,
  deployment,
  alertsWebhook,
  eventsWebhook,
}: Env): Container {
  const logger = withOperationalEvents(createLogger(stderr()), {
    alertsWebhook,
    eventsWebhook,
    deployment,
  });
  const postgres = createPostgresHealthProbe(databaseUrl, logger);
  const entries = createPostgresEntryRepository(databaseUrl, logger);
  const accounts = createPostgresAccountRepository(databaseUrl, logger);
  const entryTemplates = createPostgresEntryTemplateRepository(databaseUrl, logger);
  const budgets = createPostgresBudgetRepository(databaseUrl, logger);
  const sessions = createPostgresSessionRepository(databaseUrl, logger);
  const settings = createPostgresSettingsRepository(databaseUrl, logger);
  const chartViews = createPostgresChartViewRepository(databaseUrl, logger);
  const newAccountId = (): AccountId => accountIdSchema.parse(uuidv7());
  const newAccountGroupId = (): AccountGroupId => accountGroupIdSchema.parse(uuidv7());
  const users = createPostgresUserRepository(databaseUrl, logger);
  const signIn = {
    users,
    sessions,
    settings,
    startingChartCopy,
    newUserId: () => userIdSchema.parse(uuidv7()),
    newAccountId,
    newAccountGroupId,
    newSessionToken,
    hashSessionToken,
    now: () => new Date(),
    logger,
  };
  const googleSignIn = createOpenIdGoogleSignIn(google, logger);
  const clientDocuments = createHttpClientDocuments({ allowHttpLoopback: testSignIn });
  const codes = createPostgresAuthorizationCodeRepository(databaseUrl, logger);
  const connections = createPostgresConnectionRepository(databaseUrl, logger);
  const unitOfWork = createPostgresUnitOfWork(databaseUrl, logger);
  const accountRemoval = createPostgresAccountRemovalUnitOfWork(databaseUrl, logger);
  const assistantAccess = createPostgresAssistantAccess(databaseUrl, logger);
  const assistantUsage = createPostgresAssistantUsage(databaseUrl, logger);
  const postEntry = createPostEntry({
    entries,
    accounts,
    unitOfWork,
    newEntryId: () => entryIdSchema.parse(uuidv7()),
    now: () => new Date(),
  });

  return {
    logger,
    getHealth: createGetHealth({
      probes: [postgres],
      now: () => new Date(),
      deployment,
    }),
    postEntry,
    searchEntries: createSearchEntries({ entries, accounts }),
    getEntryLog: createGetEntryLog({ entries }),
    getEntrySearch: createGetEntrySearch({ entries, accounts }),
    getAccountTrend: createGetAccountTrend({ entries, accounts }),
    getIncomeStatement: createGetIncomeStatement({ entries, accounts }),
    getBudgetReport: createGetBudgetReport({ entries, accounts, budgets }),
    getBudgetPlan: createGetBudgetPlan({ entries, accounts, budgets }),
    saveBudget: createSaveBudget({ accounts, budgets }),
    setBudgets: createSetBudgets({ accounts, budgets }),
    getAssetsAndLiabilities: createGetAssetsAndLiabilities({ entries, accounts }),
    getAssetsAndLiabilitiesTrend: createGetAssetsAndLiabilitiesTrend({ entries, accounts }),
    getIncomeStatementTrend: createGetIncomeStatementTrend({ entries, accounts }),
    getTitles: createGetTitles({ entries, now: () => new Date() }),
    getEntryTemplates: createGetEntryTemplates({ templates: entryTemplates }),
    addEntryTemplate: createAddEntryTemplate({
      templates: entryTemplates,
      accounts,
      newEntryTemplateId: () => entryTemplateIdSchema.parse(uuidv7()),
    }),
    editEntryTemplate: createEditEntryTemplate({ templates: entryTemplates, accounts }),
    moveEntryTemplate: createMoveEntryTemplate({ templates: entryTemplates }),
    deleteEntryTemplate: createDeleteEntryTemplate({ templates: entryTemplates }),
    editEntry: createEditEntry({
      entries,
      accounts,
      unitOfWork,
      newEntryId: () => entryIdSchema.parse(uuidv7()),
      now: () => new Date(),
    }),
    editEntries: createEditEntries({
      accounts,
      unitOfWork,
      newEntryId: () => entryIdSchema.parse(uuidv7()),
      now: () => new Date(),
    }),
    deleteEntry: createDeleteEntry({
      entries,
      newEntryId: () => entryIdSchema.parse(uuidv7()),
      now: () => new Date(),
    }),
    deleteEntries: createDeleteEntries({
      unitOfWork,
      newEntryId: () => entryIdSchema.parse(uuidv7()),
      now: () => new Date(),
    }),
    getChart: createGetChart({ accounts }),
    addAccount: createAddAccount({ accounts, newAccountId }),
    editAccount: createEditAccount({ accounts }),
    addAccountGroup: createAddAccountGroup({
      accounts,
      newAccountGroupId,
    }),
    editAccountGroup: createEditAccountGroup({ accounts }),
    collapseAccountGroup: createCollapseAccountGroup({ accounts }),
    deleteAccount: createDeleteAccount({ accounts, unitOfWork: accountRemoval, now: () => new Date() }),
    deleteAccountGroup: createDeleteAccountGroup({ accounts }),
    moveChartNode: createMoveChartNode({ accounts }),
    getSettings: createGetSettings({ settings }),
    changeEntryFormMode: createChangeEntryFormMode({ settings }),
    changeLanguage: createChangeLanguage({ settings }),
    getChartView: createGetChartView({ chartViews }),
    changeChartView: createChangeChartView({ chartViews }),
    resolveSession: createResolveSession({ sessions, hashSessionToken, now: () => new Date() }),
    beginGoogleSignIn: createBeginGoogleSignIn({ google: googleSignIn }),
    finishGoogleSignIn: createFinishGoogleSignIn({ ...signIn, google: googleSignIn }),
    testSignInOffered: testSignIn,
    testSignIn: testSignIn ? createTestSignIn(signIn) : noTestSignIn,
    sectionFaults: sectionFaults ? createSectionFaults(sharedLatches()) : noSectionFaults,
    signOut: createSignOut({ sessions, hashSessionToken }),
    deleteUser: createDeleteUser({ users }),
    getAssistantState: createGetAssistantState({
      access: assistantAccess,
      available: assistantAvailable,
    }),
    sendAssistantMessage: createSendAssistantMessage({
      access: assistantAccess,
      available: assistantAvailable,
      accounts,
      entries,
      model: assistantModelOf(assistantKey, assistantScripted, logger),
      usage: assistantUsage,
      newEntryId: () => entryIdSchema.parse(uuidv7()),
      newSurfaceId: () => uuidv7(),
      now: () => new Date(),
    }),
    postProposedEntry: createPostProposedEntry({ access: assistantAccess, available: assistantAvailable, postEntry }),
    getUserEmail: createGetUserEmail({ users }),
    sendMessageToTheOwner: createSendMessageToTheOwner({
      users,
      settings,
      mailer:
        resend === null
          ? createRecordingMailer()
          : createResendMailer({
              apiKey: resend.apiKey,
              from: resend.contactFromEmail,
              to: resend.contactEmail,
              logger,
            }),
    }),
    beginAuthorization: createBeginAuthorization({ clientDocuments }),
    approveAuthorization: createApproveAuthorization({
      clientDocuments,
      codes,
      newAuthorizationCode,
      hashAuthorizationCode,
      now: () => new Date(),
    }),
    denyAuthorization: createDenyAuthorization({ clientDocuments }),
    exchangeCode: createExchangeCode({
      codes,
      connections,
      hashAuthorizationCode,
      pkceChallengeOf,
      newConnectionId: () => connectionIdSchema.parse(uuidv7()),
      newAccessToken,
      hashAccessToken,
      newRefreshToken,
      hashRefreshToken,
      now: () => new Date(),
    }),
    refreshAccessToken: createRefreshAccessToken({
      connections,
      newAccessToken,
      hashAccessToken,
      newRefreshToken,
      hashRefreshToken,
      now: () => new Date(),
    }),
    resolveAccessToken: createResolveAccessToken({
      connections,
      hashAccessToken,
      now: () => new Date(),
    }),
    listConnections: createListConnections({ connections, now: () => new Date() }),
    revokeConnection: createRevokeConnection({ connections }),
  };
}

type Reporting = { readonly logger: Logger; readonly settled: () => Promise<void> };

let reporting: Reporting | undefined;

function reports(): Reporting {
  if (reporting === undefined) {
    const { schedule, settled } = afterOrAwaited();
    reporting = {
      logger: withOperationalEvents(createLogger(stderr()), {
        ...parseOperationalEnv(process.env),
        schedule,
      }),
      settled,
    };
  }
  return reporting;
}

export function getReportingLogger(): Logger {
  return reports().logger;
}

export function settleReports(): Promise<void> {
  return reports().settled();
}

let cached: Container | undefined;

export function getContainer(): Container {
  cached ??= createContainer(parseEnv(process.env));
  return cached;
}
