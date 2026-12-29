import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { allowInsecureRequests } from 'openid-client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { isErr, isOk } from '@repo/contracts';
import { type LogFields, type Logger } from '../../logging/ports/logger';
import { type PendingSignIn } from '../ports/google-sign-in';
import { createOpenIdGoogleSignIn } from './openid-google-sign-in';

const CLIENT_ID = 'client-id';
const CLIENT_SECRET = 'client-secret';
const REDIRECT_URI = new URL('http://127.0.0.1/auth/callback/google');
const CODE = 'the-code';

const signingKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const strangerKey = generateKeyPairSync('rsa', { modulusLength: 2048 });

let answer: {
  readonly key: KeyObject;
  readonly claims: Record<string, unknown>;
  readonly status: number;
};
let challenge = '';
let tokenRequests = 0;
let gate: Promise<void> = Promise.resolve();
let tokenEndpoint: { readonly kind: 'answers' | 'hangs' | 'stalls' | 'drops' | 'gated'; readonly status?: number; readonly body?: string; readonly challenge?: string; readonly contentType?: string } = {
  kind: 'answers',
};

const logged: LogFields[] = [];
const levels: string[] = [];
const logger: Logger = {
  error: (fields) => {
    levels.push('error');
    logged.push(fields);
  },
  warn: (fields) => {
    levels.push('warn');
    logged.push(fields);
  },
  info: (fields) => {
    levels.push('info');
    logged.push(fields);
  },
};

let server: Server;
let issuer: URL;

const base64url = (value: string | Buffer): string => Buffer.from(value).toString('base64url');

function idToken(key: KeyObject, claims: Record<string, unknown>): string {
  const header = base64url(JSON.stringify({ alg: 'RS256', kid: 'key-1', typ: 'JWT' }));
  const payload = base64url(JSON.stringify(claims));
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), key);
  return `${header}.${payload}.${base64url(signature)}`;
}

async function body(request: IncomingMessage): Promise<URLSearchParams> {
  let text = '';
  for await (const chunk of request) {
    text += String(chunk);
  }
  return new URLSearchParams(text);
}

function provider(): Server {
  return createServer((request, response) => {
    const reply = (status: number, json: unknown): void => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(json));
    };
    const origin = issuer.href.replace(/\/$/, '');
    if (request.url === '/.well-known/openid-configuration') {
      reply(200, {
        issuer: origin,
        authorization_endpoint: `${origin}/authorize`,
        token_endpoint: `${origin}/token`,
        jwks_uri: `${origin}/jwks`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
      });
      return;
    }
    if (request.url === '/jwks') {
      const jwk = signingKey.publicKey.export({ format: 'jwk' });
      reply(200, {
        keys: [{ ...jwk, kid: 'key-1', alg: 'RS256', use: 'sig' }],
      });
      return;
    }
    if (request.url === '/token') {
      tokenRequests += 1;
      if (tokenEndpoint.kind === 'hangs') return;
      if (tokenEndpoint.kind === 'gated') {
        void gate.then(() => {
          response.writeHead(500, { 'content-type': 'text/html' });
          response.end('Unavailable');
        });
        return;
      }
      if (tokenEndpoint.kind === 'stalls' || tokenEndpoint.kind === 'drops') {
        response.writeHead(tokenEndpoint.status ?? 200, {
          'content-type': tokenEndpoint.contentType ?? 'application/json',
          'content-length': '1000',
          ...(tokenEndpoint.challenge === undefined ? {} : { 'www-authenticate': tokenEndpoint.challenge }),
        });
        response.write('{"access_token":');
        if (tokenEndpoint.kind === 'drops') setTimeout(() => request.socket.destroy(), 20);
        return;
      }
      if (tokenEndpoint.status !== undefined) {
        response.writeHead(tokenEndpoint.status, {
          'content-type': tokenEndpoint.body?.startsWith('{') ? 'application/json' : 'text/html',
          ...(tokenEndpoint.challenge === undefined ? {} : { 'www-authenticate': tokenEndpoint.challenge }),
        });
        response.end(tokenEndpoint.body ?? '');
        return;
      }
      void body(request).then((form) => {
        const verifier = form.get('code_verifier') ?? '';
        const verified = createHash('sha256').update(verifier).digest('base64url') === challenge;
        if (form.get('code') !== CODE || !verified || answer.status !== 200) {
          reply(400, { error: 'invalid_grant' });
          return;
        }
        reply(200, {
          access_token: 'access',
          token_type: 'Bearer',
          expires_in: 3600,
          id_token: idToken(answer.key, answer.claims),
        });
      });
      return;
    }
    reply(404, {});
  });
}

function claims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: issuer.href.replace(/\/$/, ''),
    aud: CLIENT_ID,
    sub: 'google-ada',
    email: 'ada@example.com',
    name: 'Ada',
    iat: now,
    exp: now + 300,
    ...overrides,
  };
}

// eslint-disable-next-line @typescript-eslint/no-deprecated -- openid-client names a test issuer on 127.0.0.1 as the use of this switch
const OVER_HTTP = { execute: [allowInsecureRequests] };

const googleSignIn = (): ReturnType<typeof createOpenIdGoogleSignIn> =>
  createOpenIdGoogleSignIn(
    {
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      issuer,
      discovery: OVER_HTTP,
    },
    logger,
  );

async function beginAndReturn(state?: string): Promise<{
  pending: PendingSignIn;
  callbackUrl: URL;
  authorizationUrl: URL;
}> {
  const adapter = googleSignIn();
  const begun = await adapter.begin(REDIRECT_URI);
  expect(isOk(begun), 'beginning the sign-in was expected to succeed').toBe(true);
  if (!isOk(begun)) throw new Error('unreachable');
  const { authorizationUrl, pending } = begun.value;
  challenge = authorizationUrl.searchParams.get('code_challenge') ?? '';
  const callbackUrl = new URL(REDIRECT_URI);
  callbackUrl.searchParams.set('code', CODE);
  callbackUrl.searchParams.set('state', state ?? pending.state);
  return { pending, callbackUrl, authorizationUrl };
}

beforeAll(async () => {
  server = provider();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  issuer = new URL(`http://127.0.0.1:${String((server.address() as AddressInfo).port)}`);
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  answer = { key: signingKey.privateKey, claims: claims(), status: 200 };
  tokenEndpoint = { kind: 'answers' };
  logged.length = 0;
  levels.length = 0;
});

describe('createOpenIdGoogleSignIn', () => {
  it('sends the browser to the provider with PKCE, a state, and the scopes it needs', async () => {
    const { authorizationUrl, pending } = await beginAndReturn();

    expect(authorizationUrl.origin + authorizationUrl.pathname).toBe(`${issuer.origin}/authorize`);
    expect(Object.fromEntries(authorizationUrl.searchParams)).toEqual({
      client_id: CLIENT_ID,
      response_type: 'code',
      redirect_uri: REDIRECT_URI.href,
      scope: 'openid email profile',
      code_challenge: createHash('sha256').update(pending.codeVerifier).digest('base64url'),
      code_challenge_method: 'S256',
      state: pending.state,
    });
  });

  it('begins every sign-in with a state and a verifier of its own', async () => {
    const first = await beginAndReturn();
    const second = await beginAndReturn();

    expect(second.pending.state).not.toBe(first.pending.state);
    expect(second.pending.codeVerifier).not.toBe(first.pending.codeVerifier);
  });

  it('answers with the person the verified ID token names', async () => {
    const { pending, callbackUrl } = await beginAndReturn();

    const result = await googleSignIn().complete(callbackUrl, pending);

    expect(isOk(result) && result.value).toEqual({
      sub: 'google-ada',
      email: 'ada@example.com',
      name: 'Ada',
    });
    expect(logged).toEqual([]);
  });

  it('leaves out an email or a name the token does not carry as text', async () => {
    answer = { ...answer, claims: claims({ email: undefined, name: 42 }) };
    const { pending, callbackUrl } = await beginAndReturn();

    const result = await googleSignIn().complete(callbackUrl, pending);

    expect(isOk(result) && result.value).toEqual({
      sub: 'google-ada',
      email: undefined,
      name: undefined,
    });
  });

  it('refuses a callback whose state is not the one it was sent with', async () => {
    const { pending, callbackUrl } = await beginAndReturn('forged');

    const result = await googleSignIn().complete(callbackUrl, pending);

    expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
    expect(logged.map((fields) => fields.event)).toEqual(['auth.google_sign_in_refused']);
  });

  it.each(['id_token', 'token'])(
    'refuses a callback that carries %s, without asking Google for anything',
    async (parameter) => {
      const { pending, callbackUrl } = await beginAndReturn();
      callbackUrl.searchParams.set(parameter, 'forged');
      tokenRequests = 0;

      const result = await googleSignIn().complete(callbackUrl, pending);

      expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
      expect(logged.map((fields) => fields.event)).toEqual(['auth.google_sign_in_refused']);
      expect(tokenRequests).toBe(0);
    },
  );

  it.each([
    ['no code', (url: URL) => {
        url.searchParams.delete('code');
      },
    ],
    ['another state', (url: URL) => {
        url.searchParams.set('state', 'forged');
      },
    ],
    ['no state', (url: URL) => {
        url.searchParams.delete('state');
      },
    ],
  ])('refuses a callback that carries %s, without asking Google', async (_case, change) => {
    const { pending, callbackUrl } = await beginAndReturn();
    change(callbackUrl);
    tokenRequests = 0;

    const result = await googleSignIn().complete(callbackUrl, pending);

    expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
    expect(logged.map((fields) => fields.event)).toEqual(['auth.google_sign_in_refused']);
    expect(tokenRequests).toBe(0);
  });

  it('judges each callback by its own exchange when a forged one and a failing one run together', async () => {
    const adapter = googleSignIn();
    const real = await beginAndReturn();
    const forged = await beginAndReturn();
    forged.callbackUrl.searchParams.set('id_token', 'forged');
    let release: () => void = () => undefined;
    gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    tokenEndpoint = { kind: 'gated' };

    tokenRequests = 0;

    const failing = adapter.complete(real.callbackUrl, real.pending);
    const forging = adapter.complete(forged.callbackUrl, forged.pending);
    const refused = await forging;
    while (tokenRequests === 0) await new Promise((resolve) => setTimeout(resolve, 5));
    release();
    const unavailable = await failing;

    expect(isErr(refused) && refused.error.code).toBe('INVALID_INPUT');
    expect(isErr(unavailable) && unavailable.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event).toSorted()).toEqual([
      'auth.google_exchange_failed',
      'auth.google_sign_in_refused',
    ]);
  });

  it('refuses a callback that says the person declined', async () => {
    const { pending, callbackUrl } = await beginAndReturn();
    callbackUrl.searchParams.delete('code');
    callbackUrl.searchParams.set('error', 'access_denied');

    const result = await googleSignIn().complete(callbackUrl, pending);

    expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
    expect(logged.map((fields) => fields.event)).toEqual(['auth.google_sign_in_cancelled']);
    expect(levels).toEqual(['warn']);
  });

  it('logs a refusal from Google as a warning, carrying no token', async () => {
    const { pending, callbackUrl } = await beginAndReturn();
    answer = { ...answer, status: 400 };

    await googleSignIn().complete(callbackUrl, pending);

    expect(levels).toEqual(['warn']);
    expect(JSON.stringify(logged)).not.toContain(CODE);
    expect(JSON.stringify(logged)).not.toContain(pending.state);
  });

  it.each([
    ['invalid_client', true],
    ['invalid_client', false],
    ['invalid_request', true],
    ['unauthorized_client', true],
    ['server_error', true],
    ['temporarily_unavailable', false],
    ['anything_else', true],
  ] as const)('writes no error line for a callback carrying error=%s (right state: %s), and asks Google for nothing', async (error, rightState) => {
    const { pending, callbackUrl } = await beginAndReturn(rightState ? undefined : 'someone-elses-state');
    callbackUrl.searchParams.delete('code');
    callbackUrl.searchParams.set('error', error);
    callbackUrl.searchParams.set('error_description', 'invalid_client');
    tokenRequests = 0;

    const result = await googleSignIn().complete(callbackUrl, pending);

    expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
    expect(tokenRequests).toBe(0);
    expect(levels).not.toContain('error');
    expect(logged.map((fields) => fields.event)).toEqual(['auth.google_sign_in_refused']);
  });

  it.each([
    ['a forged code', { code: 'forged' }, 1],
    ['a missing code', { code: null }, 0],
    ['a forged id_token', { id_token: 'forged' }, 0],
    ['an issuer that is not Google', { iss: 'https://evil.example' }, 0],
  ] as const)('writes no error line for a callback with %s, and makes the expected token requests', async (_case, changes, requests) => {
    const { pending, callbackUrl } = await beginAndReturn();
    for (const [name, value] of Object.entries(changes)) {
      if (value === null) callbackUrl.searchParams.delete(name);
      else callbackUrl.searchParams.set(name, value);
    }
    tokenRequests = 0;

    const result = await googleSignIn().complete(callbackUrl, pending);

    expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
    expect(tokenRequests).toBe(requests);
    expect(levels).not.toContain('error');
  });

  it.each([
    ['a 500', { kind: 'answers', status: 500, body: 'Internal error' }],
    ['a 503', { kind: 'answers', status: 503, body: '<html>Unavailable</html>' }],
    ['a 500 with an OAuth error body', { kind: 'answers', status: 500, body: '{"error":"server_error"}' }],
    ['a 502 with no body', { kind: 'answers', status: 502 }],
  ] as const)('reports %s from the token endpoint as Google being unavailable, not a refusal', async (_case, reply) => {
    const { pending, callbackUrl } = await beginAndReturn();
    tokenEndpoint = reply;

    const result = await googleSignIn().complete(callbackUrl, pending);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['auth.google_exchange_failed']);
  });

  it.each([
    ['does not answer in time', { kind: 'hangs' }],
    ['stalls while its answer is read', { kind: 'stalls' }],
    ['drops the connection part-way through its answer', { kind: 'drops' }],
  ] as const)('reports a token endpoint that %s as Google being unavailable', async (_case, reply) => {
    const adapter = createOpenIdGoogleSignIn(
      {
        clientId: CLIENT_ID,
        clientSecret: CLIENT_SECRET,
        issuer,
        discovery: { ...OVER_HTTP, timeout: 0.3 },
      },
      logger,
    );
    const begun = await adapter.begin(REDIRECT_URI);
    if (!isOk(begun)) throw new Error('unreachable');
    challenge = begun.value.authorizationUrl.searchParams.get('code_challenge') ?? '';
    const callbackUrl = new URL(REDIRECT_URI);
    callbackUrl.searchParams.set('code', CODE);
    callbackUrl.searchParams.set('state', begun.value.pending.state);
    tokenEndpoint = reply;

    const result = await adapter.complete(callbackUrl, begun.value.pending);

    expect(isErr(result) && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual(['auth.google_exchange_failed']);
  });

  it('still refuses a 400 that Google answers with an error of its own', async () => {
    const { pending, callbackUrl } = await beginAndReturn();
    answer = { ...answer, status: 400 };

    const result = await googleSignIn().complete(callbackUrl, pending);

    expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
    expect(logged.map((fields) => fields.event)).toEqual(['auth.google_sign_in_refused']);
  });

  it('refuses when the verifier is not the one the challenge was made from', async () => {
    const { pending, callbackUrl } = await beginAndReturn();

    const result = await googleSignIn().complete(callbackUrl, {
      ...pending,
      codeVerifier: 'x'.repeat(43),
    });

    expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
  });

  const TOKENS: readonly (readonly [
    string,
    { key?: KeyObject; claims?: Record<string, unknown> },
  ])[] = [
    ['signed by a key the provider does not publish', { key: strangerKey.privateKey }],
    ['issued for another client', { claims: { aud: 'someone-else' } }],
    ['issued by another provider', { claims: { iss: 'https://accounts.example.com' } }],
    ['already expired', { claims: { exp: Math.floor(Date.now() / 1000) - 600 } }],
  ];

  it.each(TOKENS)('refuses an ID token %s', async (_case, change) => {
    answer = {
      ...answer,
      key: change.key ?? answer.key,
      claims: { ...answer.claims, ...change.claims },
    };
    const { pending, callbackUrl } = await beginAndReturn();

    const result = await googleSignIn().complete(callbackUrl, pending);

    expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
  });

  it('reports a provider it cannot reach as unavailable, and tries again next time', async () => {
    const unreachable = createOpenIdGoogleSignIn(
      {
        clientId: CLIENT_ID,
        clientSecret: CLIENT_SECRET,
        issuer: new URL('http://127.0.0.1:1'),
        discovery: OVER_HTTP,
      },
      logger,
    );

    const first = await unreachable.begin(REDIRECT_URI);
    const second = await unreachable.complete(REDIRECT_URI, {
      state: 's',
      codeVerifier: 'v',
    });

    expect(isErr(first) && first.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(isErr(second) && second.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(logged.map((fields) => fields.event)).toEqual([
      'auth.google_discovery_failed',
      'auth.google_discovery_failed',
    ]);
  });
});

const CHALLENGES = {
  none: undefined,
  basic: 'Basic realm="google"',
  bearer: 'Bearer error="invalid_client"',
} as const;

type Body = 'invalid_client' | 'other' | 'text' | 'stalled' | 'dropped' | 'html-stalled' | 'html-dropped';

const STALLED_LIMIT_MS = 300;

async function exchangeAnswering(status: number, shape: keyof typeof CHALLENGES, body: Body) {
  const adapter = createOpenIdGoogleSignIn(
    {
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      issuer,
      discovery: OVER_HTTP,
    },
    logger,
  );
  const begun = await adapter.begin(REDIRECT_URI);
  if (!isOk(begun)) throw new Error('discovery did not complete');
  challenge = begun.value.authorizationUrl.searchParams.get('code_challenge') ?? '';
  const callbackUrl = new URL(REDIRECT_URI);
  callbackUrl.searchParams.set('code', CODE);
  callbackUrl.searchParams.set('state', begun.value.pending.state);
  const www = CHALLENGES[shape];
  const header = www === undefined ? {} : { challenge: www };
  tokenEndpoint =
    body === 'stalled' || body === 'dropped'
      ? { kind: body === 'stalled' ? 'stalls' : 'drops', status, ...header }
      : body === 'html-stalled' || body === 'html-dropped'
        ? { kind: body === 'html-stalled' ? 'stalls' : 'drops', status, contentType: 'text/html', ...header }
        : {
          kind: 'answers',
          status,
          body:
            body === 'invalid_client'
              ? '{"error":"invalid_client"}'
              : body === 'other'
                ? '{"error":"invalid_grant"}'
                : 'Unauthorized',
          ...header,
        };
  const realTimeout = AbortSignal.timeout.bind(AbortSignal);
  const limited = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => realTimeout(STALLED_LIMIT_MS));
  try {
    return await adapter.complete(callbackUrl, begun.value.pending);
  } finally {
    limited.mockRestore();
  }
}

describe('the token endpoint answering a sign-in', () => {
  it.each([
  [400, 'none', 'invalid_client', 'error', 'auth.google_client_rejected', 'INVALID_INPUT'],
  [400, 'none', 'other', 'warn', 'auth.google_sign_in_refused', 'INVALID_INPUT'],
  [400, 'none', 'text', 'warn', 'auth.google_sign_in_refused', 'INVALID_INPUT'],
  [400, 'none', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [400, 'none', 'dropped', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [400, 'basic', 'invalid_client', 'error', 'auth.google_client_rejected', 'INVALID_INPUT'],
  [400, 'basic', 'other', 'warn', 'auth.google_sign_in_refused', 'INVALID_INPUT'],
  [400, 'basic', 'text', 'warn', 'auth.google_sign_in_refused', 'INVALID_INPUT'],
  [400, 'basic', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [400, 'basic', 'dropped', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [400, 'bearer', 'invalid_client', 'error', 'auth.google_client_rejected', 'INVALID_INPUT'],
  [400, 'bearer', 'other', 'error', 'auth.google_client_rejected', 'INVALID_INPUT'],
  [400, 'bearer', 'text', 'error', 'auth.google_client_rejected', 'INVALID_INPUT'],
  [400, 'bearer', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [400, 'bearer', 'dropped', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [401, 'none', 'invalid_client', 'error', 'auth.google_client_rejected', 'INVALID_INPUT'],
  [401, 'none', 'other', 'warn', 'auth.google_sign_in_refused', 'INVALID_INPUT'],
  [401, 'none', 'text', 'warn', 'auth.google_sign_in_refused', 'INVALID_INPUT'],
  [401, 'none', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [401, 'none', 'dropped', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [401, 'basic', 'invalid_client', 'error', 'auth.google_client_rejected', 'INVALID_INPUT'],
  [401, 'basic', 'other', 'warn', 'auth.google_sign_in_refused', 'INVALID_INPUT'],
  [401, 'basic', 'text', 'warn', 'auth.google_sign_in_refused', 'INVALID_INPUT'],
  [401, 'basic', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [401, 'basic', 'dropped', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [401, 'bearer', 'invalid_client', 'error', 'auth.google_client_rejected', 'INVALID_INPUT'],
  [401, 'bearer', 'other', 'error', 'auth.google_client_rejected', 'INVALID_INPUT'],
  [401, 'bearer', 'text', 'error', 'auth.google_client_rejected', 'INVALID_INPUT'],
  [401, 'bearer', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [401, 'bearer', 'dropped', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [500, 'none', 'invalid_client', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [500, 'none', 'text', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [500, 'none', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [500, 'basic', 'invalid_client', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [500, 'basic', 'text', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [500, 'basic', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [500, 'bearer', 'invalid_client', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [500, 'bearer', 'text', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [500, 'bearer', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [503, 'none', 'invalid_client', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [503, 'none', 'text', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [503, 'none', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [503, 'basic', 'invalid_client', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [503, 'basic', 'text', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [503, 'basic', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [503, 'bearer', 'invalid_client', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [503, 'bearer', 'text', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [503, 'bearer', 'stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [200, 'none', 'html-stalled', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [200, 'none', 'html-dropped', 'error', 'auth.google_exchange_failed', 'DEPENDENCY_UNAVAILABLE'],
  [200, 'none', 'text', 'warn', 'auth.google_sign_in_refused', 'INVALID_INPUT'],
  ] as const)(
    'answers %s with challenge %s and body %s with one %s line, %s, and the code %s',
    async (status, shape, body, level, event, code) => {
      const result = await exchangeAnswering(status, shape, body);

      expect(isErr(result) && result.error.code).toBe(code);
      expect(levels).toEqual([level]);
      expect(logged.map((fields) => fields.event)).toEqual([event]);
    },
  );
});
