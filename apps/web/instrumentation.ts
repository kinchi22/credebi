import { type Instrumentation } from 'next';
import { parseOperationalEnv } from './server/env';
import { createLogger, stderr } from './server/logger';
import { afterOrAwaited, withOperationalEvents } from './server/operational-events';
import { createOnRequestError } from './server/request-error';

let hook: Instrumentation.onRequestError | undefined;

function build(): Instrumentation.onRequestError {
  const { schedule, settled } = afterOrAwaited();
  return createOnRequestError(
    withOperationalEvents(createLogger(stderr()), { ...parseOperationalEnv(process.env), schedule }),
    settled,
  );
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  hook ??= build();
  await hook(...args);
};
