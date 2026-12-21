import { type DomainError, type DomainErrorCode } from '@repo/contracts';
import { TRPCError } from '@trpc/server';
import { markReported } from './reported-failures';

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
  LIMIT_REACHED: 'CONFLICT',
  INVALID_AMOUNT: 'BAD_REQUEST',
};

class DomainFailure extends Error {
  readonly failure: DomainError;

  constructor(failure: DomainError) {
    super(failure.message);
    this.failure = failure;
  }
}

export function toTrpcError(error: DomainError): TRPCError {
  const failure = new DomainFailure(error);
  if (error.code === 'DEPENDENCY_UNAVAILABLE') markReported(failure);
  return new TRPCError({
    code: STATUS_BY_CODE[error.code],
    message: error.message,
    cause: failure,
  });
}

export function fromTrpcError(thrown: unknown): DomainError {
  if (thrown instanceof TRPCError && thrown.cause instanceof DomainFailure) {
    return thrown.cause.failure;
  }
  throw thrown;
}
