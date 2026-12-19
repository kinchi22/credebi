import { AsyncLocalStorage } from 'node:async_hooks';
import * as client from 'openid-client';
import { domainError, err, ok, type DomainError, type Err, type Result } from '@repo/contracts';
import { describeError } from '../../logging/domain/describe-error';
import { type Logger } from '../../logging/ports/logger';
import { type GoogleClaims } from '../domain/user';
import { type GoogleSignIn, type PendingSignIn } from '../ports/google-sign-in';

export type OpenIdGoogleSignInOptions = {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly issuer?: URL;
  readonly discovery?: client.DiscoveryRequestOptions;
};

const GOOGLE = new URL('https://accounts.google.com');

const SCOPE = 'openid email profile';

export function createOpenIdGoogleSignIn(
  options: OpenIdGoogleSignInOptions,
  logger: Logger,
): GoogleSignIn {
  let discovered: Promise<client.Configuration> | undefined;
  const exchanges = new AsyncLocalStorage<{ requested: boolean }>();

  const configuration = async (): Promise<Result<client.Configuration, DomainError>> => {
    discovered ??= client
      .discovery(
        options.issuer ?? GOOGLE,
        options.clientId,
        options.clientSecret,
        undefined,
        options.discovery,
      )
      .then((config) => {
        client.enableNonRepudiationChecks(config);
        const send: client.CustomFetch =
          config[client.customFetch] ?? ((url, options) => fetch(url, options as RequestInit));
        config[client.customFetch] = (url, init) => {
          const exchange = exchanges.getStore();
          if (exchange !== undefined) exchange.requested = true;
          return send(url, init);
        };
        return config;
      });
    try {
      return ok(await discovered);
    } catch (error) {
      discovered = undefined;
      return unavailable(logger, 'auth.google_discovery_failed', error);
    }
  };

  return {
    begin: async (redirectUri) => {
      const config = await configuration();
      if (!config.ok) {
        return config;
      }
      const pending: PendingSignIn = {
        state: client.randomState(),
        codeVerifier: client.randomPKCECodeVerifier(),
      };
      const authorizationUrl = client.buildAuthorizationUrl(config.value, {
        redirect_uri: redirectUri.href,
        scope: SCOPE,
        code_challenge: await client.calculatePKCECodeChallenge(pending.codeVerifier),
        code_challenge_method: 'S256',
        state: pending.state,
      });
      return ok({ authorizationUrl, pending });
    },

    complete: async (callbackUrl, pending) => {
      const config = await configuration();
      if (!config.ok) {
        return config;
      }
      let claims: client.IDToken | undefined;
      const exchange = { requested: false };
      try {
        const tokens = await exchanges.run(exchange, () =>
          client.authorizationCodeGrant(config.value, callbackUrl, {
            pkceCodeVerifier: pending.codeVerifier,
            expectedState: pending.state,
            idTokenExpected: true,
          }),
        );
        claims = tokens.claims();
      } catch (error) {
        return failedExchange(logger, error, exchange);
      }
      if (claims === undefined) {
        return refused(logger, 'Google answered with no ID token.');
      }
      return ok(googleClaims(claims));
    },
  };
}

function googleClaims(claims: client.IDToken): GoogleClaims {
  return {
    sub: claims.sub,
    email: typeof claims['email'] === 'string' ? claims['email'] : undefined,
    name: typeof claims['name'] === 'string' ? claims['name'] : undefined,
  };
}

const SERVER_ERROR_STATUS = 500;

const VALIDATION_FAILURES: ReadonlySet<string | undefined> = new Set([
  'OAUTH_INVALID_RESPONSE',
  'OAUTH_JWT_CLAIM_COMPARISON_FAILED',
  'OAUTH_JWT_TIMESTAMP_CHECK_FAILED',
  'OAUTH_JSON_ATTRIBUTE_COMPARISON_FAILED',
]);

function isRefusal(error: unknown): boolean {
  if (error instanceof client.AuthorizationResponseError) return true;
  if (error instanceof client.ResponseBodyError) return error.status < SERVER_ERROR_STATUS;
  if (!(error instanceof client.ClientError)) return false;
  if (VALIDATION_FAILURES.has(error.code)) return true;
  return error.cause instanceof Response && error.cause.status < SERVER_ERROR_STATUS;
}

function oauthErrorOf(error: unknown): string | undefined {
  const named =
    error instanceof client.AuthorizationResponseError || error instanceof client.ResponseBodyError;
  return named ? error.error : undefined;
}

function refusal(logger: Logger, error: unknown): Err<DomainError> {
  const reason = oauthErrorOf(error);
  if (reason === 'invalid_client') {
    logger.error(
      { event: 'auth.google_client_rejected', error: describeError(error) },
      'Google refused the credentials of this app.',
    );
  } else if (reason === 'access_denied') {
    logger.warn({ event: 'auth.google_sign_in_cancelled' }, 'A User cancelled the sign-in with Google.');
  } else {
    logger.warn(
      { event: 'auth.google_sign_in_refused', error: describeError(error) },
      'A sign-in with Google was refused.',
    );
  }
  return err(domainError('INVALID_INPUT', 'The sign-in with Google was refused.'));
}

function failedExchange(
  logger: Logger,
  error: unknown,
  exchange: { readonly requested: boolean },
): Err<DomainError> {
  return exchange.requested && !isRefusal(error)
    ? unavailable(logger, 'auth.google_exchange_failed', error)
    : refusal(logger, error);
}

function refused(logger: Logger, message: string): Err<DomainError> {
  logger.warn({ event: 'auth.google_sign_in_refused' }, message);
  return err(domainError('INVALID_INPUT', message));
}

function unavailable(logger: Logger, event: string, error: unknown): Err<DomainError> {
  logger.error({ event, error: describeError(error) }, 'Google could not be reached.');
  return err(domainError('DEPENDENCY_UNAVAILABLE', 'Google could not be reached.'));
}
