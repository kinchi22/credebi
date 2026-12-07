import { type Logger } from '@repo/core/logging';
import { type Streams } from './main';
import { summarizeBooks } from './summary';

export async function summarizeMain(
  environment: Readonly<Record<string, string | undefined>>,
  streams: Streams,
): Promise<number> {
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
  const summary = await summarizeBooks(databaseUrl, logger);
  if (!summary.ok) {
    streams.error(summary.error.message);
    return 1;
  }
  streams.out(JSON.stringify(summary.value));
  return 0;
}
