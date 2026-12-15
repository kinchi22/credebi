import { parseArgs } from 'node:util';

export const CATALOG = {
  'Production migration failed': 'alert',
  'Candidate smoke failed': 'alert',
  'Promoted smoke failed': 'alert',
  'Release workflow failed': 'alert',
  'Production migration awaiting approval': 'info',
  'Production migration applied': 'info',
  'Promotion completed': 'info',
} as const;

export type EventName = keyof typeof CATALOG;
type Severity = 'alert' | 'info';
type Destination = 'severity' | 'test';

export type OperationalEvent = {
  event: string;
  severity: string;
  summary: string;
  runUrl: string;
  deploymentUrl?: string | undefined;
  sha?: string | undefined;
  environment: string;
  destination?: Destination | undefined;
};

export type Webhooks = {
  alerts?: string | undefined;
  events?: string | undefined;
  test?: string | undefined;
};

export type Embed = {
  title: string;
  description: string;
  color: number;
  timestamp: string;
  fields: { name: string; value: string; inline?: boolean }[];
};

export type Payload = { embeds: [Embed]; allowed_mentions: { parse: [] } };

export type Outcome =
  | { status: 'delivered'; attempts: number; payload: Payload; webhook: keyof Webhooks }
  | { status: 'skipped'; attempts: 0; message: string }
  | { status: 'refused'; attempts: 0; message: string }
  | { status: 'warned'; attempts: number; payload: Payload; webhook: keyof Webhooks; message: string };

export type Dependencies = {
  webhooks: Webhooks;
  fetch: typeof fetch;
  wait: (milliseconds: number) => Promise<void>;
  now: () => number;
};

const MAX_ATTEMPTS = 3;
const BUDGET_MS = 30_000;
const ATTEMPT_TIMEOUT_MS = 10_000;
const BACKOFF_MS = 1_000;

const COLORS: Record<Severity, number> = { alert: 0xe74c3c, info: 0x3498db };

const SUMMARY_SHAPE = /^[A-Za-z0-9 .,:;()'-]{1,140}$/;
const LONGEST_WORD = 30;
const RUN_SHAPE = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/\d+(?:\/attempts\/\d+)?$/;
const DEPLOYMENT_SHAPE = /^https:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/;
const SHA_SHAPE = /^[0-9a-f]{7,12}$/;
const ENVIRONMENT_SHAPE = /^[a-z][a-z0-9-]{0,29}$/;

function isCatalogEvent(name: string): name is EventName {
  return Object.hasOwn(CATALOG, name);
}

export function refusal(input: OperationalEvent): string | undefined {
  if (!isCatalogEvent(input.event)) return 'The event is not in the catalog.';
  if (input.severity !== CATALOG[input.event]) return `The severity of "${input.event}" is ${CATALOG[input.event]}.`;
  if (!SUMMARY_SHAPE.test(input.summary) || input.summary.split(' ').some((word) => word.length > LONGEST_WORD)) {
    return 'The summary is outside the allowed shape.';
  }
  if (!RUN_SHAPE.test(input.runUrl)) return 'The run link is not a GitHub Actions run link.';
  if (input.deploymentUrl !== undefined && !DEPLOYMENT_SHAPE.test(input.deploymentUrl)) {
    return 'The deployment link is not a bare HTTPS origin.';
  }
  if (input.sha !== undefined && !SHA_SHAPE.test(input.sha)) return 'The commit SHA is not a short lowercase hexadecimal SHA.';
  if (!ENVIRONMENT_SHAPE.test(input.environment)) return 'The environment is outside the allowed shape.';
  return undefined;
}

export function buildPayload(input: OperationalEvent, at: Date): Payload {
  const severity: Severity = input.severity === 'alert' ? 'alert' : 'info';
  const fields: Embed['fields'] = [
    { name: 'Severity', value: severity, inline: true },
    { name: 'Environment', value: input.environment, inline: true },
    { name: 'Run', value: `[GitHub run](${input.runUrl})` },
  ];
  if (input.sha !== undefined) {
    fields.splice(2, 0, { name: 'Commit', value: `\`${input.sha}\``, inline: true });
  }
  if (input.deploymentUrl !== undefined) {
    fields.push({ name: 'Deployment', value: `[Deployment](${input.deploymentUrl})` });
  }
  return {
    embeds: [{ title: input.event, description: input.summary, color: COLORS[severity], timestamp: at.toISOString(), fields }],
    allowed_mentions: { parse: [] },
  };
}

function route(input: OperationalEvent): keyof Webhooks {
  if (input.destination === 'test') return 'test';
  return input.severity === 'alert' ? 'alerts' : 'events';
}

const SECRET_NAMES: Record<keyof Webhooks, string> = {
  alerts: 'DISCORD_ALERTS_WEBHOOK_URL',
  events: 'DISCORD_EVENTS_WEBHOOK_URL',
  test: 'DISCORD_TEST_WEBHOOK_URL',
};

async function retryAfterMilliseconds(response: Response): Promise<number | undefined> {
  try {
    const body: unknown = await response.json();
    if (typeof body === 'object' && body !== null && 'retry_after' in body) {
      const seconds = body.retry_after;
      if (typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds * 1000);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function notify(input: OperationalEvent, dependencies: Dependencies): Promise<Outcome> {
  const reason = refusal(input);
  if (reason !== undefined) return { status: 'refused', attempts: 0, message: reason };
  const webhook = route(input);
  const url = dependencies.webhooks[webhook];
  if (url === undefined || url === '') {
    return { status: 'skipped', attempts: 0, message: `${SECRET_NAMES[webhook]} is not set; no message was sent.` };
  }
  const started = dependencies.now();
  const payload = buildPayload(input, new Date(started));
  const body = JSON.stringify(payload);
  let attempts = 0;
  let failure = 'No attempt was made.';
  while (attempts < MAX_ATTEMPTS) {
    const remaining = BUDGET_MS - (dependencies.now() - started);
    if (remaining <= 0) break;
    attempts += 1;
    let pause = BACKOFF_MS;
    try {
      const response = await dependencies.fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        signal: AbortSignal.timeout(Math.min(ATTEMPT_TIMEOUT_MS, remaining)),
      });
      if (response.ok) return { status: 'delivered', attempts, payload, webhook };
      failure = `Discord answered ${String(response.status)}.`;
      if (response.status === 429) {
        pause = (await retryAfterMilliseconds(response)) ?? BACKOFF_MS;
        if (pause > BUDGET_MS - (dependencies.now() - started)) break;
      } else if (response.status >= 400 && response.status < 500) {
        break;
      }
    } catch (error) {
      failure = error instanceof Error && error.name === 'TimeoutError' ? 'Discord did not answer in time.' : 'The request to Discord failed.';
    }
    if (attempts < MAX_ATTEMPTS) await dependencies.wait(Math.min(pause, Math.max(0, BUDGET_MS - (dependencies.now() - started))));
  }
  return { status: 'warned', attempts, payload, webhook, message: `${failure} The message was not delivered after ${String(attempts)} attempt(s).` };
}

export function report(outcome: Outcome): string | undefined {
  if (outcome.status === 'delivered') return undefined;
  if (outcome.status === 'skipped') return `::notice::${outcome.message}`;
  return `::warning::Discord notification: ${outcome.message}`;
}

function sampleEvents(environment: string, runUrl: string, sha: string | undefined): OperationalEvent[] {
  return (Object.keys(CATALOG) as EventName[]).map((event) => ({
    event,
    severity: CATALOG[event],
    summary: `Sample of ${event}`,
    runUrl,
    sha,
    environment,
    destination: 'test',
  }));
}

function runUrlFromEnvironment(env: NodeJS.ProcessEnv): string {
  const repository = env['GITHUB_REPOSITORY'];
  const runId = env['GITHUB_RUN_ID'];
  if (repository === undefined || runId === undefined) return '';
  return `https://github.com/${repository}/actions/runs/${runId}`;
}

export async function main(argv: string[], env: NodeJS.ProcessEnv, dependencies: Omit<Dependencies, 'webhooks'>): Promise<string[]> {
  const { values } = parseArgs({
    args: argv,
    options: {
      event: { type: 'string' },
      severity: { type: 'string' },
      summary: { type: 'string' },
      'run-url': { type: 'string' },
      'deployment-url': { type: 'string' },
      sha: { type: 'string' },
      environment: { type: 'string' },
      'no-sha': { type: 'boolean' },
      test: { type: 'boolean' },
      sample: { type: 'boolean' },
    },
  });
  const webhooks: Webhooks = {
    alerts: env['DISCORD_ALERTS_WEBHOOK_URL'],
    events: env['DISCORD_EVENTS_WEBHOOK_URL'],
    test: env['DISCORD_TEST_WEBHOOK_URL'],
  };
  const runUrl = values['run-url'] ?? runUrlFromEnvironment(env);
  const sha = values['no-sha'] === true ? undefined : (values.sha ?? (env['GITHUB_SHA'] ?? '').slice(0, 7));
  const environment = values.environment ?? 'production';
  const events: OperationalEvent[] = values.sample === true
    ? sampleEvents(values.environment ?? 'test', runUrl, sha)
    : [{
        event: values.event ?? '',
        severity: values.severity ?? '',
        summary: values.summary ?? '',
        runUrl,
        deploymentUrl: values['deployment-url'] === '' ? undefined : values['deployment-url'],
        sha,
        environment,
        destination: values.test === true ? 'test' : 'severity',
      }];
  const lines: string[] = [];
  for (const event of events) {
    const line = report(await notify(event, { ...dependencies, webhooks }));
    if (line !== undefined) lines.push(line);
  }
  return lines;
}

if (import.meta.main) {
  try {
    const lines = await main(process.argv.slice(2), process.env, {
      fetch,
      wait: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
      now: () => Date.now(),
    });
    for (const line of lines) console.log(line);
  } catch {
    console.log('::warning::Discord notification: the notifier could not run.');
  }
}
