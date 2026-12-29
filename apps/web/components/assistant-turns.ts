import { ASSISTANT_LIMITS, type AssistantConversationInput, type ConversationTurn, type ProposedEntry } from '@repo/contracts';

type Keyed = { readonly key: number };

export type Item = Keyed &
  (
    | { readonly kind: 'said'; readonly text: string }
    | { readonly kind: 'answered'; readonly text: string }
    | { readonly kind: 'proposed'; readonly entry: ProposedEntry }
  );

export type Answer = { readonly text: string; readonly proposals: readonly ProposedEntry[] };

export const saidItem = (items: readonly Item[], text: string): readonly Item[] => [
  ...items,
  { key: items.length, kind: 'said', text },
];

export function withAnswer(items: readonly Item[], { text, proposals }: Answer): readonly Item[] {
  const words = text === '' ? items : [...items, { key: items.length, kind: 'answered' as const, text }];
  return [
    ...words,
    ...proposals.map((entry, index): Item => ({ key: words.length + index, kind: 'proposed', entry })),
  ];
}

function turnOf(item: Item): ConversationTurn {
  if (item.kind !== 'proposed') {
    return { kind: item.kind, text: item.text };
  }
  const { day, title, memo, lines } = item.entry;
  return {
    kind: 'proposed',
    day,
    title,
    memo,
    lines: lines.map(({ account, side, amount }) => ({ account, side, amount })),
  };
}

const fits = (item: Item): boolean => item.kind !== 'said' || item.text.length <= ASSISTANT_LIMITS.text;

export const conversationOf = (items: readonly Item[], today: string): AssistantConversationInput => ({
  today,
  turns: items.filter((item, index) => index === items.length - 1 || fits(item)).map(turnOf),
});
