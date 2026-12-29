import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest, type NextResponse } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from './proxy';

const runsOn = (path: string): boolean =>
  unstable_doesMiddlewareMatch({ config, url: `https://books.example${path}` });

describe('proxy', () => {
  it.each([
    '/mcp',
    '/.well-known/oauth-protected-resource/mcp',
    '/.well-known/oauth-authorization-server',
    '/oauth/token',
  ])('leaves %s alone', (path) => {
    expect(runsOn(path)).toBe(false);
  });

  it.each([
    '/',
    '/entries',
    '/mcp-guide',
    '/mcpx/entries',
    '/sign-in',
    '/auth/callback/google',
    '/oauth/authorize',
    '/oauth/tokens',
  ])(
    'runs on %s',
    (path) => {
      expect(runsOn(path)).toBe(true);
    },
  );
});

type Sent = {
  readonly method?: string;
  readonly path?: string;
  readonly destination?: string | undefined;
  readonly cookie?: string | undefined;
};

const answer = ({
  method = 'GET',
  path = '/entries?page=2',
  destination,
  cookie,
}: Sent): NextResponse => {
  const headers = new Headers();
  if (destination !== undefined) headers.set('sec-fetch-dest', destination);
  if (cookie !== undefined) headers.set('cookie', cookie);
  return proxy(new NextRequest(`https://books.example${path}`, { method, headers }));
};

const forwardedPath = (response: NextResponse): string | null =>
  response.headers.get('x-middleware-request-x-requested-path');

describe('the session cookie on a response', () => {
  it.each(['GET', 'HEAD'])('is renewed for 400 days by a document %s that carries it', (method) => {
    const response = answer({ method, destination: 'document', cookie: 'session=token' });

    expect(response.cookies.getAll()).toStrictEqual([
      {
        name: 'session',
        value: 'token',
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 34_560_000,
        expires: expect.any(Date) as Date,
      },
    ]);
    expect(response.headers.get('set-cookie')).toContain('Max-Age=34560000');
    expect(forwardedPath(response)).toBe('/entries?page=2');
  });

  it.each<[string, Sent]>([
    ['a fetch', { destination: 'empty', cookie: 'session=token' }],
    ['a request that names no destination', { cookie: 'session=token' }],
    ['a POST', { method: 'POST', destination: 'document', cookie: 'session=token' }],
    ['sign-in', { path: '/sign-in', destination: 'document', cookie: 'session=token' }],
    ['a route under sign-in', { path: '/sign-in/google', destination: 'document', cookie: 'session=token' }],
    ['the sign-in callback', { path: '/auth/callback/google', destination: 'document', cookie: 'session=token' }],
    ['a document load with no session cookie', { destination: 'document', cookie: 'locale=ko' }],
  ])('is not set in answer to %s, which still has its path forwarded', (_case, sent) => {
    const response = answer(sent);

    expect(response.headers.get('set-cookie')).toBeNull();
    expect(forwardedPath(response)).toBe(sent.path ?? '/entries?page=2');
  });
});
