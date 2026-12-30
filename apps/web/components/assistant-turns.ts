import {
  ASSISTANT_LIMITS,
  screenWords,
  type AssistantConversationInput,
  type CardState,
  type ConversationTurn,
  type ProposedEntry,
  type ScreenComponent,
  type Surface,
} from '@repo/contracts';

type Keyed = { readonly key: number };

export type Item = Keyed &
  (
    | { readonly kind: 'said'; readonly text: string }
    | { readonly kind: 'answered'; readonly text: string }
    | { readonly kind: 'proposed'; readonly entry: ProposedEntry; readonly posting: Posting }
    | { readonly kind: 'shown'; readonly components: readonly ScreenComponent[] }
  );

export type Posting = CardState | 'already_posted';

export type Answer = {
  readonly text: string;
  readonly proposals: readonly ProposedEntry[];
  readonly screen: Surface | null;
};

const nextKey = (items: readonly Item[]): number => (items.at(-1)?.key ?? -1) + 1;

export const saidItem = (items: readonly Item[], text: string): readonly Item[] => [
  ...items,
  { key: nextKey(items), kind: 'said', text },
];

const isBooked = (posting: Posting): boolean => posting === 'posted' || posting === 'already_posted';

const keysOf = (items: readonly Item[], holds: (posting: Posting) => boolean): ReadonlySet<string> =>
  new Set(items.flatMap((item) => (item.kind === 'proposed' && holds(item.posting) ? [item.entry.requestKey] : [])));

export function withAnswer(items: readonly Item[], { text, proposals, screen }: Answer): readonly Item[] {
  const booked = keysOf(items, isBooked);
  const corrected = new Set(proposals.map((entry) => entry.requestKey));
  const current = items.map(
    (item): Item =>
      item.kind === 'proposed' && item.posting === 'open' && corrected.has(item.entry.requestKey)
        ? { ...item, posting: 'replaced' }
        : item,
  );
  const words = text === '' ? current : [...current, { key: nextKey(current), kind: 'answered' as const, text }];
  const first = nextKey(words);
  const proposed: readonly Item[] = [
    ...words,
    ...proposals.map((entry, index): Item => {
      const posting: Posting = booked.has(entry.requestKey) ? 'already_posted' : 'open';
      return { key: first + index, kind: 'proposed', entry, posting };
    }),
  ];
  return screen === null
    ? proposed
    : [...proposed, { key: nextKey(proposed), kind: 'shown', components: screen.createSurface.components }];
}

export const isAnswered = (items: readonly Item[], key: number): boolean => items.at(-1)?.key !== key;

function shownTurnOf(components: readonly ScreenComponent[]): ConversationTurn {
  return {
    kind: 'shown',
    text: screenWords(components),
    accounts: components.flatMap((component) =>
      component.component === 'AccountChoice' ? component.options.map((option) => option.account) : [],
    ),
    pages: components.flatMap((component) => (component.component === 'PageLink' ? [component.page] : [])),
  };
}

export function settled(items: readonly Item[], key: number, posting: Posting): readonly Item[] {
  const marked = items.map((item) => (item.key === key && item.kind === 'proposed' ? { ...item, posting } : item));
  const booked = isBooked(posting) ? keysOf(marked, isBooked) : new Set<string>();
  return marked.map(
    (item): Item =>
      item.kind === 'proposed' && item.posting === 'open' && booked.has(item.entry.requestKey)
        ? { ...item, posting: 'already_posted' }
        : item,
  );
}

export const edited = (items: readonly Item[], key: number, entry: ProposedEntry): readonly Item[] =>
  items.map((item) => (item.key === key && item.kind === 'proposed' && item.posting === 'open' ? { ...item, entry } : item));

export const openProposals = (items: readonly Item[]): readonly number[] =>
  items.flatMap((item) => (item.kind === 'proposed' && item.posting === 'open' ? [item.key] : []));

const stateOf = (posting: Posting): CardState => (posting === 'already_posted' ? 'posted' : posting);

function turnOf(item: Item): ConversationTurn {
  if (item.kind === 'shown') {
    return shownTurnOf(item.components);
  }
  if (item.kind !== 'proposed') {
    return { kind: item.kind, text: item.text };
  }
  const { requestKey, day, title, memo, lines } = item.entry;
  return {
    kind: 'proposed',
    requestKey,
    state: stateOf(item.posting),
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
