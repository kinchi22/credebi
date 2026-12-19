import { describeError } from '../../logging/domain/describe-error';
import { type Logger } from '../../logging/ports/logger';
import { classify } from '../domain/classify';
import { buildMessage, type Source } from '../domain/message';
import { type Tally } from '../domain/tally';
import { type Delivery, type Scheduler } from '../ports/delivery';

export type OperationalEventLoggerDependencies = {
  readonly logger: Logger;
  readonly delivery: Delivery;
  readonly schedule: Scheduler;
  readonly now: () => Date;
  readonly source: Source;
  readonly tally: Tally;
};

const DELIVERY_FAILED = 'operational_events.delivery_failed';
const DELIVERY_MESSAGE = 'An Operational event could not be sent to Discord.';

export function createOperationalEventLogger({
  logger,
  delivery,
  schedule,
  now,
  source,
  tally,
}: OperationalEventLoggerDependencies): Logger {
  const reportFailure = (error: unknown): void => {
    logger.error({ event: DELIVERY_FAILED, error: describeError(error) }, DELIVERY_MESSAGE);
  };

  return {
    error: (fields, message) => {
      logger.error(fields, message);
      try {
        const error = fields['error'];
        const routePath = fields['routePath'];
        const line = {
          event: fields.event,
          ...(typeof error === 'object' ? { error } : {}),
          ...(typeof routePath === 'string' ? { routePath } : {}),
          ...(fields['domainFailure'] === true ? { domainFailure: true } : {}),
        };
        const event = classify(line);
        if (event === undefined) return;
        const at = now();
        const occurrence = tally.record(event, at.getTime());
        if (occurrence === undefined) return;
        const payload = buildMessage({ ...occurrence, at, source, log: line });
        schedule(async () => {
          try {
            await delivery(payload);
          } catch (error) {
            reportFailure(error);
          }
        });
      } catch (error) {
        reportFailure(error);
      }
    },
  };
}
