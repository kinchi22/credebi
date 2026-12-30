import { type ErrorDescription } from '../../logging/domain/describe-error';
import { type OperationalEventName } from './catalog';

export type LogLine = {
  readonly event: string;
  readonly error?: ErrorDescription | undefined;
  readonly routePath?: string | undefined;
  readonly alreadyLogged?: boolean | undefined;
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

const GOOGLE_UNAVAILABLE: ReadonlySet<string> = new Set([
  'auth.google_discovery_failed',
  'auth.google_exchange_failed',
]);
const MESSAGE_DELIVERY_FAILED = 'message_to_the_owner.delivery_failed';
const ASSISTANT_REFUSED: ReadonlySet<string> = new Set(['assistant.key_refused', 'assistant.credit_spent']);
const FAILED_HEALTH_PROBE = 'health.probe_unreachable';
const STORED_DATA_INVALID = /^[a-z]+\.stored_[a-z_]+$/;

export const DELIVERY_FAILED = 'operational_events.delivery_failed';

const REQUEST_LEVEL: ReadonlySet<string> = new Set([
  'request.failed',
  'trpc.procedure_failed',
  'context.failed',
  'mcp.request_failed',
  'mcp.tool_failed',
  'mcp.access_token_failed',
  'oauth.token_failed',
]);

const USER_REGISTERED = 'auth.user_registered';

export const GOOGLE_CLIENT_REJECTED = 'auth.google_client_rejected';

const REFUSALS: ReadonlySet<string> = new Set([
  'auth.google_sign_in_refused',
  'mcp.access_token_not_live',
  'oauth.token_invalid_grant',
]);

const NOT_COUNTED: ReadonlySet<string> = new Set([
  DELIVERY_FAILED,
  'accounts.collapse_refused',
  'charts.change_refused',
]);

function isConnectionCode(code: string): boolean {
  return CONNECTION_CODES.has(code) || CONNECTION_EXCEPTION_CLASS.test(code);
}

function ownEvent(event: string): OperationalEventName | undefined {
  if (GOOGLE_UNAVAILABLE.has(event)) return 'Google sign-in unavailable';
  if (event === GOOGLE_CLIENT_REJECTED) return 'Google sign-in unavailable';
  if (event === MESSAGE_DELIVERY_FAILED) return 'Message delivery failed';
  if (ASSISTANT_REFUSED.has(event)) return 'Assistant refused';
  return undefined;
}

export function classify(line: LogLine): OperationalEventName | undefined {
  if (NOT_COUNTED.has(line.event) || line.alreadyLogged === true) return undefined;
  if (line.event === FAILED_HEALTH_PROBE) return 'Database unreachable';
  const own = ownEvent(line.event);
  if (own !== undefined) return own;
  if (isConnectionCode(line.error?.code ?? '')) {
    return REQUEST_LEVEL.has(line.event) ? undefined : 'Database unreachable';
  }
  if (STORED_DATA_INVALID.test(line.event)) return 'Stored data invalid';
  return 'Server errors';
}

export function thresholdOf(line: LogLine): number | undefined {
  return line.event === GOOGLE_CLIENT_REJECTED ? 1 : undefined;
}

export function classifyRefusal(line: LogLine): OperationalEventName | undefined {
  return REFUSALS.has(line.event) ? 'Authentication refusals' : undefined;
}

export function classifyInformation(line: LogLine): OperationalEventName | undefined {
  return line.event === USER_REGISTERED ? 'User registered' : undefined;
}
