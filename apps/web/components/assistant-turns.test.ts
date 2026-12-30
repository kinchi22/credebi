import { describe, expect, it } from 'vitest';
import { ASSISTANT_CATALOG_ID, ASSISTANT_LIMITS, type AccountId, type Money, type ProposedEntry, type Surface } from '@repo/contracts';
import { conversationOf, edited, isAnswered, openProposals, saidItem, settled, withAnswer, type Item } from './assistant-turns';

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;

const entry: ProposedEntry = {
  day: '2026-03-10',
  title: 'Lunch',
  memo: 'with Kim',
  requestKey: 'card-1',
  lines: [{ account: CASH, accountName: 'Cash', side: 'credit', amount: 9000 as Money }],
};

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
    const items = withAnswer(saidItem([], 'Lunch'), { text: '', proposals: ['a', 'b', 'c'].map((requestKey) => ({ ...entry, requestKey })), screen: null });
    const posted = settled(settled(items, 1, 'posted'), 2, 'already_posted');

    expect(openProposals(items)).toEqual([1, 2, 3]);
    expect(openProposals(posted)).toEqual([3]);
    expect(posted[1]).toEqual({ key: 1, kind: 'proposed', entry: { ...entry, requestKey: 'a' }, posting: 'posted' });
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
      const after = withAnswer(settled(items, 2, posting), { text: '', proposals: [replacement], screen: null });

      expect(postings(after)).toEqual(['open', posting, 'already_posted']);
      expect(openProposals(after)).toEqual([1]);
    },
  );

  it('leaves its correction already posted when it turns out posted after being replaced', () => {
    const corrected = withAnswer(items, { text: '', proposals: [replacement], screen: null });

    expect(postings(settled(corrected, 2, 'posted'))).toEqual(['open', 'posted', 'already_posted']);
    expect(postings(settled(corrected, 1, 'posted'))).toEqual(['posted', 'replaced', 'open']);
  });

  it('shows what was saved on it, and keeps the others', () => {
    const saved: ProposedEntry = { ...second, memo: 'edited' };
    const after = edited(items, 2, saved);

    expect(after.map((item) => (item.kind === 'proposed' ? item.entry : item.kind))).toEqual(['said', entry, saved]);
    expect(edited(items, 0, saved)).toEqual(items);
  });

  it('keeps a card that is no longer open as it was', () => {
    const booked = settled(items, 2, 'posted');

    expect(edited(booked, 2, { ...second, memo: 'late' })).toEqual(booked);
  });

  it.each([
    ['open', 'open'],
    ['posted', 'posted'],
    ['already_posted', 'posted'],
    ['replaced', 'replaced'],
  ] as const)('is sent as %s in the state %s', (posting, state) => {
    const sent = conversationOf(saidItem(settled(items, 1, posting), 'Thanks'), '2026-03-11').turns[1];

    expect(sent).toMatchObject({ kind: 'proposed', requestKey: 'card-1', state });
  });
});
