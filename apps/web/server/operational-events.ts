import { type Logger } from '@repo/core';
import {
  createOperationalEventLogger,
  createTally,
  type Scheduler,
  type Tally,
} from '@repo/core/operational-events';
import { createDiscordWebhook } from '@repo/core/server';
import { after } from 'next/server';
import { type Env } from './env';

const sharedTallies = globalThis as typeof globalThis & { __credebiOperationalTally?: Tally };

function sharedTally(): Tally {
  sharedTallies.__credebiOperationalTally ??= createTally();
  return sharedTallies.__credebiOperationalTally;
}

export type OperationalEventsOptions = Pick<Env, 'alertsWebhook' | 'deployment'> & {
  readonly fetch?: typeof fetch;
  readonly tally?: Tally;
};

const afterTheResponse: Scheduler = (task) => {
  after(task);
};

export function withOperationalEvents(
  logger: Logger,
  { alertsWebhook, deployment, fetch, tally }: OperationalEventsOptions,
): Logger {
  if (alertsWebhook === null) return logger;
  return createOperationalEventLogger({
    logger,
    delivery: createDiscordWebhook({
      url: alertsWebhook,
      ...(fetch === undefined ? {} : { fetch }),
    }),
    schedule: afterTheResponse,
    now: () => new Date(),
    source: { environment: 'production', commit: deployment.commit, deploymentUrl: deployment.url },
    tally: tally ?? sharedTally(),
  });
}
