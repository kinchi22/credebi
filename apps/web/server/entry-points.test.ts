import { domainError } from '@repo/contracts';
import { TRPCError } from '@trpc/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as mcpGet } from '../app/mcp/route';
import { POST as tokenPost } from '../app/oauth/token/route';
import { createContext } from './context';
import { toTrpcError } from './domain-error';
import { createCallerFactory, publicProcedure, router, sessionProcedure } from './trpc';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({ after: () => undefined }));
vi.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));

const written = vi.hoisted(() => ({ lines: [] as Record<string, unknown>[] }));
vi.mock('./logger', () => ({
  stderr: () => undefined,
  createLogger: () => ({
    error: (fields: Record<string, unknown>) => {
      written.lines.push(fields);
    },
  }),
}));

const events = (): unknown[] => written.lines.map((line) => line['event']);

beforeEach(() => {
  written.lines.length = 0;
  vi.stubEnv('DATABASE_URL', '');
  vi.stubEnv('VERCEL_ENV', 'preview');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const appRouter = router({
  breaks: publicProcedure.query((): string => {
    throw new Error('Secret memo');
  }),
  refuses: publicProcedure.query((): string => {
    throw toTrpcError(domainError('INVALID_INPUT', 'No.'));
  }),
  missing: publicProcedure.query((): string => {
    throw toTrpcError(domainError('NOT_FOUND', 'Gone.'));
  }),
  down: publicProcedure.query((): string => {
    throw toTrpcError(domainError('DEPENDENCY_UNAVAILABLE', 'Down.'));
  }),
  signedOutBreak: sessionProcedure.query((): string => {
    throw new Error('Secret memo');
  }),
  fine: publicProcedure.query(() => 'ok'),
});

const caller = createCallerFactory(appRouter)({
  container: {
    resolveSession: () => Promise.resolve({ ok: true, value: { userId: 'u', scopes: [] } }),
  },
  sessionToken: undefined,
} as never);

describe('the tRPC procedures', () => {
  it('write one line for an unexpected exception, and the caller still gets it', async () => {
    await expect(caller.breaks()).rejects.toBeInstanceOf(TRPCError);

    expect(written.lines).toStrictEqual([
      {
        event: 'trpc.procedure_failed',
        error: { name: 'Error', message: 'Secret memo' },
      },
    ]);
  });

  it('write one line for an unexpected exception in a signed-in procedure', async () => {
    await expect(caller.signedOutBreak()).rejects.toBeInstanceOf(TRPCError);

    expect(events()).toEqual(['trpc.procedure_failed']);
  });

  it.each(['refuses', 'missing', 'down', 'fine'] as const)(
    'write nothing for %s, an expected outcome or one an adapter already logged',
    async (name) => {
      await caller[name]().catch(() => undefined);

      expect(written.lines).toEqual([]);
    },
  );
});

describe('createContext', () => {
  it('writes one line when the environment is invalid, and still throws', async () => {
    await expect(createContext()).rejects.toThrow();

    expect(events()).toEqual(['context.failed']);
  });
});

describe('the token route', () => {
  it('writes one line for an exception it does not handle, and still throws', async () => {
    const request = new Request('https://credebi.example/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=authorization_code',
    });

    await expect(tokenPost(request)).rejects.toThrow();

    expect(written.lines).toHaveLength(1);
    expect(written.lines[0]).toMatchObject({ event: 'oauth.token_failed', routePath: '/oauth/token' });
  });

  it('writes one line carrying the connection code when the client drops the upload, and still throws', async () => {
    const dropped = Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' });
    const request = new Request('https://credebi.example/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new ReadableStream({
        start: (controller) => {
          controller.error(dropped);
        },
      }),
      duplex: 'half',
    } as RequestInit);

    await expect(tokenPost(request)).rejects.toThrow();

    expect(written.lines).toHaveLength(1);
    expect(written.lines[0]).toMatchObject({
      event: 'oauth.token_failed',
      error: { code: 'ECONNRESET' },
    });
  });

  it('writes nothing for a request it refuses', async () => {
    const request = new Request('https://credebi.example/oauth/token', {
      method: 'POST',
      body: 'x',
    });

    const response = await tokenPost(request);

    expect(response.status).toBe(400);
    expect(written.lines).toEqual([]);
  });
});

describe('the MCP route', () => {
  it('writes one line for an exception it does not handle, and still throws', async () => {
    const request = new Request('https://credebi.example/mcp', {
      headers: { authorization: 'Bearer token' },
    });

    await expect(mcpGet(request)).rejects.toThrow();

    expect(written.lines).toHaveLength(1);
    expect(written.lines[0]).toMatchObject({ event: 'mcp.request_failed', routePath: '/mcp' });
  });
});
