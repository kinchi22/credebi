import { describe, expect, it } from 'vitest';
import { ASSISTANT_LIMITS, type AccountId, type AssistantReply, type Money, type ProposedEntry } from '@repo/contracts';
import {
  conversationOf,
  fitsTheAction,
  holdsUnposted,
  NEW_CONVERSATION,
  afterReply,
  refusedUnsent,
  resumption,
  sending,
  refusalOf,
  saidItem,
  withAnswer,
  type Conversation,
  type Item,
} from './assistant-turns';

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;

const entry: ProposedEntry = {
  day: '2026-03-10',
  title: 'Lunch',
  memo: 'with Kim',
  lines: [{ account: CASH, accountName: 'Cash', side: 'credit', amount: 9000 as Money }],
};

describe('the conversation on the page', () => {
  it('adds what was said after what is there', () => {
    const first = saidItem([], 'Hello');

    expect(saidItem(first, 'Again')).toEqual([
      { key: 0, kind: 'said', text: 'Hello' },
      { key: 1, kind: 'said', text: 'Again' },
    ]);
  });

  it('adds the words of an answer and then each proposed entry', () => {
    const items = withAnswer(saidItem([], 'Lunch'), { text: 'Here.', proposals: [entry, entry] });

    expect(items.slice(1)).toEqual([
      { key: 1, kind: 'answered', text: 'Here.' },
      { key: 2, kind: 'proposed', entry },
      { key: 3, kind: 'proposed', entry },
    ]);
  });

  it('adds no words for an answer that has none', () => {
    expect(withAnswer([], { text: '', proposals: [entry] })).toEqual([{ key: 0, kind: 'proposed', entry }]);
  });

  it('holds a message sent again after it failed only once', () => {
    const failed = saidItem([], 'Lunch');

    expect(saidItem(failed, ' Lunch ')).toEqual([{ key: 1, kind: 'said', text: ' Lunch ' }]);
    expect(saidItem(saidItem([], ' Lunch '), 'Lunch')).toEqual([{ key: 1, kind: 'said', text: 'Lunch' }]);
  });

  it('holds once a message that failed before others and is sent again', () => {
    const later = withAnswer(saidItem(saidItem([], 'Lunch'), 'Taxi'), { text: 'Here.', proposals: [] });

    expect(saidItem(later, 'Lunch').map((item) => [item.key, item.kind === 'proposed' ? '' : item.text])).toEqual([
      [1, 'Taxi'],
      [2, 'Here.'],
      [3, 'Lunch'],
    ]);
  });

  it('keeps an answered message that is said again, and an unanswered one that is not', () => {
    const answered = withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry] });
    const failed = saidItem(answered, 'Taxi');

    expect(saidItem(failed, 'Lunch').map((item) => item.kind)).toEqual(['said', 'proposed', 'said', 'said']);
  });

  it('refuses a message longer than the limit, and takes one at it', () => {
    expect(refusalOf([], 'x'.repeat(ASSISTANT_LIMITS.message))).toBeUndefined();
    expect(refusalOf([], 'x'.repeat(ASSISTANT_LIMITS.message + 1))).toBe('message_too_long');
  });

  it('refuses the message after the last one a conversation holds, unless it is that one sent again', () => {
    const items = Array.from({ length: ASSISTANT_LIMITS.messages }, (_, index) => String(index)).reduce(
      (said: readonly Item[], text) => withAnswer(saidItem(said, text), { text: 'Ok.', proposals: [] }),
      [],
    );
    const short = items.slice(0, -2);

    expect(refusalOf(short, 'More')).toBeUndefined();
    expect(refusalOf(items, 'More')).toBe('conversation_full');
    expect(refusalOf(saidItem(short, 'Last'), 'Last')).toBeUndefined();
  });

  it('holds an unposted proposal once one was proposed', () => {
    expect(holdsUnposted(saidItem([], 'Lunch'))).toBe(false);
    expect(holdsUnposted(withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry] }))).toBe(true);
  });

  it('knows a conversation too large for the Server Action to carry', () => {
    const answeredAtLength = (bytes: number) =>
      conversationOf(
        saidItem(withAnswer([], { text: 'x'.repeat(bytes), proposals: [] }), 'Lunch'),
        '2026-03-11',
      );
    const around = new TextEncoder().encode(JSON.stringify([answeredAtLength(1)])).length - 1;

    expect(fitsTheAction(answeredAtLength(ASSISTANT_LIMITS.body - around))).toBe(true);
    expect(fitsTheAction(answeredAtLength(ASSISTANT_LIMITS.body - around + 1))).toBe(false);
  });

  it('sends the day, what was said and answered, and each proposed entry without the names of its Accounts', () => {
    const items: readonly Item[] = withAnswer(saidItem([], 'Lunch'), { text: 'Here.', proposals: [entry] });

    expect(conversationOf(saidItem(items, 'Thanks'), '2026-03-11')).toEqual({
      today: '2026-03-11',
      turns: [
        { kind: 'said', text: 'Lunch' },
        { kind: 'answered', text: 'Here.' },
        {
          kind: 'proposed',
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

describe('what a reply does to the conversation', () => {
  const answered: AssistantReply = { outcome: 'answered', text: 'Ok.', proposals: [] };
  const daily = { outcome: 'daily_limit', resumesAt: '2026-03-11T00:00:00.000Z' } as const;
  const LIMITS = [daily, { outcome: 'conversation_full' }, { outcome: 'message_too_long' }] as const;
  const EMPTY_FIELD = false;
  const DRAFTING = true;

  const after = (before: Conversation, text: string, reply: Parameters<typeof afterReply>[2], drafting = EMPTY_FIELD) =>
    afterReply(before, text, reply, drafting);
  const words = ({ items }: Conversation) => items.map((item) => (item.kind === 'proposed' ? '' : item.text));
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
