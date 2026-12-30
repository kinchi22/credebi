import { eq } from 'drizzle-orm';
import { ok, type UserId } from '@repo/contracts';
import { createDatabase, schema } from '@repo/db';
import { databaseFailure } from '../../auth/adapters/database-failure';
import { type Logger } from '../../logging/ports/logger';
import { type AssistantAccess } from '../ports/assistant-access';

export type PostgresAssistantAccess = AssistantAccess & {
  close: () => Promise<void>;
};

export function createPostgresAssistantAccess(connectionString: string, logger: Logger): PostgresAssistantAccess {
  const { database, close } = createDatabase(connectionString);
  return {
    close,
    isGranted: async (userId: UserId) => {
      try {
        const rows = await database
          .select({ userId: schema.assistantAccess.userId })
          .from(schema.assistantAccess)
          .where(eq(schema.assistantAccess.userId, userId));
        return ok(rows.length > 0);
      } catch (error) {
        return databaseFailure(logger, 'assistant.access_read_failed', error, 'Access to the Assistant could not be read.');
      }
    },
  };
}
