import {
  type AddEntryTemplateInput,
  type DomainError,
  type EntryTemplateId,
  type Result,
} from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { accountNames } from '../../accounts/domain/account';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { ENTRY_TEMPLATE_LIMIT, makeEntryTemplate, type EntryTemplate } from '../domain/entry-template';
import { type EntryTemplateRepository } from '../ports/entry-template-repository';

export type AddEntryTemplateDependencies = {
  readonly templates: EntryTemplateRepository;
  readonly accounts: AccountRepository;
  readonly newEntryTemplateId: () => EntryTemplateId;
};

export type AddEntryTemplate = (
  auth: AuthContext,
  input: AddEntryTemplateInput,
) => Promise<Result<EntryTemplate, DomainError>>;

export function createAddEntryTemplate({
  templates,
  accounts,
  newEntryTemplateId,
}: AddEntryTemplateDependencies): AddEntryTemplate {
  return async (auth, input) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    const chart = await accounts.readChart(userId.value);
    if (!chart.ok) {
      return chart;
    }
    const template = makeEntryTemplate(input, newEntryTemplateId(), accountNames(chart.value.accounts));
    if (!template.ok) {
      return template;
    }
    const added = await templates.add(userId.value, template.value, ENTRY_TEMPLATE_LIMIT);
    return added.ok ? template : added;
  };
}
