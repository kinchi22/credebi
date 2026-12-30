import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { domainError } from '@repo/contracts';
import { type LogFields, type Logger } from '@repo/core';
import { redirect } from 'next/navigation';
import { describe, expect, it } from 'vitest';
import { toTrpcError } from './domain-error';
import {
  ASSISTANT_PATH,
  ASSETS_AND_LIABILITIES_PATH,
  ASSETS_AND_LIABILITIES_TREND_PATH,
  BUDGET_PATH,
  BUDGET_PLAN_PATH,
  ENTRY_SEARCH_PATH,
  INCOME_STATEMENT_PATH,
  SIGNED_IN_HOME,
} from './return-path';
import { createReadSection } from './section-read';

type Line = { readonly fields: LogFields; readonly message: string };

const DOCUMENT = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' };

function reading(headers: Record<string, string> = DOCUMENT): {
  readonly lines: Line[];
  readonly order: string[];
  readonly read: ReturnType<typeof createReadSection>;
} {
  const lines: Line[] = [];
  const order: string[] = [];
  const logger: Logger = {
    error: (fields, message) => {
      order.push('logged');
      lines.push({ fields, message });
    },
    warn: () => undefined,
    info: () => undefined,
  };
  const settled = async (): Promise<void> => {
    await Promise.resolve();
    order.push('settled');
  };
  const read = createReadSection(
    () => logger,
    settled,
    () => Promise.resolve(new Headers(headers)),
  );
  return { lines, order, read };
}

const pageRoutes = readdirSync(fileURLToPath(new URL('../app', import.meta.url)), { recursive: true, encoding: 'utf8' })
  .map((file) => `/${file}`)
  .filter((file) => file.endsWith('/page.tsx'))
  .map((file) => file.slice(0, -'/page.tsx'.length).replaceAll(/\/\([^/]*\)/g, ''));

const boom = (): Promise<never> => Promise.reject(new TypeError('boom'));

describe('reading a section that answers its own failed read', () => {
  it('hands over what was read and reports nothing', async () => {
    const { lines, read } = reading();

    await expect(read(SIGNED_IN_HOME, () => Promise.resolve('the Entries'))).resolves.toEqual({
      outcome: 'read',
      data: 'the Entries',
    });
    expect(lines).toEqual([]);
  });

  it('says the read was missed and reports the failure as the request-error hook does', async () => {
    const { lines, read } = reading();

    await expect(read(SIGNED_IN_HOME, boom)).resolves.toEqual({ outcome: 'missed' });
    expect(lines).toStrictEqual([
      {
        fields: {
          event: 'request.failed',
          method: 'GET',
          routePath: '/entries',
          routeType: 'render',
          renderSource: 'react-server-components',
          error: { name: 'TypeError', message: 'boom' },
        },
        message: 'A request failed on the server.',
      },
    ]);
  });

  it.each([
    ['a page load', DOCUMENT, 'GET', 'render', 'react-server-components'],
    ['a client navigation or refresh', { accept: '*/*' }, 'GET', 'render', 'react-server-components-payload'],
    ['a request naming nothing it accepts', {}, 'GET', 'render', 'react-server-components-payload'],
    ['a Server Action', { accept: 'text/x-component', 'next-action': 'Secret' }, 'POST', 'action', 'react-server-components-payload'],
    [
      'a form posted before hydration',
      { ...DOCUMENT, 'content-type': 'multipart/form-data; boundary=Secret' },
      'POST',
      'action',
      'react-server-components',
    ],
    [
      'a URL-encoded form post',
      { ...DOCUMENT, 'content-type': 'application/x-www-form-urlencoded' },
      'POST',
      'action',
      'react-server-components',
    ],
  ])('tells a render of %s apart, logging no header value', async (_, headers, method, routeType, renderSource) => {
    const { lines, read } = reading(headers);

    await read(ENTRY_SEARCH_PATH, boom);

    expect(lines[0]?.fields).toMatchObject({ method, routeType, renderSource });
    expect(JSON.stringify(lines)).not.toContain('Secret');
  });

  it.each([
    SIGNED_IN_HOME,
    ASSISTANT_PATH,
    ENTRY_SEARCH_PATH,
    INCOME_STATEMENT_PATH,
    BUDGET_PATH,
    BUDGET_PLAN_PATH,
    ASSETS_AND_LIABILITIES_PATH,
    ASSETS_AND_LIABILITIES_TREND_PATH,
  ])('is given the route template of a page that exists, %s', (routePath) => {
    expect(pageRoutes).toContain(routePath);
  });

  it('awaits the send before it answers', async () => {
    const { order, read } = reading();

    await read(SIGNED_IN_HOME, boom);
    order.push('answered');

    expect(order).toEqual(['logged', 'settled', 'answered']);
  });

  it('marks a failure already logged, so that it counts once', async () => {
    const { lines, read } = reading();
    const thrown = toTrpcError(domainError('DEPENDENCY_UNAVAILABLE', 'The entries could not be read.'));

    await read(ENTRY_SEARCH_PATH, () => Promise.reject(thrown));

    expect(lines[0]?.fields).toHaveProperty('alreadyLogged', true);
  });

  it('throws a redirect on, reporting nothing', async () => {
    const { lines, read } = reading();

    await expect(read(SIGNED_IN_HOME, () => Promise.resolve().then(() => redirect('/sign-in')))).rejects.toThrow(
      'NEXT_REDIRECT',
    );
    expect(lines).toEqual([]);
  });
});
