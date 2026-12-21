import {
  domainError,
  err,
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
    const stored = await templates.list(userId.value);
    if (!stored.ok) {
      return stored;
    }
    const before = stored.value.find((other) => other.id === input.id);
    if (
      before !== undefined &&
      before.lines.some((line) => line.account === null) &&
      template.value.lines.length < before.lines.length
    ) {
      return err(domainError('INVALID_INPUT', 'Every line of the frequent entry needs an Account.'));
    }
    const replaced = await templates.replace(userId.value, template.value);
    return replaced.ok ? template : replaced;
  };
}
