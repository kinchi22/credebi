import { describe, expect, it } from 'vitest';
import { ASSISTANT_LIMITS, type AccountId, type Money, type ProposedEntry } from '@repo/contracts';
import {
  conversationOf,
  fitsTheAction,
  holdsUnposted,
  lastSaid,
  refusalOf,
  saidItem,
  withAnswer,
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

  it('tries the last message said again', () => {
    expect(lastSaid([])).toBeUndefined();
    expect(lastSaid(withAnswer(saidItem(saidItem(saidItem([], 'Zero'), 'One'), 'Two'), { text: 'Ok.', proposals: [] }))).toBe('Two');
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
