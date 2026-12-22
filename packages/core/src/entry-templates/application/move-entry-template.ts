import { type DomainError, type MoveEntryTemplateInput, type Result } from '@repo/contracts';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { type EntryTemplateRepository } from '../ports/entry-template-repository';

export type MoveEntryTemplateDependencies = {
  readonly templates: EntryTemplateRepository;
};

export type MoveEntryTemplate = (
  auth: AuthContext,
  input: MoveEntryTemplateInput,
) => Promise<Result<void, DomainError>>;

export function createMoveEntryTemplate({
  templates,
}: MoveEntryTemplateDependencies): MoveEntryTemplate {
  return (auth, input) => {
    const userId = requireUser(auth);
    return userId.ok ? templates.move(userId.value, input) : Promise.resolve(userId);
  };
}
