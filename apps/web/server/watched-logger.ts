import { type Logger } from '@repo/core';
import {
  createTally,
  createWatchLogger,
  type Delivery,
  type Scheduler,
  type Tally,
} from '@repo/core/operational-events';
import { type Env } from './env';

const sharedTallies = globalThis as typeof globalThis & { __credebiOperationalTally?: Tally };

function sharedTally(): Tally {
  sharedTallies.__credebiOperationalTally ??= createTally();
  return sharedTallies.__credebiOperationalTally;
}

export type WatchedLoggerOptions = Pick<Env, 'deployment'> & {
  readonly delivery: Delivery | null;
  readonly schedule: Scheduler;
  readonly now?: () => Date;
  readonly tally?: Tally;
};

export function watchedLogger(
  logger: Logger,
  { delivery, deployment, schedule, now = () => new Date(), tally }: WatchedLoggerOptions,
): Logger {
  if (delivery === null) return logger;
  return createWatchLogger({
    logger,
    delivery,
    schedule,
    now,
    source: { environment: 'production', commit: deployment.commit, deploymentUrl: deployment.url },
    tally: tally ?? sharedTally(),
  });
}
