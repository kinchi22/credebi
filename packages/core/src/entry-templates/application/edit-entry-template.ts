import {
  type DomainError,
  type EditEntryTemplateInput,
  type Result,
} from '@repo/contracts';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { accountNames } from '../../accounts/domain/account';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { makeEntryTemplate, type EntryTemplate } from '../domain/entry-template';
import { type EntryTemplateRepository } from '../ports/entry-template-repository';

export type EditEntryTemplateDependencies = {
  readonly templates: EntryTemplateRepository;
  readonly accounts: AccountRepository;
};

export type EditEntryTemplate = (
  auth: AuthContext,
  input: EditEntryTemplateInput,
) => Promise<Result<EntryTemplate, DomainError>>;

export function createEditEntryTemplate({
  templates,
  accounts,
}: EditEntryTemplateDependencies): EditEntryTemplate {
  return async (auth, input) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    const chart = await accounts.readChart(userId.value);
    if (!chart.ok) {
      return chart;
    }
    const template = makeEntryTemplate(input, input.id, accountNames(chart.value.accounts));
    if (!template.ok) {
      return template;
    }
    const replaced = await templates.replace(userId.value, template.value);
    return replaced.ok ? template : replaced;
  };
}
