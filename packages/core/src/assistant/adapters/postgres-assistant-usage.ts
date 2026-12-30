import { and, desc, eq, lte } from 'drizzle-orm';
import { ok, type UserId } from '@repo/contracts';
import { createDatabase, schema } from '@repo/db';
import { inTransaction, type TransactionFailure } from '../../entries/adapters/postgres-unit-of-work';
import { type Logger } from '../../logging/ports/logger';
import { type AssistantUsage, type Counted, type MessageToCount } from '../ports/assistant-usage';

export type PostgresAssistantUsage = AssistantUsage & {
  close: () => Promise<void>;
};

const COUNT_FAILURE: TransactionFailure = {
  event: 'assistant.message_count_failed',
  logged: 'A message to the Assistant could not be counted.',
  answered: 'The message could not be counted.',
};

export function createPostgresAssistantUsage(connectionString: string, logger: Logger): PostgresAssistantUsage {
  const { database, close } = createDatabase(connectionString);
  const { assistantAccess, assistantMessages, users } = schema;
  return {
    close,
    countMessage: (userId: UserId, { sentAt, since, limit }: MessageToCount) =>
      inTransaction<Counted>(database, logger, COUNT_FAILURE, async (transaction) => {
        await transaction.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('key share');
        const granted = await transaction
          .select({ userId: assistantAccess.userId })
          .from(assistantAccess)
          .where(eq(assistantAccess.userId, userId))
          .for('update');
        if (granted.length === 0) {
          return ok({ kind: 'no_access' });
        }
        const sentByThem = eq(assistantMessages.userId, userId);
        await transaction.delete(assistantMessages).where(and(sentByThem, lte(assistantMessages.sentAt, since)));
        const [blocking] = await transaction
          .select({ sentAt: assistantMessages.sentAt })
          .from(assistantMessages)
          .where(sentByThem)
          .orderBy(desc(assistantMessages.sentAt))
          .offset(limit - 1)
          .limit(1);
        if (blocking !== undefined) {
          return ok({ kind: 'full', blockingSentAt: blocking.sentAt });
        }
        await transaction.insert(assistantMessages).values({ userId, sentAt });
        return ok({ kind: 'counted' });
      }),
  };
}
