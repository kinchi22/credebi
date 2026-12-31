import { type AccountId, type PostedEntry } from '@repo/contracts';
import { checkedMemo, checkedTitle, type EntriesChange } from '@repo/core/entries';

export const PARTS = ['title', 'memo'] as const;

export type Part = (typeof PARTS)[number];

export type TextInput = { readonly clears: boolean; readonly text: string };

export type ReplacementInput = { readonly from?: AccountId | undefined; readonly to?: AccountId | undefined };

export type ChangeInput = Readonly<Partial<Record<Part, TextInput>>> & {
  readonly entryDate?: string | undefined;
  readonly accountReplacement?: ReplacementInput | undefined;
};

export type NamedAccount<Account> = { readonly account: Account; readonly entries: number };

export function namedAccounts<Account extends { readonly id: AccountId }>(
  entries: readonly PostedEntry[],
  accounts: readonly Account[],
): readonly NamedAccount<Account>[] {
  return accounts
    .map((account) => ({
      account,
      entries: entries.filter((entry) => entry.lines.some((line) => line.account === account.id)).length,
    }))
    .filter((named) => named.entries > 0);
}

const replacementOf = (input: ReplacementInput | undefined): EntriesChange['accountReplacement'] => {
  const { from, to } = input ?? {};
  return from === undefined || to === undefined || from === to ? undefined : { from, to };
};

const textOf = (input: TextInput | undefined): string | undefined => {
  if (input === undefined) return undefined;
  if (input.clears) return '';
  return input.text.trim() === '' ? undefined : input.text;
};

export const changeOf = (input: ChangeInput, partDay = false): EntriesChange => ({
  entryDate: partDay || input.entryDate === '' ? undefined : input.entryDate,
  title: textOf(input.title),
  memo: textOf(input.memo),
  accountReplacement: replacementOf(input.accountReplacement),
});

const CHECKS = { title: checkedTitle, memo: checkedMemo } as const;

export const tooLong = (part: Part, change: EntriesChange): boolean => {
  const text = change[part];
  return text !== undefined && !CHECKS[part](text).ok;
};
