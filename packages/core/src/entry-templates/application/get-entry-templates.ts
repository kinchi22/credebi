import { type DomainError, type Result } from '@repo/contracts';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { type ListedEntryTemplate } from '../domain/entry-template';
import { type EntryTemplateRepository } from '../ports/entry-template-repository';

export type GetEntryTemplatesDependencies = {
  readonly templates: EntryTemplateRepository;
};

export type GetEntryTemplates = (
  auth: AuthContext,
) => Promise<Result<readonly ListedEntryTemplate[], DomainError>>;

export function createGetEntryTemplates({ templates }: GetEntryTemplatesDependencies): GetEntryTemplates {
  return (auth) => {
    const userId = requireUser(auth);
    return userId.ok ? templates.list(userId.value) : Promise.resolve(userId);
  };
}
