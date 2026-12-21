import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { type AccountId, type UserId } from '@repo/contracts';
import { schema } from '@repo/db';
import { type PostgresExecutor } from '../../entries/adapters/postgres-entry-repository';

export async function unheldAccount(
  transaction: PostgresExecutor,
  userId: UserId,
  accounts: readonly AccountId[],
): Promise<AccountId | undefined> {
  const named = [...new Set(accounts)].toSorted();
  const held = await transaction
    .select({ id: schema.accounts.id })
    .from(schema.accounts)
    .where(
      and(
        inArray(schema.accounts.id, named),
        eq(schema.accounts.userId, userId),
        isNull(schema.accounts.removedAt),
      ),
    )
    .orderBy(asc(schema.accounts.id))
    .for('share');
  const heldIds = new Set<string>(held.map((row) => row.id));
  return named.find((account) => !heldIds.has(account));
}
