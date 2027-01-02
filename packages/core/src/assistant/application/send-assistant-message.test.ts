import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ASSISTANT_CATALOG_ID,
  ASSISTANT_LIMITS,
  assistantConversationSchema,
  domainError,
  err,
  ok,
  type AccountId,
  type AssistantConversationInput,
  type AssistantReply,
  type ConversationTurn,
  type EntryId,
  type Money,
  type UserId,
} from '@repo/contracts';
import { inMemoryAccounts } from '../../accounts/application/in-memory-accounts';
import { type Account } from '../../accounts/domain/account';
import { SIGNED_OUT, type AuthContext } from '../../auth/domain/auth-context';
import { type User } from '../../auth/domain/user';
import { MEMO_MAX_LENGTH, TITLE_MAX_LENGTH } from '../../entries/domain/entry';
import { inMemoryEntries } from '../../entries/application/in-memory-entries';
import { createPostEntry } from '../../entries/application/post-entry';
import { type ModelRequest, type RefusedAnswer, type RefusedTry } from '../domain/model-request';
import { type AssistantModel } from '../ports/assistant-model';
import { type AssistantUsage, type Counted } from '../ports/assistant-usage';
import { createSendAssistantMessage, type SendAssistantMessageDependencies } from './send-assistant-message';

const ADA_ID = '01920000-0000-7000-8000-0000000000a1' as UserId;
const ADA: AuthContext = { userId: ADA_ID };

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const FOOD = '01920000-0000-7000-8000-00000000c002' as AccountId;
const BANK = '01920000-0000-7000-8000-00000000c003' as AccountId;
const CARD = '01920000-0000-7000-8000-00000000c004' as AccountId;
const COIN = '01920000-0000-7000-8000-00000000c005' as AccountId;
const LATER = '01920000-0000-7000-8000-00000000c006' as AccountId;

const TODAY = '2026-03-10';

const account = (id: AccountId, accountType: Account['accountType'], name: string, more: Partial<Account> = {}): Account => ({
  id,
  accountType,
  groupId: null,
  name,
  description: null,
  position: 0,
  activeFrom: '2026-01-01',
  activeUntil: null,
  fixed: false,
  ...more,
});

const CHART: readonly Account[] = [
  account(CASH, 'asset', 'Cash', { description: 'Notes and coins' }),
  account(BANK, 'asset', 'Bank'),
  account(CARD, 'liability', 'Card'),
  account(COIN, 'asset', 'Old jar', { activeUntil: '2026-03-09' }),
  account(LATER, 'asset', 'New jar', { activeFrom: '2026-03-11' }),
  account(FOOD, 'expense', 'Food'),
];

const line = (alias: string, side: 'debit' | 'credit', amount: number) => ({ account: alias, side, amount });

const proposing = (...entries: readonly object[]) => ({
  stop_reason: 'tool_use',
  content: [{ type: 'tool_use', name: 'propose_entries', input: { entries } }],
});

const lunch = (more: object = {}) => ({
  day: TODAY,
  title: 'Lunch',
  memo: 'with Kim',
  lines: [line('a4', 'debit', 9000), line('a1', 'credit', 9000)],
  ...more,
});

const unbalanced = lunch({ lines: [line('a4', 'debit', 9000), line('a1', 'credit', 8000)] });

const showing = (...components: readonly object[]) => ({
  stop_reason: 'tool_use',
  content: [{ type: 'tool_use', name: 'show_screen', input: { components } }],
});

const asking = showing(
  { id: 'root', component: 'Stack', children: ['say', 'pick'] },
  { id: 'say', component: 'Say', text: 'How did you pay?' },
  {
    id: 'pick',
    component: 'AccountChoice',
    label: 'Paid with',
    options: ['a1', 'a2'],
    value: { '@path': '/account' },
    onChoose: { event: { name: 'choose_account', context: { account: { '@path': '/account' } } } },
  },
);

const unreadable = showing({ id: 'root', component: 'Banner' });

const saying = (text: string) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }] });

type Call = { readonly request: ModelRequest; readonly refused: readonly RefusedAnswer[] };

function scripted(...answers: readonly unknown[]): { readonly model: AssistantModel; readonly calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    model: {
      answer: (request, refused) => {
        calls.push({ request, refused: [...refused] });
        return Promise.resolve(ok(answers[Math.min(calls.length, answers.length) - 1]));
      },
    },
  };
}

function inMemoryUsage(sent: readonly Date[] = []): { readonly usage: AssistantUsage; readonly times: Date[] } {
  const times = [...sent];
  return {
    times,
    usage: {
      countMessage: (_userId, { sentAt, since, limit }) => {
        const within = times.filter((time) => time > since).sort((a, b) => b.getTime() - a.getTime());
        const blockingSentAt = within[limit - 1];
        if (blockingSentAt !== undefined) {
          return Promise.resolve(ok<Counted>({ kind: 'full', blockingSentAt }));
        }
        times.push(sentAt);
        return Promise.resolve(ok<Counted>({ kind: 'counted' }));
      },
    },
  };
}

type Books = Partial<Pick<SendAssistantMessageDependencies, 'access' | 'accounts' | 'entries' | 'usage' | 'onRefused'>> & {
  readonly sent?: readonly Date[];
  readonly answers?: readonly unknown[];
  readonly model?: AssistantModel;
  readonly granted?: boolean;
  readonly available?: boolean;
  readonly chart?: readonly Account[];
};

function assistant({
  answers = [saying('Hello.')],
  model,
  granted = true,
  available = true,
  chart = CHART,
  sent,
  ...broken
}: Books = {}) {
  const counting = inMemoryUsage(sent);
  const accounts = inMemoryAccounts();
  accounts.hold(ADA_ID, chart);
  const books = inMemoryEntries();
  const script = scripted(...answers);
  let sequence = 0;
  let surfaces = 0;
  const newEntryId = (): EntryId => `01920000-0000-7000-8000-${String((sequence += 1)).padStart(12, '0')}` as EntryId;
  const now = () => new Date('2026-03-10T12:00:00Z');
  const send = createSendAssistantMessage({
    access: { isGranted: () => Promise.resolve(ok(granted)) },
    available,
    accounts: accounts.accounts,
    entries: books.entries,
    model: model ?? script.model,
    usage: counting.usage,
    newEntryId,
    newSurfaceId: () => `surface-${String((surfaces += 1))}`,
    now,
    ...broken,
  });
  const post = createPostEntry({
    entries: books.entries,
    accounts: accounts.accounts,
    unitOfWork: books.unitOfWork,
    newEntryId,
    now,
  });
  return { send, post, calls: script.calls, books, times: counting.times };
}

const conversation = (...turns: readonly (string | ConversationTurn)[]): AssistantConversationInput => ({
  today: TODAY,
  turns: turns.map((turn) => (typeof turn === 'string' ? { kind: 'said', text: turn } : turn)),
});

const replyTo = async (books: Books, ...turns: readonly (string | ConversationTurn)[]): Promise<AssistantReply> => {
  const reply = await assistant(books).send(ADA, conversation(...turns));
  if (!reply.ok) throw new Error(reply.error.message);
  return reply.value;
};

const requestFor = async (books: Books, ...turns: readonly (string | ConversationTurn)[]): Promise<ModelRequest> => {
  const { send, calls } = assistant(books);
  await send(ADA, conversation(...turns));
  const [first] = calls;
  if (first === undefined) throw new Error('The model was not called.');
  return first.request;
};

const card: Extract<ConversationTurn, { kind: 'proposed' }> = {
  kind: 'proposed',
  requestKey: 'card-taxi',
  state: 'open',
  day: TODAY,
  title: 'Taxi',
  memo: 'home',
  lines: [
    { account: FOOD, side: 'debit', amount: 100 as Money },
    { account: COIN, side: 'credit', amount: 100 as Money },
  ],
};

describe('what the model is sent', () => {
  it('lists the Accounts active on the User\'s day under aliases, with name, description and type', async () => {
    const request = await requestFor({}, 'Lunch');

    expect(request.today).toBe(TODAY);
    expect(request.accounts).toEqual([
      { alias: 'a1', name: 'Cash', description: 'Notes and coins', accountType: 'asset' },
      { alias: 'a2', name: 'Bank', description: null, accountType: 'asset' },
      { alias: 'a3', name: 'Card', description: null, accountType: 'liability' },
      { alias: 'a4', name: 'Food', description: null, accountType: 'expense' },
    ]);
  });

  it('holds the conversation in order, each proposed entry as it stands and by alias', async () => {
    const request = await requestFor({}, 'Taxi 100', { kind: 'answered', text: 'Here.' }, card, card, 'Again');

    const sent = {
      from: 'card',
      day: TODAY,
      title: 'Taxi',
      memo: 'home',
      lines: [
        { account: 'a4', side: 'debit', amount: 100 },
        { account: null, side: 'credit', amount: 100 },
      ],
    };
    expect(request.turns).toEqual([
      { from: 'user', text: 'Taxi 100' },
      { from: 'assistant', text: 'Here.' },
      { ...sent, card: 'c1', state: 'open' },
      { ...sent, card: 'c2', state: 'open' },
      { from: 'user', text: 'Again' },
    ]);
  });

  it('holds no balance, past Entry, id, name of the User or email address, on any call', async () => {
    const user: User = { id: ADA_ID, email: 'ada@example.com', name: 'Ada Lovelace', createdAt: new Date() };
    const stored = inMemoryEntries();
    const entries: SendAssistantMessageDependencies['entries'] = {
      ...stored.entries,
      titledEntries: async (userId, since) => {
        const titled = await stored.entries.titledEntries(userId, since);
        return titled.ok ? ok(titled.value.map((entry) => ({ ...entry, user }))) : titled;
      },
    };
    const { send, post, calls } = assistant({
      entries,
      chart: CHART.map((held) => ({ ...held, user })),
      answers: [proposing(unbalanced), proposing(lunch({ day: '2025-12-31' })), proposing(lunch())],
    });
    await post(ADA, {
      entryDate: '2026-03-01',
      title: 'Secret dinner',
      memo: 'a memo of the past',
      lines: [
        { account: FOOD, side: 'debit', amount: 123456 as Money },
        { account: CASH, side: 'credit', amount: 123456 as Money },
      ],
    });
    await stored.entries.save(ADA_ID, {
      id: '01920000-0000-7000-8000-00000000e001' as EntryId,
      entryDate: '2026-03-01',
      title: 'Secret supper',
      memo: 'another memo of the past',
      lines: [],
      total: 654321 as Money,
      createdAt: new Date('2026-03-01T00:00:00Z'),
      enteredAt: new Date('2026-03-01T00:00:00Z'),
    });

    await send(ADA, conversation('Lunch with Secret supper'));

    expect(calls).toHaveLength(3);
    const sent = JSON.stringify(calls);
    expect(sent).toContain('Secret supper');
    for (const secret of [user.email, user.name, 'Secret dinner', 'a memo of the past', 'memo of the past', '123456', '654321', '2026-03-01', ADA_ID, CASH, FOOD]) {
      expect(sent).not.toContain(secret);
    }
  });

  it('adds the Suggested accounts of a Title the latest message contains', async () => {
    const { send, post, calls } = assistant({});
    const posted = (title: string, debit: AccountId, credit: AccountId) =>
      post(ADA, {
        entryDate: '2026-03-01',
        title,
        memo: '',
        lines: [
          { account: debit, side: 'debit', amount: 1 as Money },
          { account: credit, side: 'credit', amount: 1 as Money },
        ],
      });
    await posted('Starbucks', FOOD, CARD);
    await posted('Starbucks', FOOD, CARD);
    await posted('Starbucks', FOOD, CASH);
    await posted('Starbucks', FOOD, BANK);
    await posted('Starbucks', CASH, FOOD);
    await posted('Taxi', BANK, CASH);

    await send(ADA, conversation('Taxi', 'coffee at STARBUCKS today'));

    const [suggested, ...others] = calls[0]?.request.suggested ?? [];
    expect(others).toEqual([]);
    expect(suggested?.title).toBe('Starbucks');
    expect(suggested?.debit).toEqual(['a4', 'a1']);
    expect(suggested?.credit).toHaveLength(3);
    expect(suggested?.credit[0]).toBe('a3');
  });

  it('suggests no Account that is not active on the day', async () => {
    const { send, post, calls } = assistant({});
    await post(ADA, {
      entryDate: '2026-03-01',
      title: 'Jar',
      memo: '',
      lines: [
        { account: FOOD, side: 'debit', amount: 1 as Money },
        { account: COIN, side: 'credit', amount: 1 as Money },
      ],
    });

    await send(ADA, conversation('Jar 5'));

    expect(calls[0]?.request.suggested).toEqual([{ title: 'Jar', debit: ['a4'], credit: [] }]);
  });
});

describe('a correction of a card', () => {
  const open: ConversationTurn = {
    ...card,
    lines: [
      { account: FOOD, side: 'debit', amount: 100 as Money },
      { account: BANK, side: 'credit', amount: 100 as Money },
    ],
  };

  it('comes back filled from the card as it stands, after one that changes nothing is refused', async () => {
    const { send, calls } = assistant({
      answers: [proposing({ replaces: 'c1' }), proposing({ replaces: 'c1', title: 'Cab' })],
    });

    const reply = await send(ADA, conversation('Taxi 100', open, 'Call it Cab'));

    expect(calls[1]?.refused[0]?.reason).toContain('changes nothing');
    expect(reply).toMatchObject({
      ok: true,
      value: {
        outcome: 'answered',
        proposals: [
          {
            requestKey: 'card-taxi',
            day: TODAY,
            title: 'Cab',
            memo: 'home',
            lines: [
              { account: FOOD, accountName: 'Food', side: 'debit', amount: 100 },
              { account: BANK, accountName: 'Bank', side: 'credit', amount: 100 },
            ],
          },
        ],
      },
    });
  });
});

describe('the answer a User gets', () => {
  it('gives the words and each proposed entry, with the Accounts its aliases stand for', async () => {
    const answer = {
      stop_reason: 'tool_use',
      content: [
        { type: 'text', text: 'Here they are.' },
        ...proposing(lunch({ title: '  Lunch ', memo: ' with Kim ' })).content,
        ...proposing(lunch({ title: 'Dinner' })).content,
      ],
    };

    const reply = await replyTo({ answers: [answer] }, 'Lunch');

    const lines = [
      { account: FOOD, accountName: 'Food', side: 'debit', amount: 9000 },
      { account: CASH, accountName: 'Cash', side: 'credit', amount: 9000 },
    ];
    expect(reply).toEqual({
      screen: null,
      outcome: 'answered',
      text: 'Here they are.',
      proposals: [
        { day: TODAY, title: 'Lunch', memo: 'with Kim', lines, requestKey: expect.any(String) as string },
        { day: TODAY, title: 'Dinner', memo: 'with Kim', lines, requestKey: expect.any(String) as string },
      ],
    });
  });

  it('gives each proposed entry a Request key of its own', async () => {
    const reply = await replyTo({ answers: [proposing(lunch(), lunch())] }, 'Lunch twice');

    const keys = reply.outcome === 'answered' ? reply.proposals.map((proposal) => proposal.requestKey) : [];
    expect(new Set(keys).size).toBe(2);
  });

  it('keeps the words on either side of a proposal one line apart', async () => {
    const [before] = saying('Here.').content;
    const [after] = saying('Anything else?').content;
    const answer = { stop_reason: 'tool_use', content: [before, ...proposing(lunch()).content, after] };

    expect(await replyTo({ answers: [answer] }, 'Lunch')).toMatchObject({ text: 'Here.\nAnything else?' });
  });

  it('gives words alone when nothing is proposed', async () => {
    const answer = { stop_reason: 'end_turn', content: [{ type: 'text', text: 'How much?' }, { type: 'text', text: 'And when?' }] };

    expect(await replyTo({ answers: [answer] }, 'Lunch')).toEqual({
      screen: null,
      outcome: 'answered',
      text: 'How much?\nAnd when?',
      proposals: [],
    });
  });

  it('puts nothing in the books', async () => {
    const { send, books } = assistant({ answers: [proposing(lunch())] });

    await send(ADA, conversation('Lunch'));

    expect(books.rows).toEqual([]);
  });

  it.each([
    ['names an alias of no Account', lunch({ lines: [line('a9', 'debit', 1), line('a1', 'credit', 1)] }), 'a9'],
    ['names an Account by its id', lunch({ lines: [line(FOOD, 'debit', 1), line('a1', 'credit', 1)] }), FOOD],
    ['does not balance', unbalanced, 'differ'],
    ['has an Account not active on its day', lunch({ day: '2025-12-31' }), 'not active'],
  ])('sends a proposal that %s back to the model with the reason', async (_, entry, reason) => {
    const { send, calls } = assistant({ answers: [proposing(entry), proposing(lunch())] });

    const reply = await send(ADA, conversation('Lunch'));

    expect(reply.ok && reply.value.outcome).toBe('answered');
    expect(calls).toHaveLength(2);
    expect(calls[1]?.refused.map((refusal) => refusal.answer)).toEqual([proposing(entry)]);
    expect(calls[1]?.refused[0]?.reason).toContain(reason);
  });

  it('refuses the whole answer when one of its entries is refused', async () => {
    const reply = await replyTo({ answers: [proposing(lunch(), unbalanced)] }, 'Lunch');

    expect(reply).toEqual({ outcome: 'failed' });
  });

  it('shows the answer that is right on the fourth call', async () => {
    const bad = proposing(unbalanced);
    const { send, calls } = assistant({ answers: [bad, bad, bad, proposing(lunch())] });

    const reply = await send(ADA, conversation('Lunch'));

    expect(reply.ok && reply.value.outcome).toBe('answered');
    expect(calls).toHaveLength(4);
    expect(calls[3]?.refused).toHaveLength(3);
  });

  it('fails after 4 calls for a message', async () => {
    const { send, calls } = assistant({ answers: [proposing(unbalanced)] });

    expect(await send(ADA, conversation('Lunch'))).toEqual(ok({ outcome: 'failed' }));
    expect(calls).toHaveLength(4);
  });

  it.each([
    ['cut off', { ...proposing(lunch()), stop_reason: 'max_tokens' }],
    ['refused', { ...proposing(lunch()), stop_reason: 'refusal' }],
    ['off its schema', { stop_reason: 'tool_use', content: [...proposing(lunch()).content, { type: 'tool_use', name: 'post', input: {} }] }],
  ])('fails on an answer that was %s, using none of its tool calls', async (_, answer) => {
    const { send, calls } = assistant({ answers: [answer, proposing(lunch())] });

    expect(await send(ADA, conversation('Lunch'))).toEqual(ok({ outcome: 'failed' }));
    expect(calls).toHaveLength(1);
  });

  it.each([
    ['nothing but empty words', saying('')],
    ['nothing but blank words', saying(' \n ')],
  ])('fails on an answer of %s', async (_, answer) => {
    expect(await replyTo({ answers: [answer] }, 'Lunch')).toEqual({ outcome: 'failed' });
  });

  it('gives words as long as a conversation holds, without the blanks around them', async () => {
    const words = 'x'.repeat(ASSISTANT_LIMITS.text);

    expect(await replyTo({ answers: [saying(`  ${words} `)] }, 'Lunch')).toMatchObject({ text: words });
  });

  const lunches = (count: number) => Array.from({ length: count }, () => lunch());

  const split = (count: number) =>
    lunch({
      lines: [
        ...Array.from({ length: count - 1 }, () => line('a4', 'debit', 1)),
        line('a1', 'credit', count - 1),
      ],
    });

  it('gives as many entries, and lines of an entry, as an answer holds', async () => {
    const many = proposing(...lunches(ASSISTANT_LIMITS.entries - 1), split(ASSISTANT_LIMITS.lines));

    expect(await replyTo({ answers: [many] }, 'Lunch')).toMatchObject({ outcome: 'answered' });
  });

  it.each([
    ['more words than an answer holds', saying('x'.repeat(ASSISTANT_LIMITS.text + 1)), '5000 characters'],
    ['more entries than an answer holds', proposing(...lunches(ASSISTANT_LIMITS.entries + 1)), 'another message'],
    ['an entry of more lines than one holds', proposing(split(ASSISTANT_LIMITS.lines + 1)), 'in Entries'],
  ])('sends an answer of %s back to the model, then says it is too large', async (_, answer, reason) => {
    const { send, calls } = assistant({ answers: [answer] });

    expect(await send(ADA, conversation('Lunch'))).toEqual(ok({ outcome: 'too_large' }));
    expect(calls).toHaveLength(4);
    expect(calls[1]?.refused[0]?.reason).toContain(reason);
  });

  it('shows the answer the model makes small enough', async () => {
    const answers = [proposing(split(ASSISTANT_LIMITS.lines + 1)), proposing(lunch())];

    expect(await replyTo({ answers }, 'Lunch')).toMatchObject({ outcome: 'answered' });
  });

  it('takes back in the conversation the longest Title and memo the books take', async () => {
    const longest = lunch({ title: '\u{20BB7}'.repeat(TITLE_MAX_LENGTH), memo: '\u{20BB7}'.repeat(MEMO_MAX_LENGTH) });
    const reply = await replyTo({ answers: [proposing(longest)] }, 'Lunch');
    const [proposed] = reply.outcome === 'answered' ? reply.proposals : [];

    const sentBack = assistantConversationSchema.safeParse({
      today: TODAY,
      turns: [
        {
          kind: 'proposed',
          requestKey: proposed?.requestKey,
          state: 'open',
          day: proposed?.day,
          title: proposed?.title,
          memo: proposed?.memo,
          lines: proposed?.lines.map(({ account, side, amount }) => ({ account, side, amount })),
        },
        { kind: 'said', text: 'Thanks' },
      ],
    });

    expect(sentBack.success).toBe(true);
  });

  it('fails when the model cannot be reached', async () => {
    const model: AssistantModel = { answer: () => Promise.resolve(err(domainError('DEPENDENCY_UNAVAILABLE', 'down'))) };

    expect(await replyTo({ model }, 'Lunch')).toEqual({ outcome: 'failed' });
  });
});

describe('a proposal that replaces a card', () => {
  const second = { ...card, requestKey: 'card-second' };

  it('takes over the Request key of the card the model names, so that posting it cannot post a second Entry', async () => {
    const reply = await replyTo({ answers: [proposing(lunch({ replaces: 'c2' }), lunch())] }, 'Taxi 100', card, 'And again', second, 'Make it 10,000');

    const [replacement, other] = reply.outcome === 'answered' ? reply.proposals.map((proposal) => proposal.requestKey) : [];
    expect(replacement).toBe('card-second');
    expect(other).not.toBe('card-second');
    expect(other).not.toBe(card.requestKey);
  });

  it('is sent the state of each card', async () => {
    const request = await requestFor({}, { ...card, state: 'posted' }, { ...second, state: 'replaced' }, 'Again');

    expect(request.turns.flatMap((turn) => (turn.from === 'card' ? [[turn.card, turn.state]] : []))).toEqual([
      ['c1', 'posted'],
      ['c2', 'replaced'],
    ]);
  });

  it.each([
    ['a posted card', 'posted', 'c1'],
    ['a replaced card', 'replaced', 'c1'],
    ['no card of the conversation', 'open', 'c2'],
  ] as const)('is refused when it names %s', async (_, state, replaces) => {
    const { send, calls } = assistant({ answers: [proposing(lunch({ replaces }))] });

    const reply = await send(ADA, conversation({ ...card, state }, 'Make it 10,000'));

    expect(reply).toEqual(ok({ outcome: 'failed' }));
    expect(calls[1]?.refused[0]?.reason).toContain(`"${replaces}"`);
    expect(calls[1]?.refused[0]?.reason).toContain('Entries');
  });

  it('is refused when two entries take the place of one card', async () => {
    const twice = proposing(lunch({ replaces: 'c1' }), lunch({ replaces: 'c1' }));
    const { send, calls } = assistant({ answers: [twice, proposing(lunch({ replaces: 'c1' }))] });

    const reply = await send(ADA, conversation(card, 'Make it 10,000'));

    expect(reply.ok && reply.value.outcome).toBe('answered');
    expect(calls[1]?.refused[0]?.reason).toContain('one new entry');
  });
});

describe('a screen in an answer', () => {
  const offered = [
    { account: CASH, accountName: 'Cash' },
    { account: BANK, accountName: 'Bank' },
  ];

  it('is given as a surface, with the Accounts its aliases stand for, beside what is proposed', async () => {
    const answer = { stop_reason: 'tool_use', content: [...proposing(lunch()).content, ...asking.content] };

    const reply = await replyTo({ answers: [answer] }, 'Lunch');

    expect(reply).toMatchObject({
      outcome: 'answered',
      text: '',
      proposals: [{ title: 'Lunch' }],
      screen: {
        version: '1.0',
        createSurface: {
          surfaceId: 'surface-1',
          catalogId: ASSISTANT_CATALOG_ID,
          components: [{ id: 'root' }, { id: 'say' }, { id: 'pick', options: offered }],
        },
      },
    });
  });

  it('is a surface of its own each time', async () => {
    const { send } = assistant({ answers: [asking] });
    const surfaceId = async () => {
      const reply = await send(ADA, conversation('Lunch'));
      return reply.ok && reply.value.outcome === 'answered' ? reply.value.screen?.createSurface.surfaceId : undefined;
    };

    expect([await surfaceId(), await surfaceId()]).toEqual(['surface-1', 'surface-2']);
  });

  it.each([
    ['components', showing(...Array.from({ length: ASSISTANT_LIMITS.components + 1 }, () => ({ id: 'root' })))],
    ['characters', showing({ id: 'root', component: 'Say', text: 'x'.repeat(ASSISTANT_LIMITS.text + 1) })],
  ])('fails, rather than being too large, when it holds too many %s', async (_, answer) => {
    expect(await replyTo({ answers: [answer] }, 'Lunch')).toEqual({ outcome: 'failed' });
  });

  it('is an answer by itself', async () => {
    expect(await replyTo({ answers: [asking] }, 'Lunch')).toMatchObject({ outcome: 'answered', proposals: [] });
  });

  it('is absent from an answer in words', async () => {
    expect(await replyTo({ answers: [saying('Hi.')] }, 'Lunch')).toMatchObject({ screen: null });
  });

  it('goes back to the model with the reason when it is refused', async () => {
    const { send, calls } = assistant({ answers: [unreadable, asking] });

    const reply = await send(ADA, conversation('Lunch'));

    expect(reply.ok && reply.value.outcome).toBe('answered');
    expect(calls[1]?.refused.map((refusal) => refusal.answer)).toEqual([unreadable]);
    expect(calls[1]?.refused[0]?.reason).toContain('component');
  });

  it('takes the whole answer with it, and fails after 4 calls', async () => {
    const answer = { stop_reason: 'tool_use', content: [...proposing(lunch()).content, ...unreadable.content] };
    const { send, calls } = assistant({ answers: [answer] });

    expect(await send(ADA, conversation('Lunch'))).toEqual(ok({ outcome: 'failed' }));
    expect(calls).toHaveLength(4);
  });

  it('is refused when a second one comes with it', async () => {
    const answer = { stop_reason: 'tool_use', content: [...asking.content, ...asking.content] };
    const { send, calls } = assistant({ answers: [answer, asking] });

    await send(ADA, conversation('Lunch'));

    expect(calls[1]?.refused[0]?.reason).toContain('one screen');
  });

  it('is part of the conversation the model is sent afterwards, by alias', async () => {
    const request = await requestFor(
      {},
      'Lunch',
      { kind: 'shown', text: 'How did you pay?', accounts: [CASH, COIN], pages: ['settings'] },
      'Cash',
    );

    expect(request.turns[1]).toEqual({
      from: 'screen',
      text: 'How did you pay?',
      accounts: ['a1', null],
      pages: ['settings'],
    });
  });
});

describe('a refused try', () => {
  const reported = async (...answers: readonly unknown[]) => {
    const tries: RefusedTry[] = [];
    const reply = await replyTo({ answers, onRefused: (tried) => tries.push(tried) }, 'Lunch');
    return { reply, tries };
  };

  it('is reported with what the model answered and why, the last one included', async () => {
    const { reply, tries } = await reported(proposing(unbalanced), unreadable);

    expect(reply).toEqual({ outcome: 'failed' });
    expect(tries.map((tried) => tried.answer)).toEqual([proposing(unbalanced), unreadable, unreadable, unreadable]);
    expect(tries[0]?.reason).not.toBe(tries[1]?.reason);
    expect(tries[3]?.reason).toContain('component');
  });

  it.each<[string, object, string]>([
    ['was cut off', { ...proposing(lunch()), stop_reason: 'max_tokens' }, 'stop_reason'],
    ['does not match its schema', proposing({ title: 'Lunch' }), 'content.0.input.entries.0.day'],
  ])('is reported for an answer that %s', async (_, answer, where) => {
    const { tries } = await reported(answer);

    expect(tries).toEqual([{ answer, reason: expect.stringContaining(where) as string }]);
  });

  it('names every fault of an answer that does not match its schema, each apart', async () => {
    const { tries } = await reported(proposing({ title: 'Lunch' }));

    expect(tries[0]?.reason).toMatch(/entries\.0\.day: [^;]+; content\.0\.input\.entries\.0\.memo: /);
  });

  it('names the fault of a correction as one of a correction', async () => {
    const { tries } = await reported(proposing({ replaces: 'c1', title: 3 }));

    expect(tries[0]?.reason).toMatch(/^content\.0\.input\.entries\.0\.title: [^;]+$/);
  });

  it('is not reported for an answer the app takes', async () => {
    expect((await reported(proposing(lunch()))).tries).toEqual([]);
  });
});

describe('who is answered', () => {
  const failure = err(domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.'));
  const failing = () => Promise.resolve(failure);

  it.each([
    ['access', { access: { isGranted: failing } }],
    ['the Chart of accounts', { accounts: { ...inMemoryAccounts().accounts, readChart: failing } }],
    ['the past Entries', { entries: { ...inMemoryEntries().entries, titledEntries: failing } }],
  ])('passes on the failure, calling no model, when %s cannot be read', async (_, broken) => {
    const { send, calls } = assistant(broken);

    expect(await send(ADA, conversation('Lunch'))).toEqual(failure);
    expect(calls).toEqual([]);
  });

  it.each([
    ['no access', { granted: false }, 'no_access'],
    ['the Assistant off', { available: false }, 'unavailable'],
  ] as const)('calls no model for a User with %s', async (_, books, outcome) => {
    const { send, calls } = assistant(books);

    expect(await send(ADA, conversation('Lunch'))).toEqual(ok({ outcome }));
    expect(calls).toEqual([]);
  });

  it('refuses a signed-out request without calling the model', async () => {
    const { send, calls } = assistant({});

    const reply = await send(SIGNED_OUT, conversation('Lunch'));

    expect(reply.ok ? reply.value : reply.error.code).toBe('UNAUTHENTICATED');
    expect(calls).toEqual([]);
  });
});

describe('the limits of a message', () => {
  const NOON = Date.parse('2026-03-10T12:00:00Z');
  const HOUR = 3_600_000;
  const earlier = (count: number, ago = HOUR): readonly Date[] =>
    Array.from({ length: count }, () => new Date(NOON - ago));
  const said = (count: number): readonly string[] => Array.from({ length: count }, () => 'Hello');

  it('counts a message before the model is asked', async () => {
    const counted: number[] = [];
    const books = inMemoryUsage();
    const model: AssistantModel = {
      answer: () => {
        counted.push(books.times.length);
        return Promise.resolve(ok(saying('Hello.')));
      },
    };

    await replyTo({ model, usage: books.usage }, 'Lunch');

    expect(counted).toEqual([1]);
    expect(books.times).toEqual([new Date(NOON)]);
  });

  it('counts once a message the model answers on a later call', async () => {
    const { send, calls, times } = assistant({ answers: [proposing(unbalanced), proposing(lunch())] });

    await send(ADA, conversation('Lunch'));

    expect(calls).toHaveLength(2);
    expect(times).toHaveLength(1);
  });

  it('does not give back the count of a failed answer', async () => {
    const { send, times } = assistant({ answers: [saying('')] });

    await send(ADA, conversation('Lunch'));

    expect(times).toHaveLength(1);
  });

  it('answers the 50th message in 24 hours, and not the 51st', async () => {
    const { send, calls } = assistant({ sent: earlier(ASSISTANT_LIMITS.dailyMessages - 1) });

    expect(await send(ADA, conversation('Lunch'))).toMatchObject(ok({ outcome: 'answered' }));
    expect(await send(ADA, conversation('Lunch'))).toEqual(
      ok({ outcome: 'daily_limit', resumesAt: '2026-03-11T11:00:00.000Z' }),
    );
    expect(calls).toHaveLength(1);
  });

  it('names the first whole minute at which another message is counted', async () => {
    const sent = earlier(ASSISTANT_LIMITS.dailyMessages, HOUR - 1);

    expect(await replyTo({ sent }, 'Lunch')).toEqual({ outcome: 'daily_limit', resumesAt: '2026-03-11T11:01:00.000Z' });
  });

  it('counts no message older than 24 hours', async () => {
    const sent = earlier(ASSISTANT_LIMITS.dailyMessages, 24 * HOUR);

    expect(await replyTo({ sent }, 'Lunch')).toMatchObject({ outcome: 'answered' });
  });

  it('counts a message not yet 24 hours old', async () => {
    const sent = earlier(ASSISTANT_LIMITS.dailyMessages, 24 * HOUR - 1);

    expect(await replyTo({ sent }, 'Lunch')).toMatchObject({ outcome: 'daily_limit' });
  });

  it('calls no model for a User whose access went before the message was counted', async () => {
    const { send, calls } = assistant({
      usage: { countMessage: () => Promise.resolve(ok<Counted>({ kind: 'no_access' })) },
    });

    expect(await send(ADA, conversation('Lunch'))).toEqual(ok({ outcome: 'no_access' }));
    expect(calls).toEqual([]);
  });

  it('refuses the message, calling no model, when it cannot be counted', async () => {
    const failure = err(domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.'));
    const { send, calls } = assistant({ usage: { countMessage: () => Promise.resolve(failure) } });

    expect(await send(ADA, conversation('Lunch'))).toEqual(failure);
    expect(calls).toEqual([]);
  });

  it('answers a message of 2,000 characters in a conversation of 30 messages', async () => {
    const turns = [
      ...said(ASSISTANT_LIMITS.messages - 1),
      { kind: 'answered', text: 'Hello.' },
      'x'.repeat(ASSISTANT_LIMITS.message),
    ] as const;

    expect(await replyTo({}, ...turns)).toMatchObject({ outcome: 'answered' });
  });

  it.each([
    ['a longer message', ['x'.repeat(ASSISTANT_LIMITS.message + 1)], 'message_too_long'],
    ['a longer message earlier in the conversation', ['x'.repeat(ASSISTANT_LIMITS.message + 1), 'Lunch'], 'message_too_long'],
    ['a 31st message', said(ASSISTANT_LIMITS.messages + 1), 'conversation_full'],
  ] as const)('neither counts %s nor calls the model for it', async (_, turns, outcome) => {
    const { send, calls, times } = assistant();

    expect(await send(ADA, conversation(...turns))).toEqual(ok({ outcome }));
    expect(calls).toEqual([]);
    expect(times).toEqual([]);
  });

  describe('in time', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const unanswering = () => {
      const signals: AbortSignal[] = [];
      const model: AssistantModel = {
        answer: (_request, _refused, signal) => {
          signals.push(signal);
          return new Promise(() => undefined);
        },
      };
      return { model, signals };
    };

    it('fails a message not answered in 60 seconds, and stops the model call', async () => {
      vi.useFakeTimers();
      const { model, signals } = unanswering();
      let reply: unknown;

      void assistant({ model })
        .send(ADA, conversation('Lunch'))
        .then((result) => {
          reply = result;
        });
      await vi.advanceTimersByTimeAsync(59_999);
      expect(reply).toBeUndefined();
      expect(signals[0]?.aborted).toBe(false);
      await vi.advanceTimersByTimeAsync(1);

      expect(reply).toEqual(ok({ outcome: 'failed' }));
      expect(signals[0]?.aborted).toBe(true);
    });

    it('asks the model no more once the 60 seconds are over', async () => {
      vi.useFakeTimers();
      let calls = 0;
      const model: AssistantModel = {
        answer: () => {
          calls += 1;
          return new Promise((resolve) => {
            setTimeout(() => {
              resolve(ok(proposing(unbalanced)));
            }, 40_000);
          });
        },
      };

      const reply = assistant({ model }).send(ADA, conversation('Lunch'));
      await vi.advanceTimersByTimeAsync(200_000);

      expect(await reply).toEqual(ok({ outcome: 'failed' }));
      expect(calls).toBe(2);
    });

    const held = <T,>(value: T) => {
      let release: () => void = () => undefined;
      const released = new Promise<T>((resolve) => {
        release = () => {
          resolve(value);
        };
      });
      return {
        read: () => released,
        release: () => {
          release();
        },
      };
    };

    const chart = () => inMemoryAccounts().accounts;
    const books = () => inMemoryEntries().entries;

    it.each([
      ['access', (slow: () => Promise<never>): Books => ({ access: { isGranted: slow } })],
      ['the Chart of accounts', (slow: () => Promise<never>): Books => ({ accounts: { ...chart(), readChart: slow } })],
      ['the past Entries', (slow: () => Promise<never>): Books => ({ entries: { ...books(), titledEntries: slow } })],
      ['the count', (slow: () => Promise<never>): Books => ({ usage: { countMessage: slow } })],
    ])('fails a message when %s is not read in 60 seconds', async (_, broken) => {
      vi.useFakeTimers();
      const { send, calls } = assistant(broken(() => new Promise<never>(() => undefined)));

      const reply = send(ADA, conversation('Lunch'));
      await vi.advanceTimersByTimeAsync(60_000);

      expect(await reply).toEqual(ok({ outcome: 'failed' }));
      expect(calls).toEqual([]);
    });

    it('counts the time the reads take within the 60 seconds of the message', async () => {
      vi.useFakeTimers();
      const slow = held(ok(true));
      const { model } = unanswering();
      let reply: unknown;

      void assistant({ model, access: { isGranted: slow.read } })
        .send(ADA, conversation('Lunch'))
        .then((result) => {
          reply = result;
        });
      await vi.advanceTimersByTimeAsync(40_000);
      slow.release();
      await vi.advanceTimersByTimeAsync(20_000);

      expect(reply).toEqual(ok({ outcome: 'failed' }));
    });

    it('neither counts a message nor calls the model once its reads come too late', async () => {
      vi.useFakeTimers();
      const slow = held(ok(true));
      const { send, calls, times } = assistant({ access: { isGranted: slow.read } });

      const reply = send(ADA, conversation('Lunch'));
      await vi.advanceTimersByTimeAsync(60_000);
      slow.release();
      await vi.advanceTimersByTimeAsync(0);

      expect(await reply).toEqual(ok({ outcome: 'failed' }));
      expect(times).toEqual([]);
      expect(calls).toEqual([]);
    });

    it('calls no model once the count comes too late', async () => {
      vi.useFakeTimers();
      const slow = held(ok<Counted>({ kind: 'counted' }));
      const { send, calls } = assistant({ usage: { countMessage: slow.read } });

      const reply = send(ADA, conversation('Lunch'));
      await vi.advanceTimersByTimeAsync(60_000);
      slow.release();
      await vi.advanceTimersByTimeAsync(0);

      expect(await reply).toEqual(ok({ outcome: 'failed' }));
      expect(calls).toEqual([]);
    });

    it('leaves no timer behind once a message is answered', async () => {
      vi.useFakeTimers();

      await assistant().send(ADA, conversation('Lunch'));

      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
