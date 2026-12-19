import { afterEach, describe, expect, it, vi } from 'vitest';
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
  const unanswered: typeof fetch = (_, init) =>
    new Promise<Response>((_resolve, reject) => {
      (init?.signal as AbortSignal).addEventListener('abort', () => {
        reject(init?.signal?.reason as Error);
      });
    });

  afterEach(() => {
    vi.useRealTimers();
  });

  function watch(promise: Promise<void>): { outcome: () => 'pending' | 'resolved' | Error } {
    let state: 'pending' | 'resolved' | Error = 'pending';
    promise.then(
      () => {
        state = 'resolved';
      },
      (error: unknown) => {
        state = error as Error;
      },
    );
    return { outcome: () => state };
  }

  it('is still waiting just before three seconds and gives up at three seconds', async () => {
    vi.useFakeTimers();
    const deliver = createDiscordWebhook({
      url: 'https://discord.com/api/webhooks/1/token',
      fetch: unanswered,
    });
    const result = watch(deliver(MESSAGE));

    await vi.advanceTimersByTimeAsync(2999);
    expect(result.outcome()).toBe('pending');

    await vi.advanceTimersByTimeAsync(1);
    expect(result.outcome()).toMatchObject({ name: 'TimeoutError' });
  });

  it('takes the timeout it is given', async () => {
    vi.useFakeTimers();
    const deliver = createDiscordWebhook({
      url: 'https://discord.com/api/webhooks/1/token',
      fetch: unanswered,
      timeoutMs: 1234,
    });
    const result = watch(deliver(MESSAGE));

    await vi.advanceTimersByTimeAsync(1233);
    expect(result.outcome()).toBe('pending');

    await vi.advanceTimersByTimeAsync(1);
    expect(result.outcome()).toMatchObject({ name: 'TimeoutError' });
  });

  it('does not abort a delivery that was answered in time', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const deliver = createDiscordWebhook({
      url: 'https://discord.com/api/webhooks/1/token',
      fetch: (_, init) => {
        signal = init?.signal as AbortSignal;
        return Promise.resolve(new Response(null, { status: 204 }));
      },
    });

    await deliver(MESSAGE);
    await vi.advanceTimersByTimeAsync(10_000);

    expect(signal?.aborted).toBe(false);
  });
});
