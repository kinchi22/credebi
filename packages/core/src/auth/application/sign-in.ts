import { domainError, err, ok, type DomainError, type Language, type Result } from '@repo/contracts';
import { type Logger } from '../../logging/ports/logger';
import { sessionExpiry, type SessionToken, type SessionTokenHash } from '../domain/session';
import { googleSignIn, testSignIn, type SignInClaims } from '../domain/user';
import { type GoogleSignIn, type PendingSignIn } from '../ports/google-sign-in';
import { type SessionRepository } from '../ports/session-repository';
import {
  createFindOrAddUser,
  type FindOrAddUserDependencies,
  type UserRequest,
} from './find-or-add-user';

export type SignInDependencies = FindOrAddUserDependencies & {
  readonly sessions: SessionRepository;
  readonly newSessionToken: () => SessionToken;
  readonly hashSessionToken: (token: string) => SessionTokenHash;
  readonly logger: Logger;
};

export type IssuedSession = {
  readonly token: SessionToken;
  readonly expiresAt: Date;
  readonly language: Language;
};

export type TestSignIn = (
  identifier: string,
  language: Language,
  accountsStartOn?: string,
) => Promise<Result<IssuedSession, DomainError>>;

export type FinishGoogleSignIn = (
  callbackUrl: URL,
  pending: PendingSignIn | undefined,
  language: Language,
) => Promise<Result<IssuedSession, DomainError>>;

export function createTestSignIn(dependencies: SignInDependencies): TestSignIn {
  return async (identifier, language, accountsStartOn) => {
    const claims = testSignIn(identifier);
    if (!claims.ok) {
      return claims;
    }
    return signIn(dependencies, claims.value, { language, accountsStartOn });
  };
}

export function createFinishGoogleSignIn(
  dependencies: SignInDependencies & { readonly google: GoogleSignIn },
): FinishGoogleSignIn {
  return async (callbackUrl, pending, language) => {
    if (pending === undefined) {
      return err(domainError('INVALID_INPUT', 'No sign-in with Google was begun here.'));
    }
    const answered = await dependencies.google.complete(callbackUrl, pending);
    if (!answered.ok) {
      return answered;
    }
    const claims = googleSignIn(answered.value);
    return claims.ok
      ? signIn(dependencies, claims.value, { language })
      : claims;
  };
}

async function signIn(
  dependencies: SignInDependencies,
  claims: SignInClaims,
  request: UserRequest,
): Promise<Result<IssuedSession, DomainError>> {
  const user = await createFindOrAddUser(dependencies)(claims, request);
  if (!user.ok) {
    return user;
  }
  if (user.value.created) {
    dependencies.logger.info({ event: 'auth.user_registered' }, 'A User registered.');
  }

  const { sessions, newSessionToken, hashSessionToken, now } = dependencies;
  const token = newSessionToken();
  const expiresAt = sessionExpiry(now());
  const added = await sessions.add({
    tokenHash: hashSessionToken(token),
    userId: user.value.userId,
    expiresAt,
  });
  return added.ok ? ok({ token, expiresAt, language: user.value.language }) : added;
}
