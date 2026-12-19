export type Severity = 'alert';

export type EventDefinition = {
  readonly severity: Severity;
  readonly threshold: number;
  readonly windowMs: number;
  readonly summary: string;
};

export const MINUTE_MS = 60_000;

export const CATALOG = {
  'Database unreachable': {
    severity: 'alert',
    threshold: 3,
    windowMs: 5 * MINUTE_MS,
    summary: 'The app could not reach its database.',
  },
} as const satisfies Record<string, EventDefinition>;

export type OperationalEventName = keyof typeof CATALOG;

export const OPERATIONAL_EVENT_NAMES = Object.keys(CATALOG) as OperationalEventName[];

export const SUPPRESSION_MS = 60 * MINUTE_MS;
