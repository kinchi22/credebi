import { domainError, err, ok, type DomainError, type Result } from '@repo/contracts';
import { requireUser, type AuthContext } from '../domain/auth-context';
import { type UserRepository } from '../ports/user-repository';

export type GetUserEmailDependencies = {
  readonly users: UserRepository;
};

export type GetUserEmail = (auth: AuthContext) => Promise<Result<string, DomainError>>;

export function createGetUserEmail({ users }: GetUserEmailDependencies): GetUserEmail {
  return async (auth) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }

    const found = await users.findById(userId.value);
    if (!found.ok) {
      return found;
    }
    return found.value === undefined
      ? err(domainError('NOT_FOUND', 'There is no such User.'))
      : ok(found.value.email);
  };
}
