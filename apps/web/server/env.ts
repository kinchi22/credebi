import { type DeploymentIdentity } from '@repo/contracts';

const POSTGRES_PROTOCOLS: readonly string[] = ['postgres:', 'postgresql:'];

const REQUIREMENT = 'a postgres:// or postgresql:// connection string with a host';

const NOT_SET = `DATABASE_URL is not set. It must be ${REQUIREMENT}.`;
const MALFORMED = `DATABASE_URL is not ${REQUIREMENT}.`;

function isPostgresConnectionString(value: string): boolean {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    return false;
  }

  return POSTGRES_PROTOCOLS.includes(url.protocol) && url.hostname !== '';
}

function required(record: Record<string, string | undefined>, name: string): string {
  const value = record[name];
  if (value === undefined) throw new Error(`${name} is not set.`);
  if (value.trim() === '') throw new Error(`${name} is empty.`);
  return value;
}

function optional(record: Record<string, string | undefined>, name: string): string | null {
  const value = record[name]?.trim() ?? '';
  return value === '' ? null : value;
}

export type Resend = {
  readonly apiKey: string;
  readonly contactEmail: string;
  readonly contactFromEmail: string;
};

const DISCORD_HOSTS: readonly string[] = ['discord.com', 'discordapp.com'];
const DISCORD_WEBHOOK_PATH = '/api/webhooks/';

function parseWebhook(record: Record<string, string | undefined>, name: string): string | null {
  if (record['VERCEL_ENV'] !== 'production') return null;
  const value = optional(record, name);
  let url: URL;
  try {
    url = new URL(value ?? '');
  } catch {
    return null;
  }
  const isWebhook =
    url.protocol === 'https:' &&
    DISCORD_HOSTS.includes(url.hostname) &&
    url.pathname.startsWith(DISCORD_WEBHOOK_PATH);
  return isWebhook ? value : null;
}

export function parseAlertsWebhook(record: Record<string, string | undefined>): string | null {
  return parseWebhook(record, 'DISCORD_ALERTS_WEBHOOK_URL');
}

export function parseEventsWebhook(record: Record<string, string | undefined>): string | null {
  return parseWebhook(record, 'DISCORD_EVENTS_WEBHOOK_URL');
}

export type OperationalEnv = {
  readonly deployment: DeploymentIdentity;
  readonly alertsWebhook: string | null;
  readonly eventsWebhook: string | null;
};

export function parseOperationalEnv(record: Record<string, string | undefined>): OperationalEnv {
  const host = optional(record, 'VERCEL_URL');
  return {
    deployment: {
      id: optional(record, 'VERCEL_DEPLOYMENT_ID'),
      commit: optional(record, 'VERCEL_GIT_COMMIT_SHA'),
      url: host === null ? null : `https://${host}`,
    },
    alertsWebhook: parseAlertsWebhook(record),
    eventsWebhook: parseEventsWebhook(record),
  };
}

export type Env = {
  readonly databaseUrl: string;
  readonly google: {
    readonly clientId: string;
    readonly clientSecret: string;
  };
  readonly resend: Resend | null;
  readonly assistantAvailable: boolean;
  readonly assistantScripted: boolean;
  readonly assistantKey: string | null;
  readonly testSignIn: boolean;
  readonly sectionFaults: boolean;
  readonly deployment: DeploymentIdentity;
  readonly alertsWebhook: string | null;
  readonly eventsWebhook: string | null;
};

const SECTION_FAULTS_ON_PRODUCTION =
  'E2E_SECTION_FAULTS is set on Production, where section faults must not exist.';

const TEST_SIGN_IN_ON_PRODUCTION =
  'AUTH_TEST_LOGIN is set on Production, where the test sign-in must not exist.';

function parseResend(record: Record<string, string | undefined>): Resend | null {
  if (record['VERCEL_ENV'] !== 'production' && optional(record, 'RESEND_API_KEY') === null) {
    return null;
  }
  return {
    apiKey: required(record, 'RESEND_API_KEY'),
    contactEmail: required(record, 'CONTACT_EMAIL'),
    contactFromEmail: required(record, 'CONTACT_FROM_EMAIL'),
  };
}

export function parseEnv(record: Record<string, string | undefined>): Env {
  const databaseUrl = record['DATABASE_URL'];

  if (databaseUrl === undefined) throw new Error(NOT_SET);
  if (!isPostgresConnectionString(databaseUrl)) throw new Error(MALFORMED);

  const google = {
    clientId: required(record, 'GOOGLE_CLIENT_ID'),
    clientSecret: required(record, 'GOOGLE_CLIENT_SECRET'),
  };

  const testSignIn = (record['AUTH_TEST_LOGIN'] ?? '') !== '';
  if (testSignIn && record['VERCEL_ENV'] === 'production') {
    throw new Error(TEST_SIGN_IN_ON_PRODUCTION);
  }

  const sectionFaults = (record['E2E_SECTION_FAULTS'] ?? '') !== '';
  if (sectionFaults && record['VERCEL_ENV'] === 'production') {
    throw new Error(SECTION_FAULTS_ON_PRODUCTION);
  }

  const resend = parseResend(record);

  const assistantKey = optional(record, 'ANTHROPIC_API_KEY');
  const assistantAvailable = record['VERCEL_ENV'] !== 'production' || assistantKey !== null;
  const assistantScripted = record['VERCEL_ENV'] !== 'production' && assistantKey === null;

  const { deployment, alertsWebhook, eventsWebhook } = parseOperationalEnv(record);

  return {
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
  };
}
