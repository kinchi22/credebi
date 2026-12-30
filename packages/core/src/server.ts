import 'server-only';

export { createPostgresHealthProbe } from './health/adapters/postgres-health-probe';
export type { PostgresHealthProbe } from './health/adapters/postgres-health-probe';

export {
  createPostgresEntryRepository,
  entryLineRows,
  entryRow,
} from './entries/adapters/postgres-entry-repository';
export type {
  PostgresEntryRepository,
  PostgresExecutor,
} from './entries/adapters/postgres-entry-repository';
export { createPostgresUnitOfWork } from './entries/adapters/postgres-unit-of-work';
export type { PostgresUnitOfWork } from './entries/adapters/postgres-unit-of-work';

export {
  accountGroupRow,
  accountRow,
  createPostgresAccountRepository,
} from './accounts/adapters/postgres-account-repository';
export type { PostgresAccountRepository } from './accounts/adapters/postgres-account-repository';
export { createPostgresAccountRemovalUnitOfWork } from './accounts/adapters/postgres-account-removal-unit-of-work';
export type { PostgresAccountRemovalUnitOfWork } from './accounts/adapters/postgres-account-removal-unit-of-work';

export {
  createPostgresSettingsRepository,
  postgresSettingsOn,
} from './settings/adapters/postgres-settings-repository';
export type { PostgresSettingsRepository } from './settings/adapters/postgres-settings-repository';

export { createPostgresChartViewRepository } from './charts/adapters/postgres-chart-view-repository';
export type { PostgresChartViewRepository } from './charts/adapters/postgres-chart-view-repository';

export { createPostgresUserRepository, postgresUsersOn } from './auth/adapters/postgres-user-repository';
export type { PostgresUserRepository } from './auth/adapters/postgres-user-repository';
export { createPostgresSessionRepository } from './auth/adapters/postgres-session-repository';
export type { PostgresSessionRepository } from './auth/adapters/postgres-session-repository';
export { createOpenIdGoogleSignIn } from './auth/adapters/openid-google-sign-in';
export type { OpenIdGoogleSignInOptions } from './auth/adapters/openid-google-sign-in';
export { createHttpClientDocuments } from './auth/adapters/http-client-documents';
export type { HttpClientDocumentsOptions } from './auth/adapters/http-client-documents';
export {
  hashAccessToken,
  hashAuthorizationCode,
  hashRefreshToken,
  hashSessionToken,
  newAccessToken,
  newAuthorizationCode,
  newRefreshToken,
  newSessionToken,
  pkceChallengeOf,
} from './auth/adapters/opaque-token';
export { createPostgresAuthorizationCodeRepository } from './auth/adapters/postgres-authorization-code-repository';
export type { PostgresAuthorizationCodeRepository } from './auth/adapters/postgres-authorization-code-repository';
export { createPostgresConnectionRepository } from './auth/adapters/postgres-connection-repository';
export type { PostgresConnectionRepository } from './auth/adapters/postgres-connection-repository';

export { createRecordingMailer } from './message-to-the-owner/adapters/recording-mailer';
export type { RecordingMailer } from './message-to-the-owner/adapters/recording-mailer';
export { createResendMailer } from './message-to-the-owner/adapters/resend-mailer';

export { createDiscordWebhook } from './operational-events/adapters/discord-webhook';
export type { DiscordWebhookOptions } from './operational-events/adapters/discord-webhook';

export {
  createPostgresEntryTemplateRepository,
  postgresEntryTemplatesOn,
} from './entry-templates/adapters/postgres-entry-template-repository';
export type { PostgresEntryTemplateRepository } from './entry-templates/adapters/postgres-entry-template-repository';

export { createPostgresBudgetRepository, postgresBudgetsOn } from './budget/adapters/postgres-budget-repository';
export type { PostgresBudgetRepository } from './budget/adapters/postgres-budget-repository';

export { createPostgresAssistantAccess } from './assistant/adapters/postgres-assistant-access';
export type { PostgresAssistantAccess } from './assistant/adapters/postgres-assistant-access';
export { createPostgresAssistantUsage } from './assistant/adapters/postgres-assistant-usage';
export type { PostgresAssistantUsage } from './assistant/adapters/postgres-assistant-usage';
export { ANTHROPIC_ASSISTANT, anthropicRequestOf, createAnthropicAssistantModel } from './assistant/adapters/anthropic-assistant-model';
export type { AnthropicAssistantModelOptions } from './assistant/adapters/anthropic-assistant-model';
export { createScriptedAssistantModel } from './assistant/adapters/scripted-assistant-model';
