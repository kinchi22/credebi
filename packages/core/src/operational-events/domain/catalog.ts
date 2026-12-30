export type Severity = 'alert' | 'warning' | 'info';

export type EventDefinition = {
  readonly severity: Severity;
  readonly threshold: number;
  readonly windowMs: number;
  readonly suppressionMs: number;
  readonly summary: string;
};

export const MINUTE_MS = 60_000;

export const HOUR_MS = 60 * MINUTE_MS;

export const CATALOG = {
  'Database unreachable': {
    severity: 'alert',
    threshold: 3,
    windowMs: 5 * MINUTE_MS,
    suppressionMs: HOUR_MS,
    summary: 'The app could not reach its database.',
  },
  'Stored data invalid': {
    severity: 'alert',
    threshold: 1,
    windowMs: 5 * MINUTE_MS,
    suppressionMs: HOUR_MS,
    summary: 'A stored record broke a rule the app keeps.',
  },
  'Server errors': {
    severity: 'alert',
    threshold: 3,
    windowMs: 5 * MINUTE_MS,
    suppressionMs: HOUR_MS,
    summary: 'Requests keep failing on the server.',
  },
  'Google sign-in unavailable': {
    severity: 'alert',
    threshold: 3,
    windowMs: 5 * MINUTE_MS,
    suppressionMs: HOUR_MS,
    summary: 'Users cannot sign in with Google: the app could not reach it, or it refused the credentials of the app.',
  },
  'Message delivery failed': {
    severity: 'alert',
    threshold: 1,
    windowMs: 5 * MINUTE_MS,
    suppressionMs: HOUR_MS,
    summary: 'A Message to the owner could not be delivered.',
  },
  'Assistant refused': {
    severity: 'alert',
    threshold: 1,
    windowMs: 5 * MINUTE_MS,
    suppressionMs: HOUR_MS,
    summary: 'Anthropic refused the Assistant: it did not accept the key, or the credit or spend limit is spent.',
  },
  'Authentication refusals': {
    severity: 'warning',
    threshold: 20,
    windowMs: 10 * MINUTE_MS,
    suppressionMs: HOUR_MS,
    summary: 'Authentication keeps being refused.',
  },
  'User registered': {
    severity: 'info',
    threshold: 1,
    windowMs: 0,
    suppressionMs: 0,
    summary: 'A new User registered.',
  },
} as const satisfies Record<string, EventDefinition>;

export type OperationalEventName = keyof typeof CATALOG;

export const OPERATIONAL_EVENT_NAMES = Object.keys(CATALOG) as OperationalEventName[];
