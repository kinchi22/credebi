import { type DomainError, type Result } from '@repo/contracts';
import { type ModelRequest, type RefusedAnswer } from '../domain/model-request';

export type AssistantModel = {
  readonly answer: (
    request: ModelRequest,
    refused: readonly RefusedAnswer[],
    signal: AbortSignal,
  ) => Promise<Result<unknown, DomainError>>;
};
