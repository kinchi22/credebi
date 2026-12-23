import { domainError } from '@repo/contracts';
import { type LogFields, type Logger } from '@repo/core';
import { redirect } from 'next/navigation';
import { describe, expect, it } from 'vitest';
import { toTrpcError } from './domain-error';
import { createReadSection } from './section-read';

type Line = { readonly fields: LogFields; readonly message: string };

function reading(): { readonly lines: Line[]; readonly read: ReturnType<typeof createReadSection> } {
  const lines: Line[] = [];
  const logger: Logger = {
    error: (fields, message) => {
      lines.push({ fields, message });
    },
    warn: () => undefined,
  };
  return { lines, read: createReadSection(() => logger, () => Promise.resolve()) };
}

describe('reading a section that keeps what it showed', () => {
  it('hands over what was read and reports nothing', async () => {
    const { lines, read } = reading();

    await expect(read('/entries', () => Promise.resolve('the Entries'))).resolves.toEqual({
      outcome: 'read',
      data: 'the Entries',
    });
    expect(lines).toEqual([]);
  });

  it('says the read was missed and reports an unexpected failure as a failed request', async () => {
    const { lines, read } = reading();

    await expect(read('/entries', () => Promise.reject(new TypeError('boom')))).resolves.toEqual({
      outcome: 'missed',
    });
    expect(lines).toEqual([
      {
        fields: {
          event: 'request.failed',
          routePath: '/entries',
          routeType: 'render',
          error: { name: 'TypeError', message: 'boom' },
        },
        message: 'A request failed on the server.',
      },
    ]);
  });

  it('marks a failure already logged, so that it counts once', async () => {
    const { lines, read } = reading();
    const thrown = toTrpcError(domainError('DEPENDENCY_UNAVAILABLE', 'The entries could not be read.'));

    await read('/entries/search', () => Promise.reject(thrown));

    expect(lines[0]?.fields).toHaveProperty('alreadyLogged', true);
  });

  it('throws a redirect on, reporting nothing', async () => {
    const { lines, read } = reading();

    await expect(read('/entries', () => Promise.resolve().then(() => redirect('/sign-in')))).rejects.toThrow(
      'NEXT_REDIRECT',
    );
    expect(lines).toEqual([]);
  });
});
