import { and, eq, like } from 'drizzle-orm';
import { ok, type DomainError, type Result, type UserId } from '@repo/contracts';
import { type UserRepository } from '@repo/core/auth';
import { DEFAULT_SETTINGS, type Settings } from '@repo/core/settings';
import { schema, type Database } from '@repo/db';
import { SEED_SUBJECT_PREFIX } from './scenario';

export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export type StoredSeedUser = {
  readonly id: UserId;
  readonly name: string | null;
};

export async function findSeedUser(
  transaction: Transaction,
  subject: string,
): Promise<StoredSeedUser | undefined> {
  const [row] = await transaction
    .select({ id: schema.users.id, name: schema.users.name })
    .from(schema.identities)
    .innerJoin(schema.users, eq(schema.users.id, schema.identities.userId))
    .where(
      and(
        eq(schema.identities.provider, 'test'),
        eq(schema.identities.providerSubject, subject),
        like(schema.identities.providerSubject, `${SEED_SUBJECT_PREFIX}%`),
      ),
    );
  return row === undefined ? undefined : { id: row.id as UserId, name: row.name };
}

export async function deleteSeedUser(transaction: Transaction, userId: UserId): Promise<void> {
  await transaction.delete(schema.users).where(eq(schema.users.id, userId));
}

export const transactionUsers = (transaction: Transaction): UserRepository => ({
  findByIdentity: async (identity) => {
    const [row] = await transaction
      .select({ user: schema.users })
      .from(schema.identities)
      .innerJoin(schema.users, eq(schema.users.id, schema.identities.userId))
      .where(
        and(
          eq(schema.identities.provider, identity.provider),
          eq(schema.identities.providerSubject, identity.subject),
        ),
      );
    return ok(row === undefined ? undefined : { ...row.user, id: row.user.id as UserId });
  },

  add: async (user, identity, chart, settings) => {
    await transaction.insert(schema.users).values(user);
    await transaction.insert(schema.identities).values({
      provider: identity.provider,
      providerSubject: identity.subject,
      userId: user.id,
    });
    await transaction.insert(schema.userSettings).values({ userId: user.id, ...settings });
    await transaction
      .insert(schema.accountGroups)
      .values(chart.groups.map((group) => ({ ...group, userId: user.id })));
    await transaction
      .insert(schema.accounts)
      .values(chart.accounts.map((account) => ({ ...account, userId: user.id })));
    return ok(undefined);
  },

  updateProfile: async (userId, profile) => {
    await transaction
      .update(schema.users)
      .set({ email: profile.email, name: profile.name })
      .where(eq(schema.users.id, userId));
    return ok(undefined);
  },
});

export const defaultSettings = {
  read: (): Promise<Result<Settings, DomainError>> => Promise.resolve(ok(DEFAULT_SETTINGS)),
};
