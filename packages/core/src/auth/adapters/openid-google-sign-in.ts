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

type Exchange = { requested: boolean; unreadable: boolean };

const NO_BODY_STATUSES: ReadonlySet<number> = new Set([101, 204, 205, 304]);

async function buffered(response: Response, exchange: Exchange): Promise<Response> {
  let bytes: ArrayBuffer;
  try {
    bytes = await response.arrayBuffer();
  } catch (error) {
    exchange.unreadable = true;
    throw error;
  }
  return new Response(NO_BODY_STATUSES.has(response.status) ? null : bytes, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

export function createOpenIdGoogleSignIn(
  options: OpenIdGoogleSignInOptions,
  logger: Logger,
): GoogleSignIn {
  let discovered: Promise<client.Configuration> | undefined;
  const exchanges = new AsyncLocalStorage<Exchange>();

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
        config[client.customFetch] = async (url, init) => {
          const exchange = exchanges.getStore();
          if (exchange === undefined) return send(url, init);
          exchange.requested = true;
          return buffered(await send(url, init), exchange);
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
      const exchange: Exchange = { requested: false, unreadable: false };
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
        return await failedExchange(logger, error, exchange);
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

const EXCHANGE_FAILED = 'auth.google_exchange_failed';
const SERVER_ERROR_STATUS = 500;

const VALIDATION_FAILURES: ReadonlySet<string | undefined> = new Set([
  'OAUTH_INVALID_RESPONSE',
  'OAUTH_JWT_CLAIM_COMPARISON_FAILED',
  'OAUTH_JWT_TIMESTAMP_CHECK_FAILED',
  'OAUTH_JSON_ATTRIBUTE_COMPARISON_FAILED',
]);

const CREDENTIALS_REFUSED = 'invalid_client';

function answerOf(error: unknown): Response | undefined {
  if (
    error instanceof client.ResponseBodyError ||
    error instanceof client.WWWAuthenticateChallengeError
  ) {
    return error.response;
  }
  return error instanceof client.ClientError && error.cause instanceof Response
    ? error.cause
    : undefined;
}

function jsonNamesRefusedCredentials(body: string): boolean {
  try {
    const answered: unknown = JSON.parse(body);
    return (
      typeof answered === 'object' &&
      answered !== null &&
      Reflect.get(answered, 'error') === CREDENTIALS_REFUSED
    );
  } catch {
    return false;
  }
}

async function namesRefusedCredentials(error: unknown): Promise<boolean> {
  if (error instanceof client.ResponseBodyError) return error.error === CREDENTIALS_REFUSED;
  if (!(error instanceof client.WWWAuthenticateChallengeError)) return false;
  return (
    error.cause.some((challenge) => challenge.parameters['error'] === CREDENTIALS_REFUSED) ||
    jsonNamesRefusedCredentials(await error.response.clone().text())
  );
}

function saysNoOrFailsValidation(error: unknown): boolean {
  if (error instanceof client.AuthorizationResponseError) return true;
  if (error instanceof client.ResponseBodyError) return true;
  if (error instanceof client.WWWAuthenticateChallengeError) return true;
  if (!(error instanceof client.ClientError)) return false;
  return VALIDATION_FAILURES.has(error.code) || error.cause instanceof Response;
}

function refusal(logger: Logger, error: unknown): Err<DomainError> {
  if (
    error instanceof client.AuthorizationResponseError &&
    error.error === 'access_denied'
  ) {
    logger.warn({ event: 'auth.google_sign_in_cancelled' }, 'A User cancelled the sign-in with Google.');
  } else {
    logger.warn(
      { event: 'auth.google_sign_in_refused', error: describeError(error) },
      'A sign-in with Google was refused.',
    );
  }
  return err(domainError('INVALID_INPUT', 'The sign-in with Google was refused.'));
}

function rejectedCredentials(logger: Logger, error: unknown): Err<DomainError> {
  logger.error(
    { event: 'auth.google_client_rejected', error: describeError(error) },
    'Google refused the credentials of this app.',
  );
  return err(domainError('INVALID_INPUT', 'The sign-in with Google was refused.'));
}

async function failedExchange(
  logger: Logger,
  error: unknown,
  exchange: Exchange,
): Promise<Err<DomainError>> {
  if (!exchange.requested) return refusal(logger, error);
  const status = answerOf(error)?.status;
  if (exchange.unreadable || (status !== undefined && status >= SERVER_ERROR_STATUS)) {
    return unavailable(logger, EXCHANGE_FAILED, error);
  }
  if (await namesRefusedCredentials(error)) return rejectedCredentials(logger, error);
  return saysNoOrFailsValidation(error) ? refusal(logger, error) : unavailable(logger, EXCHANGE_FAILED, error);
}

function refused(logger: Logger, message: string): Err<DomainError> {
  logger.warn({ event: 'auth.google_sign_in_refused' }, message);
  return err(domainError('INVALID_INPUT', message));
}

function unavailable(logger: Logger, event: string, error: unknown): Err<DomainError> {
  logger.error({ event, error: describeError(error) }, 'Google could not be reached.');
  return err(domainError('DEPENDENCY_UNAVAILABLE', 'Google could not be reached.'));
}
