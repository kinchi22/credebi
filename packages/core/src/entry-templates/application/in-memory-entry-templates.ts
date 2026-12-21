import { domainError, err, ok, type UserId } from '@repo/contracts';
import { titleKey } from '../../entries/domain/title-match';
import { type EntryTemplate } from '../domain/entry-template';
import { type EntryTemplateRepository } from '../ports/entry-template-repository';

export type InMemoryEntryTemplates = {
  readonly templates: EntryTemplateRepository;
  readonly held: (userId: UserId) => readonly EntryTemplate[];
};

export function inMemoryEntryTemplates(): InMemoryEntryTemplates {
  const lists = new Map<UserId, readonly EntryTemplate[]>();
  const held = (userId: UserId): readonly EntryTemplate[] => lists.get(userId) ?? [];

  return {
    templates: {
      list: (userId) => Promise.resolve(ok(held(userId))),
      add: (userId, template, limit) => {
        const current = held(userId);
        if (current.length >= limit) {
          return Promise.resolve(
            err(domainError('LIMIT_REACHED', `At most ${String(limit)} frequent entries can be kept.`)),
          );
        }
        if (current.some((other) => titleKey(other.title) === titleKey(template.title))) {
          return Promise.resolve(
            err(domainError('NAME_TAKEN', `Another frequent entry is titled "${template.title}".`)),
          );
        }
        lists.set(userId, [...current, template]);
        return Promise.resolve(ok(undefined));
      },
    },
    held,
  };
}
