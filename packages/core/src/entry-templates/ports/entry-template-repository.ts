import { type DomainError, type Result, type UserId } from '@repo/contracts';
import { type EntryTemplate } from '../domain/entry-template';

export type EntryTemplateRepository = {
  readonly list: (userId: UserId) => Promise<Result<readonly EntryTemplate[], DomainError>>;
  readonly add: (
    userId: UserId,
    template: EntryTemplate,
    limit: number,
  ) => Promise<Result<void, DomainError>>;
};
