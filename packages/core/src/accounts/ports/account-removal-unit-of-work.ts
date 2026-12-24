import { type DomainError, type Result } from '@repo/contracts';
import { type BudgetRepository } from '../../budget/ports/budget-repository';
import { type EntryTemplateRepository } from '../../entry-templates/ports/entry-template-repository';
import { type AccountRepository } from './account-repository';

export type AccountRemovalWork<T> = (
  accounts: AccountRepository,
  templates: EntryTemplateRepository,
  budgets: BudgetRepository,
) => Promise<Result<T, DomainError>>;

export type AccountRemovalUnitOfWork = {
  readonly run: <T>(work: AccountRemovalWork<T>) => Promise<Result<T, DomainError>>;
};
