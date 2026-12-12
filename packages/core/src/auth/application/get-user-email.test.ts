import { describe, expect, it } from 'vitest';
import { domainError, err, ok, type DomainError, type UserId } from '@repo/contracts';
import { SIGNED_OUT } from '../domain/auth-context';
import { type User } from '../domain/user';
import { type UserRepository } from '../ports/user-repository';
import { createGetUserEmail } from './get-user-email';

const MINE = '01920000-0000-7000-8000-000000000001' as UserId;
const UNAVAILABLE = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');

const ME: User = {
  id: MINE,
  email: 'me@example.com',
  name: null,
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
};

function store(stored: readonly User[], failure?: DomainError): UserRepository {
  return {
    findById: (userId) =>
      Promise.resolve(
        failure === undefined ? ok(stored.find((user) => user.id === userId)) : err(failure),
      ),
    findByIdentity: () => Promise.resolve(ok(undefined)),
    add: () => Promise.resolve(ok(undefined)),
    updateProfile: () => Promise.resolve(ok(undefined)),
    remove: () => Promise.resolve(ok(undefined)),
  };
}

describe('getUserEmail', () => {
  it("answers the signed-in User's email", async () => {
    expect(await createGetUserEmail({ users: store([ME]) })({ userId: MINE })).toEqual(
      ok('me@example.com'),
    );
  });

  it('answers UNAUTHENTICATED without a User', async () => {
    expect(await createGetUserEmail({ users: store([ME]) })(SIGNED_OUT)).toEqual(
      err(expect.objectContaining({ code: 'UNAUTHENTICATED' })),
    );
  });

  it('answers NOT_FOUND when the User no longer exists', async () => {
    expect(await createGetUserEmail({ users: store([]) })({ userId: MINE })).toEqual(
      err(expect.objectContaining({ code: 'NOT_FOUND' })),
    );
  });

  it('passes the repository failure on', async () => {
    expect(await createGetUserEmail({ users: store([ME], UNAVAILABLE) })({ userId: MINE })).toEqual(
      err(UNAVAILABLE),
    );
  });
});
