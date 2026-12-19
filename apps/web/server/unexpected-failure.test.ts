import { type LogFields, type Logger } from '@repo/core';
import { describe, expect, it } from 'vitest';
import { markReported, readFromClient } from './reported-failures';
import { reportUnexpected, reporting } from './unexpected-failure';

function recorder() {
  const lines: LogFields[] = [];
  const messages: string[] = [];
  const logger: Logger = {
    error: (fields, message) => {
      lines.push(fields);
      messages.push(message);
    },
  };
  return { logger, lines, messages };
}

describe('reportUnexpected', () => {
  it('writes one error line naming the event, where it happened and the error described', () => {
    const { logger, lines, messages } = recorder();

    reportUnexpected(logger, 'trpc.procedure_failed', new Error('Secret memo'), {
      procedure: 'entries.post',
    });

    expect(lines).toStrictEqual([
      {
        event: 'trpc.procedure_failed',
        procedure: 'entries.post',
        error: { name: 'Error', message: 'Secret memo' },
      },
    ]);
    expect(messages).toEqual(['An unexpected error was thrown.']);
  });

  it('writes one line for one failure however many entry points see it', () => {
    const { logger, lines } = recorder();
    const thrown = new Error('boom');

    reportUnexpected(logger, 'a.failed', thrown);
    reportUnexpected(logger, 'b.failed', thrown);
    reportUnexpected(logger, 'c.failed', new Error('wrapper', { cause: thrown }));

    expect(lines.map((line) => line.event)).toEqual(['a.failed']);
  });

  it('writes nothing for a failure already logged elsewhere', () => {
    const { logger, lines } = recorder();
    const thrown = new Error('boom');
    markReported(thrown);

    reportUnexpected(logger, 'a.failed', thrown);

    expect(lines).toEqual([]);
  });
});

describe('reporting, a connection error', () => {
  const reset = () => Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' });

  it('is logged, with its code, when it arose anywhere but in the incoming request', async () => {
    const { logger, lines } = recorder();
    const handle = reporting(() => logger, 'x.failed', () => Promise.reject(reset()));

    await expect(handle()).rejects.toThrow();

    expect(lines).toHaveLength(1);
    expect(lines[0]?.['error']).toMatchObject({ code: 'ECONNRESET' });
  });

  it('is not logged when it arose reading the incoming request', async () => {
    const { logger, lines } = recorder();
    const handle = reporting(
      () => logger,
      'x.failed',
      () => readFromClient(() => Promise.reject(reset())),
    );

    await expect(handle()).rejects.toThrow();

    expect(lines).toEqual([]);
  });
});

describe('reporting', () => {
  it('answers what the handler answers and logs nothing', async () => {
    const { logger, lines } = recorder();

    const handle = reporting(() => logger, 'x.failed', (value: number) => Promise.resolve(value + 1));

    expect(await handle(1)).toBe(2);
    expect(lines).toEqual([]);
  });

  it('logs an exception the handler throws, with the route, and throws it on', async () => {
    const { logger, lines } = recorder();
    const boom = new Error('boom');
    const handle = reporting(
      () => logger,
      'x.failed',
      () => Promise.reject(boom),
      { routePath: '/mcp' },
    );

    await expect(handle()).rejects.toBe(boom);

    expect(lines).toStrictEqual([
      { event: 'x.failed', routePath: '/mcp', error: { name: 'Error', message: 'boom' } },
    ]);
  });

  it('logs through a logger it asks for only when something fails', async () => {
    let asked = 0;
    const { logger } = recorder();
    const handle = reporting(
      () => {
        asked += 1;
        return logger;
      },
      'x.failed',
      () => Promise.resolve(1),
    );

    await handle();

    expect(asked).toBe(0);
  });
});
