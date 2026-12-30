import { describe, expect, it } from 'vitest';
import {
  ASSISTANT_CATALOG_ID,
  ASSISTANT_LIMITS,
  type AccountId,
  type AssistantReply,
  type Money,
  type ProposedEntry,
  type Surface,
} from '@repo/contracts';
import {
  afterReply,
  conversationOf,
  edited,
  cardEditingOf,
  withoutOne,
  fitsTheAction,
  holdsUnposted,
  isAnswered,
  keepingCards,
  NEW_CONVERSATION,
  openProposals,
  refusalOf,
  refusedUnsent,
  resumption,
  saidItem,
  sending,
  settled,
  submissionOf,
  withAnswer,
  type Conversation,
  type Item,
} from './assistant-turns';

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;

const entry: ProposedEntry = {
  day: '2026-03-10',
  title: 'Lunch',
  memo: 'with Kim',
  requestKey: 'card-1',
  lines: [{ account: CASH, accountName: 'Cash', side: 'credit', amount: 9000 as Money }],
};

const taxi: ProposedEntry = { ...entry, title: 'Taxi', requestKey: 'card-2' };
const rent: ProposedEntry = { ...entry, title: 'Rent', requestKey: 'card-3' };

const surface: Surface = {
  version: '1.0',
  createSurface: {
    surfaceId: 'surface-1',
    catalogId: ASSISTANT_CATALOG_ID,
    components: [
      { id: 'root', component: 'Stack', children: ['say', 'pick', 'go'] },
      { id: 'say', component: 'Say', text: 'How did you pay?' },
      {
        id: 'pick',
        component: 'AccountChoice',
        label: 'Paid with',
        options: [{ account: CASH, accountName: 'Cash' }],
        value: { '@path': '/account' },
        onChoose: { event: { name: 'choose_account', context: { account: { '@path': '/account' } } } },
      },
      { id: 'go', component: 'PageLink', page: 'settings' },
    ],
  },
};

describe('a screen in the conversation', () => {
  const items = withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry], screen: surface });

  it('comes after the proposed entries of its answer', () => {
    expect(items.map((item) => item.kind)).toEqual(['said', 'proposed', 'shown']);
  });

  it('is sent as its words, the Accounts it offers and the pages it links to', () => {
    expect(conversationOf(saidItem(items, 'Cash'), '2026-03-11').turns[2]).toEqual({
      kind: 'shown',
      text: 'How did you pay?\nPaid with',
      accounts: [CASH],
      pages: ['settings'],
    });
  });

  it('is answered in the same way after a retry, which leaves keys that are not places in the list', () => {
    const retried: readonly Item[] = [{ key: 1, kind: 'said', text: 'Lunch' }];
    const after = withAnswer(retried, { text: 'Which?', proposals: [entry], screen: surface });

    expect(after.map((item) => item.key)).toEqual([1, 2, 3, 4]);
    expect(isAnswered(after, 4)).toBe(false);
    expect(isAnswered(saidItem(after, 'Cash'), 4)).toBe(true);
    expect(saidItem(after, 'Cash').at(-1)?.key).toBe(5);
  });

  it('is answered once anything is said after it', () => {
    const [shown] = items.slice(-1);

    expect(isAnswered(items, shown?.key ?? 0)).toBe(false);
    expect(isAnswered(saidItem(items, 'With cash'), shown?.key ?? 0)).toBe(true);
  });
});

describe('the conversation on the page', () => {
  it('adds what was said after what is there', () => {
    const first = saidItem([], 'Hello');

    expect(saidItem(first, 'Again')).toEqual([
      { key: 0, kind: 'said', text: 'Hello' },
      { key: 1, kind: 'said', text: 'Again' },
    ]);
  });

  it('adds the words of an answer and then each proposed entry', () => {
    const items = withAnswer(saidItem([], 'Lunch'), { text: 'Here.', proposals: [entry, entry], screen: null });

    expect(items.slice(1)).toEqual([
      { key: 1, kind: 'answered', text: 'Here.' },
      { key: 2, kind: 'proposed', entry, posting: 'open' },
      { key: 3, kind: 'proposed', entry, posting: 'open' },
    ]);
  });

  it('adds no words for an answer that has none', () => {
    expect(withAnswer([], { text: '', proposals: [entry], screen: null })).toEqual([{ key: 0, kind: 'proposed', entry, posting: 'open' }]);
  });

  it('counts as open only the proposed entries that are neither posted nor known to be posted', () => {
    const items = withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry, taxi, rent], screen: null });
    const posted = settled(settled(items, { key: 1, requestKey: 'card-1' }, 'posted'), { key: 2, requestKey: 'card-2' }, 'already_posted');

    expect(openProposals(items)).toEqual([1, 2, 3]);
    expect(openProposals(posted)).toEqual([3]);
    expect(posted[1]).toEqual({ key: 1, kind: 'proposed', entry, posting: 'posted' });
    expect(posted[2]).toEqual({ key: 2, kind: 'proposed', entry: taxi, posting: 'already_posted' });
    expect(posted[3]).toEqual(items[3]);
    expect(settled(items, { key: 9, requestKey: 'card-9' }, 'posted')).toEqual(items);
  });

  it('holds a message sent again after it failed only once', () => {
    const failed = saidItem([], 'Lunch');

    expect(saidItem(failed, ' Lunch ')).toEqual([{ key: 1, kind: 'said', text: ' Lunch ' }]);
    expect(saidItem(saidItem([], ' Lunch '), 'Lunch')).toEqual([{ key: 1, kind: 'said', text: 'Lunch' }]);
  });

  it('holds once a message that failed before others and is sent again', () => {
    const later = withAnswer(saidItem(saidItem([], 'Lunch'), 'Taxi'), { text: 'Here.', proposals: [], screen: null });

    expect(saidItem(later, 'Lunch').map((item) => [item.key, 'text' in item ? item.text : ''])).toEqual([
      [1, 'Taxi'],
      [2, 'Here.'],
      [3, 'Lunch'],
    ]);
  });

  it('keeps an answered message that is said again, and an unanswered one that is not', () => {
    const answered = withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry], screen: null });
    const failed = saidItem(answered, 'Taxi');

    expect(saidItem(failed, 'Lunch').map((item) => item.kind)).toEqual(['said', 'proposed', 'said', 'said']);
  });

  it('refuses a message longer than the limit, and takes one at it', () => {
    expect(refusalOf([], 'x'.repeat(ASSISTANT_LIMITS.message))).toBeUndefined();
    expect(refusalOf([], 'x'.repeat(ASSISTANT_LIMITS.message + 1))).toBe('message_too_long');
  });

  it('refuses the message after the last one a conversation holds, unless it is that one sent again', () => {
    const items = Array.from({ length: ASSISTANT_LIMITS.messages }, (_, index) => String(index)).reduce(
      (said: readonly Item[], text) => withAnswer(saidItem(said, text), { text: 'Ok.', proposals: [], screen: null }),
      [],
    );
    const short = items.slice(0, -2);

    expect(refusalOf(short, 'More')).toBeUndefined();
    expect(refusalOf(items, 'More')).toBe('conversation_full');
    expect(refusalOf(saidItem(short, 'Last'), 'Last')).toBeUndefined();
  });

  it('holds an unposted proposal once one was proposed', () => {
    expect(holdsUnposted(saidItem([], 'Lunch'))).toBe(false);
    expect(holdsUnposted(withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry], screen: null }))).toBe(true);
  });

  it.each(['posted', 'already_posted'] as const)('holds nothing unposted once its only proposal is %s', (posting) => {
    const items = withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry], screen: null });

    expect(holdsUnposted(settled(items, { key: 1, requestKey: 'card-1' }, posting))).toBe(false);
  });

  it('keeps what was posted while an answer was awaited', () => {
    const before = withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry, taxi], screen: null });
    const answered = withAnswer(saidItem(before, 'Rent'), { text: '', proposals: [rent], screen: null });
    const current = settled(saidItem(before, 'Rent'), { key: 1, requestKey: 'card-1' }, 'posted');

    expect(keepingCards({ items: answered, problem: null, retry: null }, current).items).toEqual(
      settled(answered, { key: 1, requestKey: 'card-1' }, 'posted'),
    );
  });

  it('knows a conversation too large for the Server Action to carry', () => {
    const answeredAtLength = (bytes: number) =>
      conversationOf(
        saidItem(withAnswer([], { text: 'x'.repeat(bytes), proposals: [], screen: null }), 'Lunch'),
        '2026-03-11',
      );
    const around = new TextEncoder().encode(JSON.stringify([answeredAtLength(1)])).length - 1;

    expect(fitsTheAction(answeredAtLength(ASSISTANT_LIMITS.body - around))).toBe(true);
    expect(fitsTheAction(answeredAtLength(ASSISTANT_LIMITS.body - around + 1))).toBe(false);
  });

  it('sends the day, what was said and answered, and each proposed entry without the names of its Accounts', () => {
    const items: readonly Item[] = withAnswer(saidItem([], 'Lunch'), { text: 'Here.', proposals: [entry], screen: null });

    expect(conversationOf(saidItem(items, 'Thanks'), '2026-03-11')).toEqual({
      today: '2026-03-11',
      turns: [
        { kind: 'said', text: 'Lunch' },
        { kind: 'answered', text: 'Here.' },
        {
          kind: 'proposed',
          requestKey: 'card-1',
          state: 'open',
          day: '2026-03-10',
          title: 'Lunch',
          memo: 'with Kim',
          lines: [{ account: CASH, side: 'credit', amount: 9000 }],
        },
        { kind: 'said', text: 'Thanks' },
      ],
    });
  });
});

describe('a card that changes', () => {
  const second: ProposedEntry = { ...entry, requestKey: 'card-2' };
  const items = withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry, second], screen: null });
  const replacement: ProposedEntry = { ...second, memo: 'corrected' };
  const postings = (list: readonly Item[]) => list.flatMap((item) => (item.kind === 'proposed' ? [item.posting] : []));

  it('is replaced when a new proposal names it, leaving the others as they are', () => {
    const after = withAnswer(saidItem(items, 'Make it 10,000'), { text: 'Here.', proposals: [replacement], screen: null });

    expect(postings(after)).toEqual(['open', 'replaced', 'open']);
    expect(openProposals(after)).toEqual([1, 5]);
    expect(after.map((item) => item.key)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it.each(['posted', 'already_posted'] as const)(
    'stays %s when its correction arrives after it, and the correction is shown as already posted',
    (posting) => {
      const after = withAnswer(settled(items, { key: 2, requestKey: 'card-2' }, posting), { text: '', proposals: [replacement], screen: null });

      expect(postings(after)).toEqual(['open', posting, 'already_posted']);
      expect(openProposals(after)).toEqual([1]);
    },
  );

  it('leaves its correction already posted when it turns out posted after being replaced', () => {
    const corrected = withAnswer(items, { text: '', proposals: [replacement], screen: null });

    expect(postings(settled(corrected, { key: 2, requestKey: 'card-2' }, 'posted'))).toEqual(['open', 'posted', 'already_posted']);
    expect(postings(settled(corrected, { key: 1, requestKey: 'card-1' }, 'posted'))).toEqual(['posted', 'replaced', 'open']);
  });

  it('settles only the card that was posted, not one with the same key or place in another conversation', () => {
    const corrected = withAnswer(items, { text: '', proposals: [replacement], screen: null });

    expect(postings(settled(corrected, { key: 3, requestKey: 'card-2' }, 'posted'))).toEqual(['open', 'replaced', 'posted']);
    expect(settled(items, { key: 2, requestKey: 'card-of-another-conversation' }, 'posted')).toEqual(items);
  });

  it('stays replaced, and shows what was saved on it, when an answer is taken in', () => {
    const corrected = withAnswer(items, { text: '', proposals: [replacement], screen: null });
    const saved = edited(items, 1, { ...entry, memo: 'saved since' });

    const kept = keepingCards({ items: corrected, problem: null, retry: null }, saved).items;

    expect(postings(kept)).toEqual(['open', 'replaced', 'open']);
    expect(kept.flatMap((item) => (item.kind === 'proposed' ? [item.entry.memo] : []))).toEqual([
      'saved since',
      entry.memo,
      'corrected',
    ]);
  });

  it('shows its correction as already posted when it was posted while the correction was awaited', () => {
    const corrected = withAnswer(items, { text: '', proposals: [replacement], screen: null });
    const posted = settled(items, { key: 2, requestKey: 'card-2' }, 'posted');

    const kept = keepingCards({ items: corrected, problem: null, retry: null }, posted).items;

    expect(postings(kept)).toEqual(['open', 'posted', 'already_posted']);
  });

  it.each([
    ['what the User said', 0],
    ['words of the Assistant', 1],
  ])('settles nothing where the place of the card now holds %s, as in a new conversation', (_, key) => {
    const later = withAnswer(saidItem([], 'Taxi'), { text: 'Here.', proposals: [], screen: null });

    expect(settled(later, { key, requestKey: 'card-1' }, 'posted')).toEqual(later);
  });

  it('shows what was saved on it, and keeps the others', () => {
    const saved: ProposedEntry = { ...second, memo: 'edited' };
    const after = edited(items, 2, saved);

    expect(after.map((item) => (item.kind === 'proposed' ? item.entry : item.kind))).toEqual(['said', entry, saved]);
    expect(edited(items, 0, saved)).toEqual(items);
  });

  it('keeps a card that is no longer open as it was', () => {
    const booked = settled(items, { key: 2, requestKey: 'card-2' }, 'posted');

    expect(edited(booked, 2, { ...second, memo: 'late' })).toEqual(booked);
  });

  it.each([
    ['open', 'open'],
    ['posted', 'posted'],
    ['already_posted', 'posted'],
    ['replaced', 'replaced'],
  ] as const)('is sent as %s in the state %s', (posting, state) => {
    const sent = conversationOf(saidItem(settled(items, { key: 1, requestKey: 'card-1' }, posting), 'Thanks'), '2026-03-11').turns[1];

    expect(sent).toMatchObject({ kind: 'proposed', requestKey: 'card-1', state });
  });
});

describe('what Edit on a card shows', () => {
  const second: ProposedEntry = { ...entry, requestKey: 'card-2' };
  const items = withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry, second], screen: null });
  const at = (among: readonly Item[], key: number): Item => among.find((item) => item.key === key) ?? expect.fail('no item');
  const failed = { key: 1, requestKey: 'card-1', outcome: 'failed' } as const;
  const idle = { answering: false, opening: false, problem: undefined, posting: [] };

  it('lets a card be edited when nothing is awaited', () => {
    expect(cardEditingOf(at(items, 1), idle)).toEqual({ waits: false, opening: false, problem: null });
  });

  it('shows nothing about a card on what is not one', () => {
    const awaited = { ...idle, answering: true, opening: true, problem: failed, posting: ['card-1'] };

    expect(cardEditingOf(at(items, 0), awaited)).toEqual({ waits: true, opening: true, problem: null });
  });

  it('waits for an answer, and for the books while any card is opening', () => {
    expect(cardEditingOf(at(items, 1), { ...idle, answering: true })).toMatchObject({ waits: true, opening: false });
    expect(cardEditingOf(at(items, 1), { ...idle, opening: true })).toMatchObject({ waits: false, opening: true });
  });

  it('waits while a post with the Request key of the card is awaited, as the card it replaced may be', () => {
    const corrected = withAnswer(items, { text: '', proposals: [{ ...entry, memo: 'corrected' }], screen: null });
    const posting = ['card-1'];

    expect(cardEditingOf(at(corrected, 3), { ...idle, posting }).waits).toBe(true);
    expect(cardEditingOf(at(corrected, 2), { ...idle, posting }).waits).toBe(false);
  });

  it('says it could not open on the card it could not open, and on no other', () => {
    expect(cardEditingOf(at(items, 1), { ...idle, problem: failed }).problem).toBe('failed');
    expect(cardEditingOf(at(items, 2), { ...idle, problem: failed }).problem).toBeNull();
  });

  it.each(['posted', 'already_posted', 'replaced'] as const)('drops that line once the card is %s', (posting) => {
    const after = settled(items, { key: 1, requestKey: 'card-1' }, posting);

    expect(cardEditingOf(at(after, 1), { ...idle, problem: failed }).problem).toBeNull();
  });

  it('drops that line in a new conversation, where another card has the place', () => {
    const later = withAnswer(saidItem([], 'Taxi'), { text: '', proposals: [second], screen: null });

    expect(cardEditingOf(at(later, 1), { ...idle, problem: failed }).problem).toBeNull();
  });

  it('forgets one awaited post at a time', () => {
    expect(withoutOne(['card-1', 'card-2', 'card-1'], 'card-1')).toEqual(['card-2', 'card-1']);
    expect(withoutOne(['card-1'], 'card-2')).toEqual(['card-1']);
  });
});

describe('what a reply does to the conversation', () => {
  const answered: AssistantReply = { outcome: 'answered', text: 'Ok.', proposals: [], screen: null };
  const daily = { outcome: 'daily_limit', resumesAt: '2026-03-11T00:00:00.000Z' } as const;
  const LIMITS = [daily, { outcome: 'conversation_full' }, { outcome: 'message_too_long' }] as const;
  const EMPTY_FIELD = false;
  const DRAFTING = true;

  const after = (before: Conversation, text: string, reply: Parameters<typeof afterReply>[2], drafting = EMPTY_FIELD) =>
    afterReply(before, text, reply, drafting);
  const words = ({ items }: Conversation) => items.map((item) => ('text' in item ? item.text : ''));
  const failed = after(NEW_CONVERSATION, 'Lunch', { outcome: 'failed' }).conversation;

  it('holds what was sent while its answer is awaited, offering nothing to try', () => {
    const waiting = sending(failed, 'Taxi');

    expect(words(waiting)).toEqual(['Lunch', 'Taxi']);
    expect(waiting.problem).toBeNull();
    expect(waiting.retry).toBeNull();
  });

  it('adds an answer, and returns nothing to the field', () => {
    const { conversation, returned } = after(failed, 'Lunch', answered);

    expect(words(conversation)).toEqual(['Lunch', 'Ok.']);
    expect(conversation.problem).toBeNull();
    expect(conversation.retry).toBeNull();
    expect(returned).toBeNull();
  });

  it('keeps a message that could not be answered, and offers to try it again', () => {
    const { conversation, returned } = after(NEW_CONVERSATION, 'Lunch', { outcome: 'failed' });

    expect(words(conversation)).toEqual(['Lunch']);
    expect(conversation.problem).toEqual({ outcome: 'failed' });
    expect(conversation.retry).toBe('Lunch');
    expect(returned).toBeNull();
  });

  it.each(['no_access', 'unavailable', 'signed_out', 'too_large'] as const)(
    'keeps the message and offers no other try after %s',
    (outcome) => {
      const { conversation, returned } = after(failed, 'Taxi', { outcome });

      expect(words(conversation)).toEqual(['Lunch', 'Taxi']);
      expect(conversation.problem).toEqual({ outcome });
      expect(conversation.retry).toBeNull();
      expect(returned).toBeNull();
    },
  );

  it.each(LIMITS)('returns a message refused as $outcome to the field, and out of the conversation', (reply) => {
    const { conversation, returned } = after(NEW_CONVERSATION, 'Lunch', reply);

    expect(conversation.items).toEqual([]);
    expect(conversation.problem).toEqual(reply);
    expect(conversation.retry).toBeNull();
    expect(returned).toBe('Lunch');
  });

  it.each(LIMITS)('returns a message sent again and refused as $outcome to the field', (reply) => {
    const { conversation, returned } = after(failed, ' Lunch ', reply);

    expect(conversation.items).toEqual([]);
    expect(conversation.retry).toBeNull();
    expect(returned).toBe(' Lunch ');
  });

  it('drops the other try of a message sent again with fewer blanks and refused', () => {
    const blank = after(NEW_CONVERSATION, ' Lunch ', { outcome: 'failed' }).conversation;

    expect(after(blank, 'Lunch', daily).conversation.retry).toBeNull();
  });

  it('keeps the other try of a failed message when a later one is refused', () => {
    const { conversation, returned } = after(failed, 'Taxi', daily);

    expect(words(conversation)).toEqual(['Lunch']);
    expect(conversation.retry).toBe('Lunch');
    expect(returned).toBe('Taxi');
  });

  it('keeps a refused message with another try while the field holds something else', () => {
    const { conversation, returned } = after(failed, 'Lunch', daily, DRAFTING);

    expect(words(conversation)).toEqual(['Lunch']);
    expect(conversation.problem).toEqual(daily);
    expect(conversation.retry).toBe('Lunch');
    expect(returned).toBeNull();
  });

  it('leaves the conversation and the other try as they are when a message is not sent', () => {
    expect(refusedUnsent(failed, 'message_too_long')).toEqual({
      ...failed,
      problem: { outcome: 'message_too_long' },
    });
  });
});

describe('what sending does to the conversation', () => {
  const drawn: Conversation = {
    items: withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry], screen: null }),
    problem: null,
    retry: null,
  };
  const current: Conversation = { ...drawn, items: settled(drawn.items, { key: 1, requestKey: 'card-1' }, 'posted') };

  it('adds the message to what the conversation holds by then, keeping a post that settled just before', () => {
    const { input, update } = submissionOf(drawn, 'Taxi', '2026-03-11');

    expect(update(current)).toEqual(sending(current, 'Taxi'));
    expect(openProposals(update(current).items)).toEqual([]);
    expect(input).toEqual(conversationOf(sending(drawn, 'Taxi').items, '2026-03-11'));
  });

  it.each([
    ['message_too_long', 'x'.repeat(ASSISTANT_LIMITS.message + 1)],
    ['conversation_full', 'Taxi'],
  ] as const)('sends nothing refused as %s, and keeps a post that settled just before', (refusal, text) => {
    const long: Conversation = {
      ...drawn,
      items: withAnswer(drawn.items, { text: 'x'.repeat(ASSISTANT_LIMITS.body), proposals: [], screen: null }),
    };
    const before = refusal === 'conversation_full' ? long : drawn;
    const settledSince = { ...before, items: settled(before.items, { key: 1, requestKey: 'card-1' }, 'posted') };
    const { input, update } = submissionOf(before, text, '2026-03-11');

    expect(input).toBeNull();
    expect(update(settledSince)).toEqual(refusedUnsent(settledSince, refusal));
    expect(openProposals(update(settledSince).items)).toEqual([]);
  });
});

describe('when another message can be sent', () => {
  const noon = new Date(2026, 2, 10, 12, 0);

  it.each(['en', 'ko', 'ja'])('gives the time on a 24-hour clock in %s', (locale) => {
    expect(resumption(new Date(2026, 2, 10, 21, 5).toISOString(), noon, locale)).toEqual({
      day: 'today',
      time: '21:05',
    });
  });

  it.each([
    ['this minute', new Date(2026, 2, 10, 12, 0)],
    ['earlier today', new Date(2026, 2, 10, 11, 55)],
    ['on a day gone by', new Date(2026, 2, 9, 23, 55)],
  ])('says the time has passed when it is %s', (_, at) => {
    expect(resumption(at.toISOString(), noon, 'en').day).toBe('passed');
  });

  it('names tomorrow when the time is on the next day of the User', () => {
    expect(resumption(new Date(2026, 2, 11, 0, 0).toISOString(), noon, 'en')).toEqual({
      day: 'tomorrow',
      time: '00:00',
    });
  });
});
