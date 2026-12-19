import { describeError, type Logger } from '@repo/core';
import { markReported, wasReported } from './reported-failures';

export function reportUnexpected(
  logger: Logger,
  event: string,
  thrown: unknown,
  fields: { readonly procedure?: string; readonly routePath?: string } = {},
): void {
  if (wasReported(thrown)) return;
  markReported(thrown);
  logger.error({ event, ...fields, error: describeError(thrown) }, 'An unexpected error was thrown.');
}

export function reporting<Args extends readonly unknown[], Answer>(
  logger: () => Logger,
  event: string,
  handle: (...args: Args) => Promise<Answer>,
  fields: { readonly routePath?: string } = {},
): (...args: Args) => Promise<Answer> {
  return async (...args) => {
    try {
      return await handle(...args);
    } catch (thrown) {
      reportUnexpected(logger(), event, thrown, fields);
      throw thrown;
    }
  };
}
