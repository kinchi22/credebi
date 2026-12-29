import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestError } from './instrumentation';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({
  after: () => {
    throw new Error('`after` was called outside a request scope.');
  },
}));

const lines = vi.hoisted(() => ({ written: [] as Record<string, unknown>[] }));
vi.mock('./server/logger', () => ({
  stderr: () => undefined,
  createLogger: () => ({
    error: (fields: Record<string, unknown>) => {
      lines.written.push(fields);
    },
    warn: (fields: Record<string, unknown>) => {
      lines.written.push(fields);
    },
    info: (fields: Record<string, unknown>) => {
      lines.written.push(fields);
    },
  }),
}));

const WEBHOOK = 'https://discord.com/api/webhooks/1/token';

const REQUEST = { path: '/entries/abc?memo=Secret', method: 'GET', headers: {} } as const;
const CONTEXT = {
  routerKind: 'App Router',
  routePath: '/entries/[id]',
  routeType: 'render',
  renderSource: 'react-server-components',
  revalidateReason: undefined,
} as const;

const posted: { url: string; body: string }[] = [];

beforeEach(() => {
  lines.written.length = 0;
  posted.length = 0;
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    posted.push({ url, body: init.body as string });
    return new Response(null, { status: 204 });
  });
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('DISCORD_ALERTS_WEBHOOK_URL', WEBHOOK);
  vi.stubEnv('DATABASE_URL', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('onRequestError', () => {
  it('reads the environment on the first failure, and with no request scope returns only once the send has been answered, although the rest of the environment is invalid', async () => {
    for (let index = 0; index < 3; index += 1) {
      await onRequestError(new Error('Secret memo'), REQUEST, CONTEXT);
    }

    expect(lines.written).toHaveLength(3);
    expect(posted).toHaveLength(1);
    expect(posted[0]?.url).toBe(WEBHOOK);
    expect(posted[0]?.body).toContain('Server errors');
    expect(posted[0]?.body).toContain('`/entries/[id]`');
    expect(posted[0]?.body).not.toContain('Secret');
    expect(posted[0]?.body).not.toContain('abc');
  });
});
