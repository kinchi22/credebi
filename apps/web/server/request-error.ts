import { describeError, type LogFields, type Logger } from '@repo/core';
import { type Instrumentation } from 'next';
import { wasReported } from './reported-failures';

type HookArguments = Parameters<Instrumentation.onRequestError>;

export type FailedRequest = [
  error: unknown,
  request: Pick<HookArguments[1], 'method'>,
  context: Pick<HookArguments[2], 'routePath' | 'routeType' | 'renderSource'>,
];

export function requestErrorFields(...[error, request, context]: FailedRequest): LogFields {
  const digest = digestOf(error);
  return {
    event: 'request.failed',
    method: request.method,
    routePath: context.routePath,
    routeType: context.routeType,
    renderSource: context.renderSource,
    ...(digest === undefined ? {} : { digest }),
    ...(wasReported(error) ? { alreadyLogged: true } : {}),
    error: describeError(error),
  };
}

function digestOf(error: unknown): string | undefined {
  const digest: unknown =
    typeof error === 'object' && error !== null ? Reflect.get(error, 'digest') : undefined;
  return typeof digest === 'string' ? digest : undefined;
}

export function createOnRequestError(
  logger: Logger,
  settled: () => Promise<void>,
): (...args: FailedRequest) => Promise<void> {
  return async (...args) => {
    logger.error(requestErrorFields(...args), 'A request failed on the server.');
    await settled();
  };
}
