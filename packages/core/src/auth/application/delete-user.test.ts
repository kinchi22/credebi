import { describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  ok,
  type ConnectionId,
  type DomainError,
  type UserId,
} from '@repo/contracts';
import { SIGNED_OUT, type AuthContext } from '../domain/auth-context';
import { type User } from '../domain/user';
import { type UserRepository } from '../ports/user-repository';
import { createDeleteUser } from './delete-user';
import { createGetUserEmail } from './get-user-email';

const MINE = '01920000-0000-7000-8000-000000000001' as UserId;
const THEIRS = '01920000-0000-7000-8000-000000000002' as UserId;
const CONNECTION = '01920000-0000-7000-8000-0000000000c1' as ConnectionId;
const UNAVAILABLE = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');

const user = (id: UserId, email: string): User => ({
  id,
  email,
  name: null,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
});

function store(failure?: DomainError): UserRepository & { readonly stored: Map<UserId, User> } {
  const stored = new Map<UserId, User>([
    [MINE, user(MINE, 'me@example.com')],
    [THEIRS, user(THEIRS, 'them@example.com')],
  ]);
  return {
    stored,
    findById: (userId) =>
      Promise.resolve(failure === undefined ? ok(stored.get(userId)) : err(failure)),
    findByIdentity: () => Promise.resolve(ok(undefined)),
    add: () => Promise.resolve(ok(undefined)),
    updateProfile: () => Promise.resolve(ok(undefined)),
    remove: (userId) => {
      if (failure !== undefined) {
        return Promise.resolve(err(failure));
      }
      stored.delete(userId);
      return Promise.resolve(ok(undefined));
    },
  };
}

describe('deleteUser', () => {
  it("removes the Session's User and leaves every other User", async () => {
    const users = store();

    const result = await createDeleteUser({ users })({ userId: MINE });

    expect(result).toEqual(ok(undefined));
    expect([...users.stored.keys()]).toEqual([THEIRS]);
  });

  it('answers UNAUTHENTICATED and removes nobody without a User', async () => {
    const users = store();

    const result = await createDeleteUser({ users })(SIGNED_OUT);

    expect(result).toEqual(err(expect.objectContaining({ code: 'UNAUTHENTICATED' })));
    expect(users.stored.size).toBe(2);
  });

  it.each<[string, AuthContext]>([
    ['scopes', { userId: MINE, scopes: ['write'] }],
    ['a Connection', { userId: MINE, connectionId: CONNECTION }],
  ])('refuses an Access token carrying %s and removes nobody', async (_name, auth) => {
    const users = store();

    const result = await createDeleteUser({ users })(auth);

    expect(result).toEqual(err(expect.objectContaining({ code: 'UNAUTHENTICATED' })));
    expect(users.stored.size).toBe(2);
  });

  it('passes the repository failure on and keeps the User', async () => {
    const users = store(UNAVAILABLE);

    const result = await createDeleteUser({ users })({ userId: MINE });

    expect(result).toEqual(err(UNAVAILABLE));
    expect(users.stored.has(MINE)).toBe(true);
  });
});

describe('getUserEmail', () => {
  it("answers the signed-in User's email", async () => {
    expect(await createGetUserEmail({ users: store() })({ userId: MINE })).toEqual(
      ok('me@example.com'),
    );
  });

  it('answers UNAUTHENTICATED without a User', async () => {
    expect(await createGetUserEmail({ users: store() })(SIGNED_OUT)).toEqual(
      err(expect.objectContaining({ code: 'UNAUTHENTICATED' })),
    );
  });

  it('answers NOT_FOUND when the User no longer exists', async () => {
    const users = store();
    users.stored.delete(MINE);

    expect(await createGetUserEmail({ users })({ userId: MINE })).toEqual(
      err(expect.objectContaining({ code: 'NOT_FOUND' })),
    );
  });

  it('passes the repository failure on', async () => {
    expect(await createGetUserEmail({ users: store(UNAVAILABLE) })({ userId: MINE })).toEqual(
      err(UNAVAILABLE),
    );
  });
});
