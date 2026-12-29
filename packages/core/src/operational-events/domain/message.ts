import { type ErrorDescription } from '../../logging/domain/describe-error';
import { type LogLine } from './classify';
import { CATALOG, MINUTE_MS, type OperationalEventName, type Severity } from './catalog';

export type EmbedField = {
  readonly name: string;
  readonly value: string;
  readonly inline?: boolean;
};

export type Message = {
  readonly embeds: readonly [
    {
      readonly title: string;
      readonly description: string;
      readonly color: number;
      readonly timestamp: string;
      readonly fields: readonly EmbedField[];
    },
  ];
  readonly allowed_mentions: { readonly parse: readonly [] };
};

export type Source = {
  readonly environment: string;
  readonly commit: string | null;
  readonly deploymentUrl: string | null;
};

export type MessageInput = {
  readonly event: OperationalEventName;
  readonly count: number;
  readonly suppressed: number;
  readonly at: Date;
  readonly source: Source;
  readonly log?: LogLine | undefined;
};

export const COLORS: Record<Severity, number> = { alert: 0xe74c3c, warning: 0xf1c40f, info: 0x3498db };

export const RETENTION_NOTE = 'Logs are kept for one hour. Search for the log event now.';

const SHORT_SHA_LENGTH = 7;
const SHA = /^[0-9a-f]{40}$/;
const DEPLOYMENT = /^https:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/;
const ENVIRONMENT = /^[a-z][a-z0-9-]{0,29}$/;
const LOG_EVENT = /^[a-z][a-z0-9_]{0,39}(?:\.[a-z][a-z0-9_]{0,39}){0,3}$/;
const ROUTE_SEGMENT = String.raw`(?:[A-Za-z0-9_.()@-]+|\[{1,2}(?:\.{3})?[A-Za-z0-9_-]+\]{1,2})`;
const ROUTE = new RegExp(`^(?:/|(?:/${ROUTE_SEGMENT})+)$`);
const MAX_ROUTE_LENGTH = 100;
const ERROR_NAME = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
const ERROR_CODE = /^[A-Za-z0-9_]{1,20}$/;

function minutesOf(windowMs: number): string {
  return `${String(windowMs / MINUTE_MS)} minutes`;
}

function shortCommit(commit: string | null): string | undefined {
  if (commit === null) return undefined;
  const lower = commit.toLowerCase();
  return SHA.test(lower) ? lower.slice(0, SHORT_SHA_LENGTH) : undefined;
}

function errorValue(error: ErrorDescription): string | undefined {
  if (!ERROR_NAME.test(error.name)) return undefined;
  if (error.code === undefined) return `\`${error.name}\``;
  return ERROR_CODE.test(error.code) ? `\`${error.name}\` \`${error.code}\`` : `\`${error.name}\``;
}

export function buildMessage({ event, count, suppressed, at, source, log }: MessageInput): Message {
  const { severity, summary, windowMs } = CATALOG[event];
  const informational = severity === 'info';
  const fields: EmbedField[] = [
    { name: 'Severity', value: severity, inline: true },
  ];
  if (ENVIRONMENT.test(source.environment)) {
    fields.push({ name: 'Environment', value: source.environment, inline: true });
  }
  const commit = shortCommit(source.commit);
  if (commit !== undefined) fields.push({ name: 'Commit', value: `\`${commit}\``, inline: true });
  if (!informational) {
    fields.push({ name: 'Count', value: `${String(count)} in ${minutesOf(windowMs)}`, inline: true });
  }
  if (suppressed > 0) {
    fields.push({ name: 'Suppressed', value: String(suppressed), inline: true });
  }
  const logEvent = log?.event;
  if (logEvent !== undefined && LOG_EVENT.test(logEvent)) {
    fields.push({ name: 'Log event', value: `\`${logEvent}\`` });
  }
  const route = log?.routePath;
  if (route !== undefined && route.length <= MAX_ROUTE_LENGTH && ROUTE.test(route)) {
    fields.push({ name: 'Route', value: `\`${route}\`` });
  }
  const error = log?.error;
  const described = error === undefined ? undefined : errorValue(error);
  if (described !== undefined) fields.push({ name: 'Error', value: described });
  if (!informational) fields.push({ name: 'Logs', value: RETENTION_NOTE });
  const deployment = source.deploymentUrl ?? '';
  if (DEPLOYMENT.test(deployment)) {
    fields.push({ name: 'Deployment', value: `[Deployment](${deployment})` });
  }
  return {
    embeds: [
      {
        title: event,
        description: summary,
        color: COLORS[severity],
        timestamp: at.toISOString(),
        fields,
      },
    ],
    allowed_mentions: { parse: [] },
  };
}

export function sampleMessage(event: OperationalEventName, at: Date, environment: string): Message {
  return buildMessage({
    event,
    count: CATALOG[event].threshold,
    suppressed: 0,
    at,
    source: { environment, commit: null, deploymentUrl: null },
  });
}
