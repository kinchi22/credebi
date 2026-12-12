import { domainError, err, type DomainError, type Result } from '@repo/contracts';
import { requireUser, type AuthContext } from '../domain/auth-context';
import { type UserRepository } from '../ports/user-repository';

export type DeleteUserDependencies = {
  readonly users: UserRepository;
};

export type DeleteUser = (auth: AuthContext) => Promise<Result<void, DomainError>>;

export function createDeleteUser({ users }: DeleteUserDependencies): DeleteUser {
  return async (auth) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    if (auth.connectionId !== undefined || auth.scopes !== undefined) {
      return err(domainError('UNAUTHENTICATED', 'Only a signed-in Session deletes a User.'));
    }

    return users.remove(userId.value);
  };
}
