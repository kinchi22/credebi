import { type ErrorDescription } from '../../logging/domain/describe-error';
import { type OperationalEventName } from './catalog';

export type LogLine = {
  readonly event: string;
  readonly error?: ErrorDescription | undefined;
};

const CONNECTION_CODES: ReadonlySet<string> = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EPIPE',
  '57P01',
  '57P02',
  '57P03',
  '53300',
]);

const CONNECTION_EXCEPTION_CLASS = /^08[0-9A-Z]{3}$/;

const GOOGLE_EVENT_PREFIX = 'auth.google_';
const MESSAGE_DELIVERY_FAILED = 'message_to_the_owner.delivery_failed';

const FAILED_HEALTH_PROBE = 'health.probe_unreachable';

function isConnectionCode(code: string): boolean {
  return CONNECTION_CODES.has(code) || CONNECTION_EXCEPTION_CLASS.test(code);
}

export function classify(line: LogLine): OperationalEventName | undefined {
  if (line.event === FAILED_HEALTH_PROBE) return 'Database unreachable';
  if (line.event.startsWith(GOOGLE_EVENT_PREFIX) || line.event === MESSAGE_DELIVERY_FAILED) {
    return undefined;
  }
  if (isConnectionCode(line.error?.code ?? '')) return 'Database unreachable';
  return undefined;
}
