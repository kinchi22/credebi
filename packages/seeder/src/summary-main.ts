import { parseArgs } from 'node:util';
import { type Logger } from '@repo/core/logging';
import { type Streams } from './main';
import { summarizeBooks } from './summary';

const USAGE = 'Usage: pnpm db:summarize --date <YYYY-MM-DD>';

function dateOf(argv: readonly string[]): string | undefined {
  try {
    return parseArgs({ args: [...argv], options: { date: { type: 'string' } }, strict: true }).values.date;
  } catch {
    return undefined;
  }
}

export async function summarizeMain(
  argv: readonly string[],
  environment: Readonly<Record<string, string | undefined>>,
  streams: Streams,
): Promise<number> {
  const date = dateOf(argv);
  if (date === undefined || date === '') {
    streams.error(USAGE);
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
  const summary = await summarizeBooks(databaseUrl, date, logger);
  if (!summary.ok) {
    streams.error(summary.error.message);
    return 1;
  }
  streams.out(JSON.stringify(summary.value));
  return 0;
}
