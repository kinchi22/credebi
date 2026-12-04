import { type Logger } from '@repo/core/logging';
import { formatReport, parseRequest } from './cli';
import { uuidIdentifiers } from './identifiers';
import { runSeed } from './run';

export type Streams = {
  readonly out: (line: string) => void;
  readonly error: (line: string) => void;
};

export async function main(
  argv: readonly string[],
  environment: Readonly<Record<string, string | undefined>>,
  streams: Streams,
): Promise<number> {
  const request = parseRequest(argv);
  if (!request.ok) {
    streams.error(request.error.message);
    return 2;
  }

  const databaseUrl = environment['DATABASE_URL'];
  if (databaseUrl === undefined || databaseUrl === '') {
    streams.error('DATABASE_URL is not set. Put the local database URL in .env.');
    return 2;
  }

  const logger: Logger = {
    error: (fields, message) => {
      streams.error(`${message} ${JSON.stringify(fields)}`);
    },
  };
  const report = await runSeed(request.value, {
    databaseUrl,
    logger,
    identifiers: uuidIdentifiers,
    now: () => new Date(),
  });
  if (!report.ok) {
    streams.error(report.error.message);
    return 1;
  }
  streams.out(formatReport(report.value));
  return 0;
}
