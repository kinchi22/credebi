import { ok, type DomainError, type Money, type RepeatRule, type Result, type Side, type Weekend } from '@repo/contracts';
import { accountNames, type Account } from '@repo/core/accounts';
import { makeEntryTemplate, type EntryTemplate } from '@repo/core/entry-templates';
import { type LogicalIds } from './logical-ids';
import { type Phrases } from './vocabulary-types';

export type TemplateSketch = {
  readonly title: string;
  readonly memo: string;
  readonly repeat?: RepeatRule;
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

export const monthly = (
  firstDay: string,
  { monthEnd = false, weekend = 'stay' }: { readonly monthEnd?: boolean; readonly weekend?: Weekend } = {},
): RepeatRule => ({ every: 'month', firstDay, monthEnd, weekend });

export function templatesOf(
  sketches: readonly TemplateSketch[],
  accounts: readonly Account[],
  ids: Pick<LogicalIds, 'newEntryTemplateId'>,
): Result<readonly EntryTemplate[], DomainError> {
  const names = accountNames(accounts);
  const made: EntryTemplate[] = [];
  for (const { title, memo, lines, repeat = null } of sketches) {
    const template = makeEntryTemplate(
      { title, memo, lines: lines.map(({ account, side, amount }) => ({ account: account.id, side, amount })), repeat },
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
