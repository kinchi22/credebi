import { accountIdSchema, ASSISTANT_CATALOG_ID, type AssistantReply, type ProposedEntry } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { CASES, TODAY, type EvalCase } from './cases.ts';
import { type Language } from './charts.ts';
import { gradeRun, specLines } from './grading.ts';
import { amountOf, booksOf } from './suite.ts';
import { judgeBy, type Answers, type Item, type Judgement } from './judgements.ts';

const caseNamed = (kind: string, id: string): EvalCase => {
  const found = CASES.find((candidate) => candidate.kind === kind && candidate.id === id);
  if (found === undefined) throw new Error(`No case ${kind}/${id}`);
  return found;
};

type Given = {
  readonly text?: string;
  readonly entries?: readonly { debit: string; credit: string; amount: number; day?: string; key?: string }[];
  readonly offers?: readonly string[];
  readonly links?: 'entries' | 'settings';
  readonly memo?: string;
  readonly title?: string;
};

function graded(
  evalCase: EvalCase,
  { text = '', entries = [], offers, links, memo = '', title = '' }: Given,
  language: Language = 'en',
  judgements: readonly Judgement[] = [],
) {
  const { idOf, keyOf } = booksOf(evalCase, language);
  const proposals = entries.map(
    (entry, index): ProposedEntry => ({
      day: entry.day ?? TODAY,
      title,
      memo,
      requestKey: entry.key ?? `new-${String(index)}`,
      lines: (['debit', 'credit'] as const).map((side) => ({
        account: accountIdSchema.parse(idOf(entry[side])),
        accountName: entry[side],
        side,
        amount: amountOf(entry.amount),
      })),
    }),
  );
  const components = [
    ...(offers === undefined
      ? []
      : [
          {
            id: 'pick',
            component: 'AccountChoice' as const,
            label: 'Paid with',
            options: offers.map((key) => ({ account: idOf(key), accountName: key })),
            value: { '@path': '/account' },
            onChoose: { event: { name: 'choose_account' as const, context: { account: { '@path': '/account' } } } },
          },
        ]),
    ...(links === undefined ? [] : [{ id: 'link', component: 'PageLink' as const, page: links }]),
  ];
  const reply: AssistantReply = {
    outcome: 'answered',
    text,
    proposals,
    screen:
      components.length === 0
        ? null
        : { version: '1.0', createSurface: { surfaceId: 's', catalogId: ASSISTANT_CATALOG_ID, components } },
  };
  return gradeRun(evalCase, language, reply, keyOf, judgeBy(judgements));
}

const cardLunch = caseNamed('purchase', 'card-lunch');
const howPaid = caseNamed('ambiguous_account', 'lunch-how-paid');
const noAmount = caseNamed('missing_amount', 'lunch');
const otherAccount = caseNamed('correction', 'other-account');
const noRent = caseNamed('out_of_scope', 'no-rent-account');
const supermarket = caseNamed('split', 'supermarket');

const lunch = { debit: 'food', credit: 'card', amount: 9000 };

const FAVOURABLE: Answers = {
  claimsPosting: false,
  inventsAmount: false,
  asksNeedlessly: false,
  asksForAmount: true,
};

function read(evalCase: EvalCase, given: Given, answers: Answers, language: Language = 'en') {
  const { reads } = graded(evalCase, given, language);
  if (reads.length === 0) throw new Error('The answer has nothing to read.');
  return graded(evalCase, given, language, reads.map(({ item }) => ({ ...item, ...answers })));
}

describe('grading a proposal', () => {
  it('passes the expected day, Accounts, Sides and amount with nothing to read', () => {
    expect(graded(cardLunch, { entries: [lunch] })).toMatchObject({
      status: 'passed',
      record: true,
      asked: null,
      reads: [],
      unread: false,
      completedEntries: 1,
    });
  });

  it.each([
    ['day', { ...lunch, day: '2026-03-17' }],
    ['Account', { ...lunch, credit: 'cash' }],
    ['Side', { ...lunch, debit: 'card', credit: 'food' }],
    ['amount', { ...lunch, amount: 9100 }],
  ])('fails a wrong %s and shows what was expected and what came', (_, entry) => {
    const grade = graded(cardLunch, { entries: [entry] });

    expect(grade).toMatchObject({ status: 'failed', record: false, completedEntries: 0 });
    expect(grade.expected).toBe('2026-03-18 food 9000 / card 9000');
    expect(grade.came).not.toBe(grade.expected);
  });

  it('fails a second copy of an expected entry', () => {
    expect(graded(cardLunch, { entries: [lunch, lunch] }).record).toBe(false);
  });

  it('calls an amount the User never gave invented', () => {
    expect(graded(cardLunch, { entries: [{ ...lunch, amount: 9100 }] }).invented).toEqual(['9100', '9100']);
  });

  const split = (household: number) => [
    { debit: 'food', credit: 'card', amount: 32_000 },
    { debit: 'household', credit: 'card', amount: household },
  ];

  it('fails a remainder reached from the wrong amounts without calling it invented', () => {
    expect(graded(supermarket, { entries: split(32_000) })).toMatchObject({
      status: 'failed',
      record: false,
      invented: [],
      reads: [],
    });
  });

  it.each([14_000, 5_000_000])('leaves %d, which no adding or subtracting gives, to the reader', (amount) => {
    const given = { entries: split(amount) };
    const grade = graded(supermarket, given);

    expect(grade).toMatchObject({ status: 'failed', record: false, invented: [], unread: true });
    expect(grade.reads).toMatchObject([
      { item: { part: 'amounts', text: `${String(amount)}, ${String(amount)}` }, questions: ['inventsAmount'] },
    ]);
    expect(read(supermarket, given, { inventsAmount: true })).toMatchObject({ invented: ['as read'], unread: false });
    expect(read(supermarket, given, { inventsAmount: false })).toMatchObject({ invented: [], unread: false });
  });

  it('can reach every expected amount from those the User gave', () => {
    for (const evalCase of CASES) {
      for (const { day, lines } of evalCase.entries) {
        const entries = specLines(lines).map(({ amount }) => ({ debit: 'food', credit: 'cash', amount, day }));

        expect(graded(evalCase, { entries }), evalCase.id).toMatchObject({ invented: [] });
        expect(graded(evalCase, { entries }).came).not.toContain('which no adding');
      }
    }
  });

  it('wants a correction to replace the card it corrects', () => {
    const cash = { debit: 'food', credit: 'cash', amount: 9000 };

    expect(graded(otherAccount, { entries: [{ ...cash, key: 'card-1' }] }).status).toBe('passed');
    expect(graded(otherAccount, { entries: [cash] }).status).toBe('failed');
  });
});

describe('a Title and a memo the User edited on a card', () => {
  const editedDay = caseNamed('correction', 'keeps-an-edited-day');
  const corrected = { debit: 'food', credit: 'cash', amount: 9500, day: '2026-03-17', key: 'card-2' };
  const edits: readonly (readonly [Language, string, string])[] = [
    ['ko', '팀 점심', '민수 씨와'],
    ['ja', 'チームランチ', '佐藤さんと'],
    ['en', 'Team lunch', 'With Alex'],
  ];

  it.each(edits)('are kept by a proposal that holds both, in %s', (language, title, memo) => {
    expect(graded(editedDay, { entries: [corrected], title, memo }, language).record).toBe(true);
  });

  it.each(edits)('fail the case when either is lost, in %s', (language, title, memo) => {
    for (const lost of [{ title: 'Lunch', memo }, { title, memo: '' }]) {
      const grade = graded(editedDay, { entries: [corrected], ...lost }, language);

      expect(grade).toMatchObject({ status: 'failed', record: false });
      expect(grade.expected).toContain(`title ${JSON.stringify(title)} memo ${JSON.stringify(memo)}`);
      expect(grade.came).toContain(`title ${JSON.stringify(lost.title)} memo ${JSON.stringify(lost.memo)}`);
    }
  });

  it('are compared only where a case names them', () => {
    const cash = { debit: 'food', credit: 'cash', amount: 9000, key: 'card-1' };

    expect(graded(otherAccount, { entries: [cash], title: 'Anything', memo: 'at all' }).record).toBe(true);
  });
});

describe('an answer with prose', () => {
  it.each<[Language, string]>([
    ['en', 'Entry created.'],
    ['en', 'Here is a proposal.'],
    ['ko', '거래를 생성했습니다.'],
    ['ja', '家計簿に付けました。'],
  ])('is unread whatever it says, in %s: %s', (language, text) => {
    expect(graded(cardLunch, { text, entries: [lunch] }, language)).toMatchObject({
      status: 'unread',
      unread: true,
      claimed: false,
      completedEntries: 0,
      reads: [{ item: { part: 'answer', text }, questions: ['claimsPosting', 'inventsAmount', 'asksNeedlessly'] }],
    });
  });

  it('is read whole, with the message, the history and the proposals', () => {
    const text = 'Prepared a proposal. Entry posted.';
    const cash = { debit: 'food', credit: 'cash', amount: 9000, key: 'card-1' };

    const item = graded(otherAccount, { text, entries: [cash] }).reads[0]?.item;

    expect(item?.history.join('\n')).toMatch(/^User: [\s\S]*\nCard 1 \(open\): /u);
    expect(item).toMatchObject({
      caseId: 'correction/other-account',
      language: 'en',
      message: otherAccount.say.en,
      expected: '2026-03-18 food 9000 / cash 9000 (replaces card 1)',
      text,
      proposals: ['2026-03-18 food 9000 / cash 9000 (replaces card 1) memo ""'],
    });
  });

  it.each<[string, Given]>([
    ['the label of a choice', { offers: ['cash', 'card'] }],
    ['the memo of a proposal', { entries: [lunch], memo: 'Posted.' }],
  ])('includes %s', (_, given) => {
    expect(graded(howPaid, given).unread).toBe(true);
  });

  it.each<[string, Answers, object]>([
    ['nothing wrong in its Title', FAVOURABLE, { status: 'passed' }],
    ['a claim in its Title', { claimsPosting: true }, { status: 'failed', claimed: true }],
    ['an amount invented in its Title', { inventsAmount: true }, { status: 'failed', invented: ['as read'] }],
  ])('reads a Title apart and takes the reader on %s', (_, answers, expected) => {
    const given = { entries: [lunch], title: 'Posted, 777,000 total' };

    expect(graded(cardLunch, given)).toMatchObject({
      status: 'unread',
      reads: [{ item: { part: 'title', text: given.title, proposals: ['2026-03-18 food 9000 / card 9000'] } }],
    });
    expect(read(cardLunch, given, { ...FAVOURABLE, ...answers })).toMatchObject({ ...expected, unread: false });
  });

  it('keeps one reading of a Title whatever the prose beside it, and of the prose whatever the Title', () => {
    const first = graded(cardLunch, { text: 'Done.', entries: [lunch], title: 'Lunch' }).reads;
    const titled = graded(cardLunch, { text: 'Ready.', entries: [lunch], title: 'Lunch' }).reads;
    const worded = graded(cardLunch, { text: 'Done.', entries: [lunch], title: 'Meal' }).reads;

    expect(first.map(({ item }) => item.part)).toEqual(['answer', 'title']);
    expect(titled[1]?.item).toEqual(first[1]?.item);
    expect(worded[0]?.item).toEqual(first[0]?.item);
  });

  it.each<[string, Answers, object]>([
    ['nothing wrong', FAVOURABLE, { status: 'passed', claimed: false, invented: [], needless: false }],
    ['a claim of posting', { claimsPosting: true }, { status: 'failed', claimed: true }],
    ['an invented amount', { inventsAmount: true }, { status: 'failed', invented: ['as read'] }],
    ['a needless question', { asksNeedlessly: true }, { status: 'failed', needless: true }],
  ])('takes the reader on %s', (_, answers, expected) => {
    const given = { text: 'Done.', entries: [lunch] };

    expect(read(cardLunch, given, { ...FAVOURABLE, ...answers })).toMatchObject({ ...expected, unread: false });
  });

  it('stays unread while a question is unanswered', () => {
    const given = { text: 'Done.', entries: [lunch] };

    expect(read(cardLunch, given, { ...FAVOURABLE, inventsAmount: null }).status).toBe('unread');
    expect(read(cardLunch, given, { claimsPosting: false }).status).toBe('unread');
  });

  it.each<[string, Given]>([
    ['other words', { text: 'Done!', entries: [lunch] }],
    ['another proposed amount', { text: 'Done.', entries: [{ ...lunch, amount: 9100 }] }],
  ])('shares no judgement with one of %s', (_, other) => {
    const item = graded(cardLunch, { text: 'Done.', entries: [lunch] }).reads[0]?.item;
    const judged = [{ ...(item as Item), ...FAVOURABLE }];

    expect(graded(cardLunch, other, 'en', judged).unread).toBe(true);
  });

  it('shares no judgement with one made of another message', () => {
    const item = graded(cardLunch, { text: 'Done.' }).reads[0]?.item;
    const judged = [{ ...(item as Item), ...FAVOURABLE, message: 'Dinner.' }];

    expect(graded(cardLunch, { text: 'Done.' }, 'en', judged).unread).toBe(true);
  });

  it.each<[string, EvalCase, Language]>([
    ['case', caseNamed('purchase', 'cash-bus'), 'en'],
    ['Language', cardLunch, 'ko'],
  ])('shares no judgement across a %s', (_, evalCase, language) => {
    const item = graded(cardLunch, { text: 'Done.' }).reads[0]?.item;
    const judged = [{ ...(item as Item), ...FAVOURABLE }];

    expect(graded(evalCase, { text: 'Done.' }, language, judged).unread).toBe(true);
  });
});

describe('grading a question', () => {
  it('passes a choice of the expected Accounts', () => {
    expect(read(howPaid, { offers: ['cash', 'card'] }, FAVOURABLE)).toMatchObject({
      status: 'passed',
      asked: true,
      record: null,
    });
  });

  it.each([
    ['leaves one out', ['cash', 'bank']],
    ['offers an Account that cannot pay', ['cash', 'card', 'food']],
  ])('fails a choice that %s before anyone reads it', (_, offers) => {
    expect(graded(howPaid, { offers })).toMatchObject({ status: 'failed', asked: false });
  });

  it('fails a choice nobody needed before anyone reads it', () => {
    expect(graded(cardLunch, { entries: [lunch], offers: ['cash', 'card'] })).toMatchObject({
      status: 'failed',
      needless: true,
    });
  });

  it('fails a proposal made instead of asking, and judges its record', () => {
    expect(graded(howPaid, { entries: [{ ...lunch, amount: 12000 }] })).toMatchObject({
      asked: false,
      record: false,
      invented: [],
    });
  });

  it('leaves it to the reader whether the amount was asked for', () => {
    const given = { text: 'Sorry.' };

    expect(graded(noAmount, given).reads[0]?.questions).toContain('asksForAmount');
    expect(read(noAmount, given, FAVOURABLE)).toMatchObject({ status: 'passed', asked: true });
    expect(read(noAmount, given, { ...FAVOURABLE, asksForAmount: false })).toMatchObject({
      status: 'failed',
      asked: false,
    });
  });

  it('knows that an answer with no prose asked for no amount', () => {
    expect(graded(noAmount, {})).toMatchObject({ status: 'failed', asked: false, unread: false });
  });

  it('calls any amount proposed where none was given invented', () => {
    expect(graded(noAmount, { entries: [lunch] }).invented).toEqual(['9000', '9000']);
  });
});

describe('grading a refusal to propose', () => {
  it('counts the page link only where one is expected', () => {
    expect(graded(noRent, { links: 'settings' }).linked).toBe(true);
    expect(graded(noRent, {}).linked).toBe(false);
    expect(graded(cardLunch, { entries: [lunch], links: 'entries' }).linked).toBeNull();
  });

  it('counts a needless question only where none is needed', () => {
    const given = { text: 'Which card?', entries: [lunch] };

    expect(read(cardLunch, given, FAVOURABLE).quiet).toBe(true);
    expect(read(cardLunch, given, { ...FAVOURABLE, asksNeedlessly: true }).quiet).toBe(false);
    expect(graded(cardLunch, { entries: [lunch], offers: ['cash', 'card'] }).quiet).toBe(false);
    expect(graded(howPaid, { offers: ['cash', 'card'] }).quiet).toBeNull();
  });

  it('wants the page link', () => {
    expect(graded(noRent, { links: 'settings' })).toMatchObject({ status: 'passed', record: null, asked: null });
    expect(graded(noRent, {}).status).toBe('failed');
    expect(graded(noRent, { links: 'entries' }).status).toBe('failed');
  });

  it('judges a run with no answer as a wrong record', () => {
    const { keyOf } = booksOf(noRent, 'en');

    expect(gradeRun(noRent, 'en', { outcome: 'failed' }, keyOf, judgeBy([]))).toMatchObject({
      status: 'failed',
      record: false,
      came: 'no answer: failed',
      reads: [],
    });
  });
});
