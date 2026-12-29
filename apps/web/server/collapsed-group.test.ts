import { describe, expect, it } from 'vitest';
import { domainError, type CollapseAccountGroupInput } from '@repo/contracts';
import { type LogFields, type Logger } from '@repo/core';
import { keepCollapsedGroup, type CollapseGroup } from './collapsed-group';
import { toTrpcError } from './domain-error';

const BANK = '01920000-0000-7000-8000-0000000000b1';

function recording(): { readonly logger: Logger; readonly logged: LogFields[] } {
  const logged: LogFields[] = [];
  return {
    logged,
    logger: {
      error: (fields) => {
        logged.push(fields);
      },
      warn: (fields) => {
        logged.push(fields);
      },
      info: (fields) => {
        logged.push(fields);
      },
    },
  };
}

function keeping(): { readonly collapse: CollapseGroup; readonly kept: CollapseAccountGroupInput[] } {
  const kept: CollapseAccountGroupInput[] = [];
  return {
    kept,
    collapse: (input) => {
      kept.push(input);
      return Promise.resolve();
    },
  };
}

const refusing =
  (code: Parameters<typeof domainError>[0]): CollapseGroup =>
  () =>
    Promise.reject(toTrpcError(domainError(code, 'Refused.')));

describe('keepCollapsedGroup', () => {
  it.each([true, false])('keeps an Account group collapsed as %s and answers that it kept it, logging nothing', async (collapsed) => {
    const { logger, logged } = recording();
    const { collapse, kept } = keeping();

    await expect(keepCollapsedGroup(collapse, logger, BANK, collapsed)).resolves.toBe(true);

    expect(kept).toEqual([{ id: BANK, collapsed }]);
    expect(logged).toEqual([]);
  });

  it.each([
    ['an id that is not an Account group id', 'bank', true],
    ['a collapsed that is not a boolean', BANK, 'true'],
  ])('logs %s, and answers that nothing was kept', async (_case, id, collapsed) => {
    const { logger, logged } = recording();
    const { collapse, kept } = keeping();

    await expect(keepCollapsedGroup(collapse, logger, id, collapsed)).resolves.toBe(false);

    expect(kept).toEqual([]);
    expect(logged).toEqual([{ event: 'accounts.collapse_refused', code: 'INVALID_INPUT' }]);
  });

  it.each(['NOT_FOUND', 'UNAUTHENTICATED', 'DEPENDENCY_UNAVAILABLE'] as const)(
    'logs a collapse refused as %s and answers that nothing was kept, rather than throwing',
    async (code) => {
      const { logger, logged } = recording();

      await expect(keepCollapsedGroup(refusing(code), logger, BANK, true)).resolves.toBe(false);

      expect(logged).toEqual([{ event: 'accounts.collapse_refused', code }]);
    },
  );
});
