import { type DomainError, type DomainErrorCode } from '@repo/contracts';
import { TRPCError } from '@trpc/server';

const STATUS_BY_CODE: Record<DomainErrorCode, TRPCError['code']> = {
  INVALID_INPUT: 'BAD_REQUEST',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  DEPENDENCY_UNAVAILABLE: 'INTERNAL_SERVER_ERROR',
  UNBALANCED: 'UNPROCESSABLE_CONTENT',
  UNAUTHENTICATED: 'UNAUTHORIZED',
  NAME_TAKEN: 'CONFLICT',
  IN_USE: 'CONFLICT',
  TITLE_TOO_LONG: 'BAD_REQUEST',
  MEMO_TOO_LONG: 'BAD_REQUEST',
  MESSAGE_TOO_LONG: 'BAD_REQUEST',
};

const DOMAIN_FAILURE = Symbol.for('credebi.domain-failure');

const MAX_CAUSE_DEPTH = 8;

class DomainFailure extends Error {
  readonly [DOMAIN_FAILURE] = true;
  readonly failure: DomainError;

  constructor(failure: DomainError) {
    super(failure.message);
    this.failure = failure;
  }
}

export function toTrpcError(error: DomainError): TRPCError {
  return new TRPCError({
    code: STATUS_BY_CODE[error.code],
    message: error.message,
    cause: new DomainFailure(error),
  });
}

export function fromTrpcError(thrown: unknown): DomainError {
  if (thrown instanceof TRPCError && thrown.cause instanceof DomainFailure) {
    return thrown.cause.failure;
  }
  throw thrown;
}

export function isDomainFailure(thrown: unknown): boolean {
  let current: unknown = thrown;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth += 1) {
    if (typeof current !== 'object' || current === null) return false;
    if (Reflect.get(current, DOMAIN_FAILURE) === true) return true;
    current = Reflect.get(current, 'cause');
  }
  return false;
}
