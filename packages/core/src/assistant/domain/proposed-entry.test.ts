import { describe, expect, it } from 'vitest';
import { type AccountId, type EntryId, type ModelEntry, type Money } from '@repo/contracts';
import { type Account } from '../../accounts/domain/account';
import { type AliasedCard } from './model-request';
import { checkReplacements, proposedEntryOf } from './proposed-entry';

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const FOOD = '01920000-0000-7000-8000-00000000c002' as AccountId;
const BANK = '01920000-0000-7000-8000-00000000c003' as AccountId;
const JAR = '01920000-0000-7000-8000-00000000c004' as AccountId;
const GONE = '01920000-0000-7000-8000-00000000c005' as AccountId;

const account = (id: AccountId, name: string, more: Partial<Account> = {}): Account => ({
  id,
  accountType: 'asset',
  groupId: null,
  name,
  description: null,
  position: 0,
  activeFrom: '2026-01-01',
  activeUntil: null,
  fixed: false,
  ...more,
});

const entry: ModelEntry = {
  day: '2026-03-10',
  title: 'Lunch',
  memo: '',
  lines: [
    { account: 'a2', side: 'debit', amount: 9000 as Money },
    { account: 'a1', side: 'credit', amount: 9000 as Money },
  ],
};

const now = new Date('2026-03-10T12:00:00Z');

const onCard: AliasedCard = {
  requestKey: 'card-1',
  state: 'open',
  day: '2026-03-09',
  title: 'Supper',
  memo: 'with Kim',
  lines: [
    { account: FOOD, side: 'debit', amount: 8000 as Money },
    { account: BANK, side: 'credit', amount: 8000 as Money },
  ],
};

const books = [
  account(CASH, 'Cash'),
  account(FOOD, 'Food'),
  account(BANK, 'Bank'),
  account(JAR, 'Jar', { activeUntil: '2026-03-09' }),
];

const proposing = (given: ModelEntry, card: Partial<AliasedCard> = {}) =>
  proposedEntryOf(
    given,
    {
      accountOf: new Map([
        ['a1', CASH],
        ['a2', FOOD],
      ]),
      cardOf: new Map([['c1', { ...onCard, ...card }]]),
    },
    books,
    { id: '01920000-0000-7000-8000-000000000001' as EntryId, createdAt: now, enteredAt: now },
  );

const lines = (amount: number) => [
  { account: 'a2', side: 'debit' as const, amount: amount as Money },
  { account: 'a1', side: 'credit' as const, amount: amount as Money },
];

const held = (account: AccountId, accountName: string, side: 'debit' | 'credit', amount: number) => ({
  account,
  accountName,
  side,
  amount,
});

const reasonOf = (given: ModelEntry, card: Partial<AliasedCard> = {}): string => {
  const result = proposing(given, card);
  return result.ok ? 'accepted' : result.error.message;
};

describe('a proposed entry', () => {
  it('has a Request key of its own', () => {
    expect(proposing(entry)).toMatchObject({ ok: true, value: { requestKey: '01920000-0000-7000-8000-000000000001' } });
  });

  it('takes over the Request key of the open card it replaces', () => {
    expect(proposing({ replaces: 'c1', title: 'Tea' })).toMatchObject({ ok: true, value: { requestKey: 'card-1' } });
  });

  it.each([
    ['a posted card', 'c1', 'posted'],
    ['a replaced card', 'c1', 'replaced'],
    ['no card', 'c2', 'open'],
  ] as const)('is refused as invalid input when it names %s', (_, replaces, state) => {
    expect(proposing({ replaces, title: 'Tea' }, { state })).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
  });

  it('names no card that another entry of the answer names', () => {
    const correction: ModelEntry = { replaces: 'c1', title: 'Tea' };

    expect(checkReplacements([entry, entry, correction])).toMatchObject({ ok: true });
    expect(checkReplacements([correction, { replaces: 'c2', title: 'Tea' }])).toMatchObject({ ok: true });
    expect(checkReplacements([correction, correction])).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
  });
});

describe('a correction of a card', () => {
  const kept = [held(FOOD, 'Food', 'debit', 8000), held(BANK, 'Bank', 'credit', 8000)];

  it.each<[string, Partial<ModelEntry>, object]>([
    ['day', { day: '2026-03-08' }, { day: '2026-03-08', title: 'Supper', memo: 'with Kim', lines: kept }],
    ['Title', { title: 'Tea' }, { day: '2026-03-09', title: 'Tea', memo: 'with Kim', lines: kept }],
    ['memo', { memo: '' }, { day: '2026-03-09', title: 'Supper', memo: '', lines: kept }],
    [
      'lines',
      { lines: lines(7000) },
      {
        day: '2026-03-09',
        title: 'Supper',
        memo: 'with Kim',
        lines: [held(FOOD, 'Food', 'debit', 7000), held(CASH, 'Cash', 'credit', 7000)],
      },
    ],
  ])('takes the %s it gives and keeps the rest of the card', (_, given, expected) => {
    expect(proposing({ replaces: 'c1', ...given })).toEqual({ ok: true, value: { ...expected, requestKey: 'card-1' } });
  });

  it.each<[string, Partial<ModelEntry>]>([
    ['nothing', {}],
    [
      'only what the card already has',
      {
        day: '2026-03-09',
        title: ' Supper ',
        memo: 'with Kim',
      },
    ],
  ])('is refused when it gives %s', (_, given) => {
    expect(proposing({ replaces: 'c1', ...given })).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
    expect(reasonOf({ replaces: 'c1', ...given })).toContain('changes nothing on card "c1"');
  });

  it.each<[string, Partial<ModelEntry>, Partial<AliasedCard>]>([
    ['Title', { title: 'Supper' }, { title: ' Supper ' }],
    ['memo', { memo: 'with Kim' }, { memo: ' with Kim ' }],
    ['memo, padded by the model', { memo: ' with Kim ' }, {}],
  ])('changes nothing by spaces around the %s', (_, given, card) => {
    expect(reasonOf({ replaces: 'c1', ...given }, card)).toContain('changes nothing');
  });

  it('is refused when its lines name an alias of no Account', () => {
    const unknown = [{ account: 'a9', side: 'debit' as const, amount: 1 as Money }];

    expect(reasonOf({ replaces: 'c1', lines: unknown })).toBe('No Account has the alias "a9".');
  });

  it.each<[string, Partial<ModelEntry>, Partial<AliasedCard>]>([
    ['its own Title too long', { title: 'x'.repeat(41) }, {}],
    ['its own memo too long', { memo: 'x'.repeat(201) }, {}],
    ['its own lines that do not balance', { lines: [...lines(1), ...lines(1).slice(0, 1)] }, {}],
    ['its own day, before the Accounts of its own lines', { day: '2025-12-31', lines: lines(1) }, {}],
  ])('is refused without a word of the card for %s', (_, given, card) => {
    const reason = reasonOf({ replaces: 'c1', ...given }, card);

    expect(reason).not.toBe('accepted');
    expect(reason).not.toContain('card');
  });

  it('is told that an Account of the lines it kept is not active, without naming it', () => {
    const card = {
      lines: [
        { account: FOOD, side: 'debit' as const, amount: 1 as Money },
        { account: JAR, side: 'credit' as const, amount: 1 as Money },
      ],
    };

    expect(reasonOf({ replaces: 'c1', day: '2026-03-10' }, card)).toContain('not active on that day');
    expect(proposing({ replaces: 'c1', day: '2026-03-10' }, card)).toMatchObject({ error: { code: 'INVALID_INPUT' } });
  });

  it('is refused as invalid input when the card names an Account that is not in the books', () => {
    const card = {
      lines: [
        { account: FOOD, side: 'debit' as const, amount: 1 as Money },
        { account: GONE, side: 'credit' as const, amount: 1 as Money },
      ],
    };

    expect(proposing({ replaces: 'c1', title: 'Tea' }, card)).toMatchObject({ error: { code: 'INVALID_INPUT' } });
    expect(reasonOf({ replaces: 'c1', title: 'Tea' }, card)).toContain('an Account that is not in the books');
  });

  it('is refused when its lines are those of the card in another order', () => {
    const same = [
      { account: 'a1', side: 'credit' as const, amount: 9000 as Money },
      { account: 'a2', side: 'debit' as const, amount: 9000 as Money },
    ];
    const card = { lines: [
      { account: FOOD, side: 'debit' as const, amount: 9000 as Money },
      { account: CASH, side: 'credit' as const, amount: 9000 as Money },
    ] };

    expect(reasonOf({ replaces: 'c1', lines: same }, card)).toContain('changes nothing');
  });

  it.each<[string, Partial<ModelEntry>, Partial<AliasedCard>, string]>([
    ['a Title too long', { memo: '' }, { title: 'x'.repeat(41) }, 'give a shorter title'],
    ['a memo too long', { title: 'Tea' }, { memo: 'x'.repeat(201) }, 'give a shorter memo'],
    ['an Account no longer active on the new day', { day: '2026-03-10' }, { lines: [
      { account: FOOD, side: 'debit', amount: 1 as Money },
      { account: JAR, side: 'credit', amount: 1 as Money },
    ] }, 'Give all the lines'],
    ['an Account not in the books', { title: 'Tea' }, { lines: [
      { account: FOOD, side: 'debit', amount: 1 as Money },
      { account: GONE, side: 'credit', amount: 1 as Money },
    ] }, 'Give all the lines'],
    ['lines that do not balance', { title: 'Tea' }, { lines: [
      { account: FOOD, side: 'debit', amount: 2 as Money },
      { account: CASH, side: 'credit', amount: 1 as Money },
    ] }, 'Give all the lines'],
    ['a day on which a given Account is not active', { lines: lines(1) }, { day: '2025-12-31' }, 'give a day'],
  ])('says what to give when the card fills %s', (_, given, card, advice) => {
    const reason = reasonOf({ replaces: 'c1', ...given }, card);

    expect(reason).toContain(advice);
    expect(reason).toContain('card "c1"');
    for (const hidden of [FOOD, CASH, JAR, GONE, 'Jar']) {
      expect(reason).not.toContain(hidden);
    }
  });
});
