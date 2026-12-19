import { createLogger, stderr } from './server/logger';
import { parseOperationalEnv } from './server/env';
import { afterOrAwaited, withOperationalEvents } from './server/operational-events';
import { createOnRequestError } from './server/request-error';

const { schedule, settled } = afterOrAwaited();

export const onRequestError = createOnRequestError(
  withOperationalEvents(createLogger(stderr()), { ...parseOperationalEnv(process.env), schedule }),
  settled,
);
