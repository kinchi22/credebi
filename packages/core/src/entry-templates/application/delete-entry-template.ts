import { type DeleteEntryTemplateInput, type DomainError, type Result } from '@repo/contracts';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { type EntryTemplateRepository } from '../ports/entry-template-repository';

export type DeleteEntryTemplateDependencies = {
  readonly templates: EntryTemplateRepository;
};

export type DeleteEntryTemplate = (
  auth: AuthContext,
  input: DeleteEntryTemplateInput,
) => Promise<Result<void, DomainError>>;

export function createDeleteEntryTemplate({
  templates,
}: DeleteEntryTemplateDependencies): DeleteEntryTemplate {
  return (auth, input) => {
    const userId = requireUser(auth);
    return userId.ok ? templates.remove(userId.value, input.id) : Promise.resolve(userId);
  };
}
