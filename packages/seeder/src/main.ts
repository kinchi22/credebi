import { type Logger } from '@repo/core/logging';
import { dayOf } from '@repo/core/accounts';
import { formatReport, parseRequest, printCatalog } from './cli';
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
  if (argv[0] === 'list') {
    const catalog = printCatalog(argv.slice(1), dayOf(new Date()));
    if (!catalog.ok) {
      streams.error(catalog.error.message);
      return 2;
    }
    streams.out(catalog.value);
    return 0;
  }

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
    warn: (fields, message) => {
      streams.error(`${message} ${JSON.stringify(fields)}`);
    },
    info: (fields, message) => {
      streams.error(`${message} ${JSON.stringify(fields)}`);
    },
  };
  let code = 0;
  for (const each of request.value) {
    const report = await runSeed(each, {
      databaseUrl,
      logger,
      identifiers: uuidIdentifiers,
      now: () => new Date(),
    });
    if (report.ok) {
      streams.out(formatReport(report.value));
    } else {
      streams.error(report.error.message);
      code = 1;
    }
  }
  return code;
}
