import { describeError } from '../../logging/domain/describe-error';
import { type LogFields, type Logger } from '../../logging/ports/logger';
import { type OperationalEventName, CATALOG, type Severity } from '../domain/catalog';
import { classify, classifyInformation, classifyRefusal, DELIVERY_FAILED, thresholdOf, type LogLine } from '../domain/classify';
import { buildMessage, type Source } from '../domain/message';
import { type Tally } from '../domain/tally';
import { type Delivery, type Scheduler } from '../ports/delivery';

export type OperationalEventLoggerDependencies = {
  readonly logger: Logger;
  readonly deliveries: Readonly<Partial<Record<Severity, Delivery>>>;
  readonly schedule: Scheduler;
  readonly now: () => Date;
  readonly source: Source;
  readonly tally: Tally;
};

const DELIVERY_MESSAGE = 'An Operational event could not be sent to Discord.';

function lineOf(fields: LogFields): LogLine {
  const error = fields['error'];
  const routePath = fields['routePath'];
  return {
    event: fields.event,
    ...(typeof error === 'object' ? { error } : {}),
    ...(typeof routePath === 'string' ? { routePath } : {}),
    ...(fields['alreadyLogged'] === true ? { alreadyLogged: true } : {}),
  };
}

export function createOperationalEventLogger({
  logger,
  deliveries,
  schedule,
  now,
  source,
  tally,
}: OperationalEventLoggerDependencies): Logger {
  const reportFailure = (error: unknown): void => {
    logger.error({ event: DELIVERY_FAILED, error: describeError(error) }, DELIVERY_MESSAGE);
  };

  const watch = (
    fields: LogFields,
    classifyLine: (line: LogLine) => OperationalEventName | undefined,
  ): void => {
    try {
      const line = lineOf(fields);
      const event = classifyLine(line);
      if (event === undefined) return;
      const delivery = deliveries[CATALOG[event].severity];
      if (delivery === undefined) return;
      const at = now();
      const occurrence = tally.record(event, at.getTime(), thresholdOf(line));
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
  };

  return {
    error: (fields, message) => {
      logger.error(fields, message);
      watch(fields, classify);
    },
    warn: (fields, message) => {
      logger.warn(fields, message);
      watch(fields, classifyRefusal);
    },
    info: (fields, message) => {
      logger.info(fields, message);
      watch(fields, classifyInformation);
    },
  };
}
