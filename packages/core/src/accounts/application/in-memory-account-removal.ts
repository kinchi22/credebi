import { type BudgetRepository } from '../../budget/ports/budget-repository';
import { type EntryTemplateRepository } from '../../entry-templates/ports/entry-template-repository';
import { type AccountRemovalUnitOfWork } from '../ports/account-removal-unit-of-work';
import { type AccountRepository } from '../ports/account-repository';

export const inMemoryAccountRemoval = (
  accounts: AccountRepository,
  templates: EntryTemplateRepository,
  budgets: BudgetRepository,
): AccountRemovalUnitOfWork => ({
  run: (work) => work(accounts, templates, budgets),
});
