import { domainError } from '@repo/contracts';
import { type LogFields, type Logger } from '@repo/core';
import { describe, expect, it } from 'vitest';
import { toTrpcError } from './domain-error';
import { shownOrThrow, unanswered } from './report-outcome';
import { INCOME_STATEMENT_PATH } from './return-path';
import { createReadSection } from './section-read';

async function readingSection(read: () => Promise<unknown>): Promise<LogFields[]> {
  const lines: LogFields[] = [];
  const logger: Logger = {
    error: (fields) => {
      lines.push(fields);
    },
    warn: () => undefined,
    info: () => undefined,
  };
  const readSection = createReadSection(
    () => logger,
    () => Promise.resolve(),
    () => Promise.resolve(new Headers()),
  );
  await readSection(INCOME_STATEMENT_PATH, read);
  return lines;
}

describe('the answer a section can show', () => {
  it('logs an unavailable answer once, as already logged', async () => {
    const thrown = toTrpcError(domainError('DEPENDENCY_UNAVAILABLE', 'The entries could not be read.'));

    const lines = await readingSection(() =>
      Promise.resolve().then(() =>
        shownOrThrow({ outcome: unanswered(thrown) }, 'The income statement could not be loaded.'),
      ),
    );

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      event: 'request.failed',
      routePath: '/income-statement',
      alreadyLogged: true,
      error: { message: 'The income statement could not be loaded.' },
    });
  });

  it('leaves a failure nothing has logged unmarked, so that it is counted', async () => {
    const lines = await readingSection(() => Promise.reject(new TypeError('boom')));

    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toHaveProperty('alreadyLogged');
  });

  it.each(['answered', 'refused', 'tooLarge'])('hands over an answer that is %s unchanged', (outcome) => {
    const answer = { outcome, month: '2026-06' };

    expect(shownOrThrow(answer, 'The budget could not be loaded.')).toBe(answer);
  });
});

describe('a report the server refuses', () => {
  it.each([
    { code: 'INVALID_INPUT', outcome: 'refused' },
    { code: 'INVALID_AMOUNT', outcome: 'tooLarge' },
    { code: 'DEPENDENCY_UNAVAILABLE', outcome: 'unavailable' },
  ] as const)('answers $code as $outcome', ({ code, outcome }) => {
    expect(unanswered(toTrpcError(domainError(code, 'No.')))).toBe(outcome);
  });
});
