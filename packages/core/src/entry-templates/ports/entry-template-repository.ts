import {
  type AccountId,
  type DomainError,
  type EntryTemplateId,
  type MoveEntryTemplateInput,
  type Result,
  type UserId,
} from '@repo/contracts';
import { type EntryTemplate, type ListedEntryTemplate } from '../domain/entry-template';

export type EntryTemplateRepository = {
  readonly list: (userId: UserId) => Promise<Result<readonly ListedEntryTemplate[], DomainError>>;
  readonly add: (
    userId: UserId,
    template: EntryTemplate,
    limit: number,
  ) => Promise<Result<void, DomainError>>;
  readonly replace: (userId: UserId, template: EntryTemplate) => Promise<Result<void, DomainError>>;
  readonly move: (userId: UserId, input: MoveEntryTemplateInput) => Promise<Result<void, DomainError>>;
  readonly clearAccount: (userId: UserId, account: AccountId) => Promise<Result<void, DomainError>>;
  readonly remove: (userId: UserId, id: EntryTemplateId) => Promise<Result<void, DomainError>>;
};
