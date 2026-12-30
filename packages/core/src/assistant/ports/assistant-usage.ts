import { type DomainError, type Result, type UserId } from '@repo/contracts';

export type MessageToCount = {
  readonly sentAt: Date;
  readonly since: Date;
  readonly limit: number;
};

export type Counted =
  | { readonly kind: 'counted' }
  | { readonly kind: 'full'; readonly blockingSentAt: Date }
  | { readonly kind: 'no_access' };

export type AssistantUsage = {
  readonly countMessage: (userId: UserId, message: MessageToCount) => Promise<Result<Counted, DomainError>>;
};
