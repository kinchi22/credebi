import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type LogFields, type Logger } from '../../logging/ports/logger';
import { createResendMailer } from './resend-mailer';

type Received = {
  readonly headers: IncomingHttpHeaders;
  readonly method: string | undefined;
  readonly url: string | undefined;
  readonly body: string;
};

let server: Server;
let origin: string;
let received: Received[];
let status: number;
let logged: { readonly fields: LogFields; readonly message: string }[];

const logger: Logger = {
  error: (fields, message) => {
    logged.push({ fields, message });
  },
  warn: (fields, message) => {
    logged.push({ fields, message });
  },
  info: (fields, message) => {
    logged.push({ fields, message });
  },
};

const email = { replyTo: 'user@example.com', subject: 'Message from Ada', text: 'Hello\n' };

const mailer = (baseUrl = origin, timeoutMs?: number) =>
  createResendMailer({
    apiKey: 're_secret',
    from: 'contact@credebi.example',
    to: 'owner@example.com',
    logger,
    baseUrl,
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
  });

const listen = async (target: Server): Promise<string> => {
  await new Promise<void>((resolve) => target.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${String((target.address() as AddressInfo).port)}`;
};

beforeAll(async () => {
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      received.push({
        headers: request.headers,
        method: request.method,
        url: request.url,
        body: Buffer.concat(chunks).toString('utf8'),
      });
      response.writeHead(status, { 'content-type': 'application/json' }).end(
        JSON.stringify({
          name: 'validation_error',
          message: 'Invalid `to` field: owner@example.com, reply_to user@example.com',
        }),
      );
    });
  });
  origin = await listen(server);
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  received = [];
  logged = [];
  status = 200;
});

describe('createResendMailer', () => {
  it('posts one plain text message from the contact address to the owner, replying to the User', async () => {
    const result = await mailer().send(email);

    expect(result.ok).toBe(true);
    expect(received).toHaveLength(1);
    const [request] = received;
    expect(request?.method).toBe('POST');
    expect(request?.url).toBe('/emails');
    expect(request?.headers.authorization).toBe('Bearer re_secret');
    expect(request?.headers['content-type']).toBe('application/json');
    expect(JSON.parse(request?.body ?? '')).toEqual({
      from: 'contact@credebi.example',
      to: ['owner@example.com'],
      reply_to: 'user@example.com',
      subject: 'Message from Ada',
      text: 'Hello\n',
    });
  });

  it('answers a Domain error and logs it when Resend rejects the message', async () => {
    status = 422;

    const result = await mailer().send(email);

    expect(result).toEqual({
      ok: false,
      error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'The message could not be delivered.' },
    });
    expect(logged).toHaveLength(1);
    expect(JSON.stringify(logged[0]?.fields)).toContain('422');
    expect(JSON.stringify(logged)).not.toContain('re_secret');
    expect(logged[0]?.fields.event).toBe('message_to_the_owner.delivery_failed');
  });

  it('logs no address of the message, even when Resend echoes them back', async () => {
    status = 422;

    await mailer().send(email);

    const log = JSON.stringify(logged);
    expect(log).not.toContain('user@example.com');
    expect(log).not.toContain('owner@example.com');
    expect(log).not.toContain('contact@credebi.example');
  });

  it('answers a Domain error and logs it when Resend cannot be reached', async () => {
    const dead = createServer();
    const url = await listen(dead);
    await new Promise((resolve) => dead.close(resolve));

    const result = await mailer(url).send(email);

    expect(result).toEqual({
      ok: false,
      error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'The message could not be delivered.' },
    });
    expect(logged).toHaveLength(1);
    expect(logged[0]?.fields.event).toBe('message_to_the_owner.delivery_failed');
  });

  it('answers a Domain error when Resend does not answer in time', async () => {
    const silent = createServer(() => undefined);
    const url = await listen(silent);

    const result = await mailer(url, 50).send(email);
    silent.closeAllConnections();
    await new Promise((resolve) => silent.close(resolve));

    expect(result).toEqual({
      ok: false,
      error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'The message could not be delivered.' },
    });
    expect(logged).toHaveLength(1);
    expect(logged[0]?.fields.event).toBe('message_to_the_owner.delivery_failed');
  });
});
