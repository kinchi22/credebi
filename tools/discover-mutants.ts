import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isRecord } from './read-json-records.ts';

export const DISCOVER_TIMEOUT_MS = 120_000;

export type Discovery =
  | { readonly ok: true; readonly report: string }
  | { readonly ok: false; readonly reason: string };

export type DiscoverRun = {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly config: string;
  readonly log: string;
  readonly timeoutMs: number;
};

const DRY_RUN_EVENT = '-onDryRunCompleted.json';
const DISCOVER_ID = 2;
const HEADER = /Content-Length: (\d+)\r\n\r\n/;

const frame = (id: number, method: string, params: unknown): string => {
  const body = JSON.stringify({ jsonrpc: '2.0', id, method, params });
  return `Content-Length: ${String(Buffer.byteLength(body))}\r\n\r\n${body}`;
};

const readMessages = (buffer: Buffer): { readonly messages: readonly unknown[]; readonly rest: Buffer } => {
  const messages: unknown[] = [];
  let rest = buffer;
  for (;;) {
    const header = HEADER.exec(rest.toString('latin1'));
    if (header === null) return { messages, rest };
    const start = header.index + header[0].length;
    const end = start + Number(header[1]);
    if (rest.length < end) return { messages, rest };
    messages.push(JSON.parse(rest.subarray(start, end).toString('utf8')));
    rest = rest.subarray(end);
  }
};

export function recordedNoTest(events: string): boolean {
  if (!existsSync(events)) return false;
  const name = readdirSync(events).find((file) => file.endsWith(DRY_RUN_EVENT));
  if (name === undefined) return false;
  try {
    const event: unknown = JSON.parse(readFileSync(path.join(events, name), 'utf8'));
    if (!isRecord(event) || !isRecord(event['result'])) return false;
    const { tests } = event['result'];
    return Array.isArray(tests) && tests.length === 0;
  } catch {
    return false;
  }
}

const uncoveredReport = (result: unknown, cwd: string): Discovery => {
  if (!isRecord(result) || !isRecord(result['files'])) return { ok: false, reason: 'the answer holds no files' };
  const files: Record<string, unknown> = {};
  for (const [name, file] of Object.entries(result['files'])) {
    if (!isRecord(file) || !Array.isArray(file['mutants'])) {
      return { ok: false, reason: `the answer holds no mutants for ${name}` };
    }
    files[name] = {
      source: readFileSync(path.join(cwd, name), 'utf8'),
      mutants: (file['mutants'] as readonly unknown[]).map((mutant) =>
        isRecord(mutant) ? { ...mutant, status: mutant['status'] ?? 'NoCoverage' } : mutant,
      ),
    };
  }
  return { ok: true, report: JSON.stringify({ files }) };
};

export function discoverUncovered({ command, args, cwd, config, log, timeoutMs }: DiscoverRun): Promise<Discovery> {
  return new Promise((resolve) => {
    const server = spawn(command, [...args], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let buffer: Buffer = Buffer.alloc(0);
    let outcome: Discovery | undefined;

    const finish = (found: Discovery): void => {
      if (outcome !== undefined) return;
      outcome = found;
      server.kill('SIGKILL');
    };
    const fail = (reason: string): void => {
      finish({ ok: false, reason });
    };

    const timer = setTimeout(() => {
      fail(`no answer within ${String(timeoutMs / 1000)}s`);
    }, timeoutMs);

    server.stderr.on('data', (data: Buffer) => {
      appendFileSync(log, data);
    });
    server.stdout.on('data', (data: Buffer) => {
      try {
        const read = readMessages(Buffer.concat([buffer, data]));
        buffer = read.rest;
        for (const message of read.messages) {
          if (!isRecord(message)) continue;
          const { error, result, id } = message;
          if (isRecord(error)) fail(String(error['message']));
          else if (id === DISCOVER_ID) finish(uncoveredReport(result, cwd));
        }
      } catch (error) {
        fail(error instanceof Error ? error.message : String(error));
      }
    });
    server.stdin.on('error', () => undefined);
    server.on('error', (error) => {
      fail(`the server could not start: ${error.message}`);
    });
    server.on('close', () => {
      clearTimeout(timer);
      resolve(outcome ?? { ok: false, reason: 'the server exited without answering' });
    });

    server.stdin.write(frame(1, 'configure', { configFilePath: path.resolve(cwd, config) }));
    server.stdin.write(frame(DISCOVER_ID, 'discover', {}));
  });
}
