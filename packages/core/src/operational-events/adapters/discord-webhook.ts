import { type Delivery } from '../ports/delivery';

export type DiscordWebhookOptions = {
  readonly url: string;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
};

const TIMEOUT_MS = 3_000;

export function createDiscordWebhook({
  url,
  fetch: send = fetch,
  timeoutMs = TIMEOUT_MS,
}: DiscordWebhookOptions): Delivery {
  return async (message) => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort(new DOMException('Discord did not answer in time.', 'TimeoutError'));
    }, timeoutMs);
    try {
      const response = await send(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(message),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Discord answered ${String(response.status)}.`);
      }
    } finally {
      clearTimeout(timer);
    }
  };
}
