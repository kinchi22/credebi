import { domainError, err, ok, placedInTemplates, type DomainError, type UserId } from '@repo/contracts';
import { titleKey } from '../../entries/domain/title-match';
import { type EntryTemplate } from '../domain/entry-template';
import { type EntryTemplateRepository } from '../ports/entry-template-repository';

export type InMemoryEntryTemplates = {
  readonly templates: EntryTemplateRepository;
  readonly held: (userId: UserId) => readonly EntryTemplate[];
};

const gone = (): DomainError => domainError('NOT_FOUND', 'The frequent entry is no longer here.');

export function inMemoryEntryTemplates(): InMemoryEntryTemplates {
  const lists = new Map<UserId, readonly EntryTemplate[]>();
  const held = (userId: UserId): readonly EntryTemplate[] => lists.get(userId) ?? [];

  return {
    templates: {
      list: (userId) =>
        Promise.resolve(ok(held(userId).map((template) => ({ ...template, latestEntryDay: null })))),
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
      replace: (userId, template) => {
        const current = held(userId);
        if (!current.some((other) => other.id === template.id)) {
          return Promise.resolve(err(gone()));
        }
        if (
          current.some(
            (other) => other.id !== template.id && titleKey(other.title) === titleKey(template.title),
          )
        ) {
          return Promise.resolve(
            err(domainError('NAME_TAKEN', `Another frequent entry is titled "${template.title}".`)),
          );
        }
        lists.set(
          userId,
          current.map((other) => (other.id === template.id ? template : other)),
        );
        return Promise.resolve(ok(undefined));
      },
      move: (userId, input) => {
        const placed = placedInTemplates(held(userId), input);
        if (placed === undefined) {
          return Promise.resolve(err(gone()));
        }
        lists.set(userId, placed);
        return Promise.resolve(ok(undefined));
      },
      clearAccount: (userId, account) => {
        lists.set(
          userId,
          held(userId).map((template) => ({
            ...template,
            lines: template.lines.map((line) => (line.account === account ? { ...line, account: null } : line)),
          })),
        );
        return Promise.resolve(ok(undefined));
      },
      remove: (userId, id) => {
        const current = held(userId);
        if (!current.some((other) => other.id === id)) {
          return Promise.resolve(err(gone()));
        }
        lists.set(
          userId,
          current.filter((other) => other.id !== id),
        );
        return Promise.resolve(ok(undefined));
      },
    },
    held,
  };
}
