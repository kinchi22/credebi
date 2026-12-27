import { ok, type DomainError, type Money, type Result, type Side } from '@repo/contracts';
import { accountNames, type Account } from '@repo/core/accounts';
import { makeEntryTemplate, type EntryTemplate } from '@repo/core/entry-templates';
import { type LogicalIds } from './logical-ids';
import { type Phrases } from './vocabulary-types';

export type TemplateSketch = {
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly {
    readonly account: Account;
    readonly side: Side;
    readonly amount: Money | null;
  }[];
};

export const firstWording = ({ titles, memos }: Phrases): { readonly title: string; readonly memo: string } => ({
  title: titles[0],
  memo: memos[0],
});

export function templatesOf(
  sketches: readonly TemplateSketch[],
  accounts: readonly Account[],
  ids: Pick<LogicalIds, 'newEntryTemplateId'>,
): Result<readonly EntryTemplate[], DomainError> {
  const names = accountNames(accounts);
  const made: EntryTemplate[] = [];
  for (const { title, memo, lines } of sketches) {
    const template = makeEntryTemplate(
      { title, memo, lines: lines.map(({ account, side, amount }) => ({ account: account.id, side, amount })), repeat: null },
      ids.newEntryTemplateId(),
      names,
    );
    if (!template.ok) {
      return template;
    }
    made.push(template.value);
  }
  return ok(made);
}
