import { describe, expect, it, vi } from 'vitest';
import { sampleMessage } from '../domain/message';
import { createDiscordWebhook } from './discord-webhook';

const MESSAGE = sampleMessage('Database unreachable', new Date('2027-01-15T08:00:00.000Z'), 'test');

describe('createDiscordWebhook', () => {
  it('posts the message as JSON to the webhook', async () => {
    const calls: { url: string; method?: string; type: string | null; body: unknown }[] = [];
    const deliver = createDiscordWebhook({
      url: 'https://discord.com/api/webhooks/1/token',
      fetch: (input, init) => {
        calls.push({
          url: input as string,
          ...(init?.method === undefined ? {} : { method: init.method }),
          type: new Headers(init?.headers).get('content-type'),
          body: JSON.parse(init?.body as string) as unknown,
        });
        return Promise.resolve(new Response(null, { status: 204 }));
      },
    });

    await deliver(MESSAGE);

    expect(calls).toEqual([
      {
        url: 'https://discord.com/api/webhooks/1/token',
        method: 'POST',
        type: 'application/json',
        body: JSON.parse(JSON.stringify(MESSAGE)) as unknown,
      },
    ]);
  });

  it('rejects when Discord answers with a failure', async () => {
    const deliver = createDiscordWebhook({
      url: 'https://discord.com/api/webhooks/1/token',
      fetch: () => Promise.resolve(new Response('slow down', { status: 429 })),
    });

    await expect(deliver(MESSAGE)).rejects.toThrow('Discord answered 429.');
  });

  it('rejects when Discord does not answer within the timeout', async () => {
    const deliver = createDiscordWebhook({
      url: 'https://discord.com/api/webhooks/1/token',
      timeoutMs: 10,
      fetch: (_, init) =>
        new Promise<Response>((_resolve, reject) => {
          (init?.signal as AbortSignal).addEventListener('abort', () => {
            reject(init?.signal?.reason as Error);
          });
        }),
    });

    await expect(deliver(MESSAGE)).rejects.toMatchObject({ name: 'TimeoutError' });
  });
});

describe('createDiscordWebhook timeout', () => {
  const stalled = (): typeof fetch => () => Promise.resolve(new Response(null, { status: 204 }));

  it('gives Discord three seconds by default', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const deliver = createDiscordWebhook({
      url: 'https://discord.com/api/webhooks/1/token',
      fetch: stalled(),
    });

    await deliver(MESSAGE);

    expect(timeout).toHaveBeenCalledExactlyOnceWith(3000);
    timeout.mockRestore();
  });

  it('takes the timeout it is given', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const deliver = createDiscordWebhook({
      url: 'https://discord.com/api/webhooks/1/token',
      fetch: stalled(),
      timeoutMs: 1234,
    });

    await deliver(MESSAGE);

    expect(timeout).toHaveBeenCalledExactlyOnceWith(1234);
    timeout.mockRestore();
  });
});
