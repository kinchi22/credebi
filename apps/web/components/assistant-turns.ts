import { ASSISTANT_LIMITS, type AssistantConversationInput, type ConversationTurn, type ProposedEntry } from '@repo/contracts';

type Keyed = { readonly key: number };

export type Item = Keyed &
  (
    | { readonly kind: 'said'; readonly text: string }
    | { readonly kind: 'answered'; readonly text: string }
    | { readonly kind: 'proposed'; readonly entry: ProposedEntry }
  );

export type Answer = { readonly text: string; readonly proposals: readonly ProposedEntry[] };

const nextKey = (items: readonly Item[]): number => (items.at(-1)?.key ?? -1) + 1;

const unanswered = (items: readonly Item[], index: number): boolean => {
  const next = items[index + 1];
  return next === undefined || next.kind === 'said';
};

export function saidItem(items: readonly Item[], text: string): readonly Item[] {
  const kept = items.filter(
    (item, index) => item.kind !== 'said' || item.text.trim() !== text.trim() || !unanswered(items, index),
  );
  return [...kept, { key: nextKey(items), kind: 'said', text }];
}

export type Refusal = 'message_too_long' | 'conversation_full';

export function refusalOf(items: readonly Item[], text: string): Refusal | undefined {
  if (text.length > ASSISTANT_LIMITS.message) return 'message_too_long';
  const said = saidItem(items, text).filter((item) => item.kind === 'said');
  return said.length > ASSISTANT_LIMITS.messages ? 'conversation_full' : undefined;
}

export const lastSaid = (items: readonly Item[]): string | undefined =>
  items.flatMap((item) => (item.kind === 'said' ? [item.text] : [])).at(-1);

export const holdsUnposted = (items: readonly Item[]): boolean => items.some((item) => item.kind === 'proposed');

export function withAnswer(items: readonly Item[], { text, proposals }: Answer): readonly Item[] {
  const words = text === '' ? items : [...items, { key: nextKey(items), kind: 'answered' as const, text }];
  const first = nextKey(words);
  return [
    ...words,
    ...proposals.map((entry, index): Item => ({ key: first + index, kind: 'proposed', entry })),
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

export const conversationOf = (items: readonly Item[], today: string): AssistantConversationInput => ({
  today,
  turns: items.map(turnOf),
});

export const fitsTheAction = (conversation: AssistantConversationInput): boolean =>
  new TextEncoder().encode(JSON.stringify([conversation])).length <= ASSISTANT_LIMITS.body;
