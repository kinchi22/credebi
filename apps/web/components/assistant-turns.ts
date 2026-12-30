import {
  ASSISTANT_LIMITS,
  screenWords,
  type AssistantConversationInput,
  type CardState,
  type AssistantReply,
  type ConversationTurn,
  type ProposedEntry,
  type ScreenComponent,
  type Surface,
} from '@repo/contracts';
import { localDayOf } from './local-day';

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

type CardIdentity = { readonly key: number; readonly requestKey: string };

const isCard = (item: Item, { key, requestKey }: CardIdentity): boolean =>
  item.key === key && item.kind === 'proposed' && item.entry.requestKey === requestKey;

function showingWhatIsBooked(items: readonly Item[]): readonly Item[] {
  const booked = keysOf(items, isBooked);
  return items.map(
    (item): Item =>
      item.kind === 'proposed' && item.posting === 'open' && booked.has(item.entry.requestKey)
        ? { ...item, posting: 'already_posted' }
        : item,
  );
}

export const settled = (items: readonly Item[], card: CardIdentity, posting: Posting): readonly Item[] =>
  showingWhatIsBooked(items.map((item) => (isCard(item, card) ? { ...item, posting } : item)));

export const edited = (items: readonly Item[], key: number, entry: ProposedEntry): readonly Item[] =>
  items.map((item) => (item.key === key && item.kind === 'proposed' && item.posting === 'open' ? { ...item, entry } : item));

export type CardEditing = {
  readonly waits: boolean;
  readonly opening: boolean;
  readonly problem: 'failed' | 'signed_out' | null;
};

export type EditProblem = CardIdentity & { readonly outcome: NonNullable<CardEditing['problem']> };

type Editor = {
  readonly answering: boolean;
  readonly opening: boolean;
  readonly problem: EditProblem | undefined;
  readonly posting: readonly string[];
};

export const withoutOne = (keys: readonly string[], key: string): readonly string[] => {
  const at = keys.indexOf(key);
  return keys.filter((_, index) => index !== at);
};

export function cardEditingOf(card: Item, editor: Editor): CardEditing {
  const { answering, opening, problem, posting } = editor;
  if (card.kind !== 'proposed') return { waits: answering, opening, problem: null };
  const unopened = problem !== undefined && card.posting === 'open' && isCard(card, problem);
  return {
    waits: answering || posting.includes(card.entry.requestKey),
    opening,
    problem: unopened ? problem.outcome : null,
  };
}

export const openProposals = (items: readonly Item[]): readonly number[] =>
  items.flatMap((item) => (item.kind === 'proposed' && item.posting === 'open' ? [item.key] : []));

const stateOf = (posting: Posting): CardState => (posting === 'already_posted' ? 'posted' : posting);

export const holdsUnposted = (items: readonly Item[]): boolean => openProposals(items).length > 0;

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

export const conversationOf = (items: readonly Item[], today: string): AssistantConversationInput => ({
  today,
  turns: items.map(turnOf),
});

export const fitsTheAction = (conversation: AssistantConversationInput): boolean =>
  new TextEncoder().encode(JSON.stringify([conversation])).length <= ASSISTANT_LIMITS.body;

export type Refused = Exclude<AssistantReply, { readonly outcome: 'answered' }>;

export type Conversation = {
  readonly items: readonly Item[];
  readonly problem: Refused | null;
  readonly retry: string | null;
};

export const NEW_CONVERSATION: Conversation = { items: [], problem: null, retry: null };

function asHeld(item: Item, current: readonly Item[]): Item {
  if (item.kind !== 'proposed') return item;
  const held = current.find((other) => isCard(other, { key: item.key, requestKey: item.entry.requestKey }));
  if (held?.kind !== 'proposed') return item;
  return { ...item, entry: held.entry, posting: isBooked(held.posting) ? held.posting : item.posting };
}

export const keepingCards = (after: Conversation, current: readonly Item[]): Conversation => ({
  ...after,
  items: showingWhatIsBooked(after.items.map((item) => asHeld(item, current))),
});

export const sending = ({ items }: Conversation, text: string): Conversation => ({
  items: saidItem(items, text),
  problem: null,
  retry: null,
});

export const refusedUnsent = (before: Conversation, refusal: Refusal): Conversation => ({
  ...before,
  problem: { outcome: refusal },
});

export type Submission = {
  readonly input: AssistantConversationInput | null;
  readonly update: (current: Conversation) => Conversation;
};

export function submissionOf(drawn: Conversation, text: string, today: string): Submission {
  const input = conversationOf(sending(drawn, text).items, today);
  const refusal = refusalOf(drawn.items, text) ?? (fitsTheAction(input) ? undefined : 'conversation_full');
  return refusal === undefined
    ? { input, update: (current) => sending(current, text) }
    : { input: null, update: (current) => refusedUnsent(current, refusal) };
}

const REACHED_A_LIMIT: readonly Refused['outcome'][] = ['message_too_long', 'conversation_full', 'daily_limit'];

function returnedToTheField(before: Conversation, text: string, problem: Refused): Conversation {
  const others = saidItem(before.items, text).slice(0, -1);
  const retry = before.retry?.trim() === text.trim() ? null : before.retry;
  return { items: others, problem, retry };
}

export function afterReply(
  before: Conversation,
  text: string,
  reply: AssistantReply,
  drafting: boolean,
): { readonly conversation: Conversation; readonly returned: string | null } {
  const sent = saidItem(before.items, text);
  if (reply.outcome === 'answered') {
    return { conversation: { items: withAnswer(sent, reply), problem: null, retry: null }, returned: null };
  }
  const limited = REACHED_A_LIMIT.includes(reply.outcome);
  if (limited && !drafting) {
    return { conversation: returnedToTheField(before, text, reply), returned: text };
  }
  const retry = limited || reply.outcome === 'failed' ? text : null;
  return { conversation: { items: sent, problem: reply, retry }, returned: null };
}

export function resumption(
  resumesAt: string,
  now: Date,
  locale: string,
): { readonly day: 'passed' | 'today' | 'tomorrow'; readonly time: string } {
  const at = new Date(resumesAt);
  const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const ahead = localDayOf(at) === localDayOf(now) ? 'today' : 'tomorrow';
  return { day: at <= now ? 'passed' : ahead, time: clock.format(at) };
}
