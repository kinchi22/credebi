import { type DomainError, type Result, type UserId } from '@repo/contracts';

export type AssistantAccess = {
  readonly isGranted: (userId: UserId) => Promise<Result<boolean, DomainError>>;
};
