import { type DomainErrorCode, type Result } from '@repo/contracts';
import { fromTrpcError } from './domain-error';
import { markReported } from './reported-failures';

export type Unanswered = 'refused' | 'tooLarge' | 'unavailable';

const UNANSWERED: Partial<Record<DomainErrorCode, Unanswered>> = {
  INVALID_INPUT: 'refused',
  INVALID_AMOUNT: 'tooLarge',
  DEPENDENCY_UNAVAILABLE: 'unavailable',
};

export function unanswered(thrown: unknown): Unanswered {
  const outcome = UNANSWERED[fromTrpcError(thrown).code];
  if (outcome === undefined) {
    throw thrown;
  }
  return outcome;
}

export type Shown<Answer extends { readonly outcome: string }> = Exclude<
  Answer,
  { readonly outcome: 'unavailable' }
>;

function isShown<Answer extends { readonly outcome: string }>(answer: Answer): answer is Shown<Answer> {
  return answer.outcome !== 'unavailable';
}

export function shownOrThrow<Answer extends { readonly outcome: string }>(
  answer: Answer,
  failure: string,
): Shown<Answer> {
  if (!isShown(answer)) {
    const thrown = new Error(failure);
    markReported(thrown);
    throw thrown;
  }
  return answer;
}

export function parsedOrEmpty<Value>(parsed: Result<Value, unknown>): Partial<Value> {
  return parsed.ok ? parsed.value : {};
}
