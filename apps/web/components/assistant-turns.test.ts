import { describe, expect, it } from 'vitest';
import { ASSISTANT_LIMITS, type AccountId, type Money, type ProposedEntry } from '@repo/contracts';
import { conversationOf, openProposals, saidItem, settled, withAnswer, type Item } from './assistant-turns';

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;

const entry: ProposedEntry = {
  day: '2026-03-10',
  title: 'Lunch',
  memo: 'with Kim',
  requestKey: 'card-1',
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
      { key: 2, kind: 'proposed', entry, posting: 'open' },
      { key: 3, kind: 'proposed', entry, posting: 'open' },
    ]);
  });

  it('adds no words for an answer that has none', () => {
    expect(withAnswer([], { text: '', proposals: [entry] })).toEqual([{ key: 0, kind: 'proposed', entry, posting: 'open' }]);
  });

  it('counts as open only the proposed entries that are neither posted nor known to be posted', () => {
    const items = withAnswer(saidItem([], 'Lunch'), { text: '', proposals: [entry, entry, entry] });
    const posted = settled(settled(items, 1, 'posted'), 2, 'already_posted');

    expect(openProposals(items)).toBe(3);
    expect(openProposals(posted)).toBe(1);
    expect(posted[1]).toEqual({ key: 1, kind: 'proposed', entry, posting: 'posted' });
    expect(posted[3]).toEqual(items[3]);
    expect(settled(items, 0, 'posted')).toEqual(items);
  });

  it('leaves out an earlier message longer than a conversation holds, so a later one is answered', () => {
    const long = 'x'.repeat(ASSISTANT_LIMITS.text + 1);
    const held = 'y'.repeat(ASSISTANT_LIMITS.text);
    const items = saidItem(saidItem(saidItem([], long), held), 'Lunch');

    expect(conversationOf(items, '2026-03-11').turns).toEqual([
      { kind: 'said', text: held },
      { kind: 'said', text: 'Lunch' },
    ]);
    expect(conversationOf(saidItem([], long), '2026-03-11').turns).toEqual([{ kind: 'said', text: long }]);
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
