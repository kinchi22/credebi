import { type Logger } from '@repo/core';
import {
  createOperationalEventLogger,
  createTally,
  type Scheduler,
  type Tally,
} from '@repo/core/operational-events';
import { createDiscordWebhook } from '@repo/core/server';
import { after } from 'next/server';
import { type OperationalEnv } from './env';

const sharedTallies = globalThis as typeof globalThis & { __credebiOperationalTally?: Tally };

function sharedTally(): Tally {
  sharedTallies.__credebiOperationalTally ??= createTally();
  return sharedTallies.__credebiOperationalTally;
}

export type OperationalEventsOptions = OperationalEnv & {
  readonly fetch?: typeof fetch;
  readonly tally?: Tally;
  readonly schedule?: Scheduler;
};

const afterTheResponse: Scheduler = (task) => {
  after(task);
};

export function withOperationalEvents(
  logger: Logger,
  { alertsWebhook, eventsWebhook, deployment, fetch, tally, schedule = afterTheResponse }: OperationalEventsOptions,
): Logger {
  if (alertsWebhook === null && eventsWebhook === null) return logger;
  const deliver = (url: string) =>
    createDiscordWebhook({ url, ...(fetch === undefined ? {} : { fetch }) });
  return createOperationalEventLogger({
    logger,
    deliveries: {
      ...(alertsWebhook === null ? {} : { alert: deliver(alertsWebhook) }),
      ...(eventsWebhook === null
        ? {}
        : { warning: deliver(eventsWebhook), info: deliver(eventsWebhook) }),
    },
    schedule,
    now: () => new Date(),
    source: { environment: 'production', commit: deployment.commit, deploymentUrl: deployment.url },
    tally: tally ?? sharedTally(),
  });
}

export type AwaitedScheduling = {
  readonly schedule: Scheduler;
  readonly settled: () => Promise<void>;
};

export function afterOrAwaited(): AwaitedScheduling {
  const pending: Promise<void>[] = [];
  return {
    schedule: (task) => {
      try {
        after(task);
      } catch {
        pending.push(task());
      }
    },
    settled: async () => {
      await Promise.allSettled(pending.splice(0));
    },
  };
}
