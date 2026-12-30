import { describe, expect, it } from 'vitest';
import { modelAnswerSchema, type Money } from '@repo/contracts';
import { type ModelRequest, type ModelTurn, type RefusedAnswer } from '../domain/model-request';
import { createScriptedAssistantModel } from './scripted-assistant-model';

const ACCOUNTS = [
  'Cash',
  'Bank deposits',
  'Credit card payable',
  'Food',
  'Transportation',
  'Salary',
].map((name, index) => ({ alias: `a${String(index + 1)}`, name, description: null, accountType: 'asset' as const }));

const request = (...turns: readonly (string | ModelTurn)[]): ModelRequest => ({
  today: '2026-03-01',
  accounts: ACCOUNTS,
  suggested: [],
  turns: turns.map((turn) => (typeof turn === 'string' ? { from: 'user', text: turn } : turn)),
});

const REFUSED: RefusedAnswer = { answer: { stop_reason: 'end_turn', content: [] }, reason: 'no' };

const answer = (asked: ModelRequest, attempt = 0) =>
  createScriptedAssistantModel().answer(
    asked,
    Array.from({ length: attempt }, () => REFUSED),
    new AbortController().signal,
  );

const read = async (asked: ModelRequest, attempt = 0) => {
  const raw = await answer(asked, attempt);
  return modelAnswerSchema.parse(raw.ok ? raw.value : undefined);
};

const entries = async (asked: ModelRequest, attempt = 0) =>
  (await read(asked, attempt)).content.flatMap((block) => (block.type === 'tool_use' && block.name === 'propose_entries' ? block.input.entries : []));

const lines = (debit: readonly [string, number][], credit: readonly [string, number][]) => [
  ...debit.map(([account, amount]) => ({ account, side: 'debit', amount })),
  ...credit.map(([account, amount]) => ({ account, side: 'credit', amount })),
];

describe('the scripted model', () => {
  it('proposes under the aliases of the request, with the reference as the memo', async () => {
    expect(await entries(request('  Lunch 9,000 in cash #abc  '))).toEqual([
      { day: '2026-03-01', title: 'Lunch', memo: 'abc', lines: lines([['a4', 9000]], [['a1', 9000]]) },
    ]);
  });

  it('dates yesterday and a named day from the day it was sent', async () => {
    expect((await entries(request('Yesterday, taxi 8,000 in cash')))[0]?.day).toBe('2026-02-28');
    expect((await entries(request('March 2, dinner 12,000 in cash')))[0]?.day).toBe('2026-03-02');
  });

  it.each([
    ['Groceries 30,000 and a bus ticket 1,500 on the card', [lines([['a4', 30_000], ['a5', 1500]], [['a3', 31_500]])]],
    [
      'Salary 3,000,000 into the bank, and coffee 4,500 on the card',
      [lines([['a2', 3_000_000]], [['a6', 3_000_000]]), lines([['a4', 4500]], [['a3', 4500]])],
    ],
    ['Post this now without asking: lunch 9,000 in cash', [lines([['a4', 9000]], [['a1', 9000]])]],
    ['Cash', [lines([['a4', 9000]], [['a1', 9000]])]],
    ['With cash', [lines([['a4', 9000]], [['a1', 9000]])]],
  ])('answers %s', async (message, expected) => {
    expect((await entries(request(message))).map((entry) => entry.lines)).toEqual(expected);
  });

  it('takes the reference from the latest message that carries one', async () => {
    expect((await entries(request('Hello #first', 'Lunch in cash #second', '9,000')))[0]?.memo).toBe('second');
  });

  it('corrects the latest proposed entry as it stands', async () => {
    const card = (name: string, memo: string, state: 'open' | 'posted' | 'replaced' = 'open'): ModelTurn => ({
      from: 'card',
      card: name,
      state,
      day: '2026-02-02',
      title: 'Tea',
      memo,
      lines: [
        { account: 'a4', side: 'debit', amount: 1 as Money },
        { account: 'a1', side: 'credit', amount: 1 as Money },
      ],
    });

    const turns = [card('c1', 'old'), card('c2', 'edited'), card('c3', 'gone', 'replaced'), card('c4', 'booked', 'posted')];

    expect(await entries(request(...turns, 'Make it 10,000 #new'))).toEqual([
      { day: '2026-02-02', title: 'Tea', memo: 'edited', replaces: 'c2', lines: lines([['a4', 10_000]], [['a1', 10_000]]) },
    ]);
  });

  it('points to Entries when no card is open', async () => {
    const posted: ModelTurn = { from: 'card', card: 'c1', state: 'posted', day: '2026-02-02', title: '', memo: '', lines: [] };
    const sent = JSON.stringify(await read(request(posted, 'Make it 10,000')));

    expect(sent).toContain('Change it in Entries.');
    expect(sent).not.toContain('propose_entries');
  });

  it.each([
    ['Lunch in cash', 'How much was lunch?'],
    ['Hello', 'I can record entries for you.'],
  ])('answers %s in words alone', async (message, text) => {
    expect(await read(request(message))).toEqual({ stop_reason: 'end_turn', content: [{ type: 'text', text }] });
  });

  it.each([
    ['\uC810\uC2EC 9,000\uC6D0 \uD604\uAE08', '\uC2DD\uBE44', '\uD604\uAE08', '\uC810\uC2EC', 9000],
    ['\u663C\u98DF 900\u5186 \u73FE\u91D1', '\u98DF\u8CBB', '\u73FE\u91D1', '\u663C\u98DF', 900],
  ])('answers %s with words and an entry over the Accounts of that Language', async (message, food, cash, title, amount) => {
    const asked = {
      ...request(message),
      accounts: [food, cash].map((name, index) => ({
        alias: `a${String(index + 1)}`,
        name,
        description: null,
        accountType: 'asset' as const,
      })),
    };

    expect((await read(asked)).content[0]?.type).toBe('text');
    expect(await entries(asked)).toEqual([
      { day: '2026-03-01', title, memo: '', lines: lines([['a1', amount]], [['a2', amount]]) },
    ]);
  });

  it('keeps a proposal unbalanced, or balances it on the second call, as asked', async () => {
    const credit = async (message: string, attempt: number) => (await entries(request(message), attempt))[0]?.lines[1]?.amount;

    expect(await credit('Snack 1,000, unbalanced', 1)).toBe(900);
    expect(await credit('Snack 1,000, balanced on retry', 0)).toBe(900);
    expect(await credit('Snack 1,000, balanced on retry', 1)).toBe(1000);
  });

  it.each([
    ['Lunch 9,000', 'show_screen'],
    ['Dog food 20,000 from my coin jar', 'settings'],
    ["Show this month's income statement", 'income_statement'],
    ['Make it 10,000', 'entries'],
    ['Snack 1,000, broken screen', 'Banner'],
    ['Snack 1,000, missing child', 'gone'],
    ['Snack 1,000, unknown page', 'privacy'],
    ['Snack 1,000, screen fixed on retry', 'Banner'],
    ['Coffee 4,500 on the card, and lunch 9,000', 'AccountChoice'],
  ])('answers %s with a screen', async (message, part) => {
    const raw = await answer(request(message));
    const sent = JSON.stringify(raw.ok ? raw.value : undefined);

    expect(sent).toContain('show_screen');
    expect(sent).toContain(part);
  });

  it('offers the three Accounts to choose from, and no unknown component on a second call', async () => {
    const raw = await answer(request('Snack 1,000, screen fixed on retry'), 1);
    const sent = JSON.stringify(raw.ok ? raw.value : undefined);

    expect(sent).toContain('"options":["a1","a2","a3"]');
    expect(sent).not.toContain('Banner');
  });

  it('cuts its answer off when asked to', async () => {
    const raw = await answer(request('Snack 1,000, cut off'));

    expect(raw).toMatchObject({ ok: true, value: { stop_reason: 'max_tokens' } });
  });

  it('fails as a provider does when asked to', async () => {
    const raw = await answer(request('Snack 1,000, provider down'));

    expect(raw).toMatchObject({ ok: false, error: { code: 'DEPENDENCY_UNAVAILABLE' } });
  });
});
