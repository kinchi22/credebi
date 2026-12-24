import { sql } from 'drizzle-orm';
import { createDatabase } from '@repo/db';

export type PostgresLockWatch = {
  readonly untilWaitingOnLock: (statement: string) => Promise<void>;
  readonly close: () => Promise<void>;
};

export function createPostgresLockWatch(connectionString: string): PostgresLockWatch {
  const { database, close } = createDatabase(connectionString);

  return {
    untilWaitingOnLock: async (statement) => {
      for (let attempt = 0; attempt < 200; attempt += 1) {
        const waiting = await database.execute<{ count: number }>(
          sql`select count(*)::int as count from pg_stat_activity
              where wait_event_type = 'Lock' and query ilike ${`%${statement}%`}`,
        );
        if ((waiting.rows[0]?.count ?? 0) > 0) {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      throw new Error(`No statement containing "${statement}" ever waited on a lock.`);
    },
    close,
  };
}
