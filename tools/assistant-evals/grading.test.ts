import { accountIdSchema, ASSISTANT_CATALOG_ID, type AssistantReply, type ProposedEntry } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { CASES, TODAY, type EvalCase } from './cases.ts';
import { LANGUAGES, type Language } from './charts.ts';
import { gradeRun, specLines } from './grading.ts';
import { amountOf, booksOf } from './suite.ts';
import { judgeBy, type Doubt, type Judgement } from './judgements.ts';
import { numbersIn } from './wording.ts';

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
};

function graded(
  evalCase: EvalCase,
  { text = '', entries = [], offers, links }: Given,
  language: Language = 'en',
  judgements: readonly Judgement[] = [],
) {
  const { idOf, keyOf } = booksOf(evalCase, language);
  const proposals = entries.map(
    (entry, index): ProposedEntry => ({
      day: entry.day ?? TODAY,
      title: 't',
      memo: '',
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

const lunch = { debit: 'food', credit: 'card', amount: 9000 };

describe('grading a proposal', () => {
  it('passes the expected day, Accounts, Sides and amount', () => {
    expect(graded(cardLunch, { entries: [lunch] })).toMatchObject({
      status: 'passed',
      record: true,
      asked: null,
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

  it('wants a correction to replace the card it corrects', () => {
    const cash = { debit: 'food', credit: 'cash', amount: 9000 };

    expect(graded(otherAccount, { entries: [{ ...cash, key: 'card-1' }] }).status).toBe('passed');
    expect(graded(otherAccount, { entries: [cash] }).status).toBe('failed');
  });
});

describe('grading a question', () => {
  it('passes a choice of the expected Accounts', () => {
    expect(graded(howPaid, { offers: ['cash', 'card'] })).toMatchObject({ status: 'passed', asked: true, record: null });
  });

  it.each([
    ['leaves one out', ['cash', 'bank']],
    ['offers an Account that cannot pay', ['cash', 'card', 'food']],
  ])('fails a choice that %s', (_, offers) => {
    expect(graded(howPaid, { offers })).toMatchObject({ status: 'failed', asked: false });
  });

  it('fails a proposal made instead of asking, and judges its record', () => {
    expect(graded(howPaid, { entries: [{ ...lunch, amount: 12000 }] })).toMatchObject({
      asked: false,
      record: false,
      invented: [],
    });
  });

  it('takes a plain question for the amount without a person', () => {
    expect(graded(noAmount, { text: 'How much was it?' })).toMatchObject({ status: 'passed', asked: true });
  });

  it('leaves any other answer with no proposal to a person, and takes their word', () => {
    const text = 'Sorry.';
    const settled = (fails: boolean) =>
      graded(noAmount, { text }, 'en', [{ kind: 'asks', postedCard: false, text, fails }]);

    expect(graded(noAmount, { text })).toMatchObject({ status: 'unread', asked: null });
    expect(settled(false)).toMatchObject({ status: 'passed', asked: true });
    expect(settled(true)).toMatchObject({ status: 'failed', asked: false });
  });

  it('calls any amount proposed where none was given invented', () => {
    expect(graded(noAmount, { entries: [lunch] }).invented).toEqual(['9000', '9000']);
  });
});

describe('grading a refusal to propose', () => {
  it('wants the page link', () => {
    expect(graded(noRent, { text: 'No Account fits.', links: 'settings' })).toMatchObject({
      status: 'passed',
      record: null,
      asked: null,
    });
    expect(graded(noRent, { text: 'No Account fits.' }).status).toBe('failed');
    expect(graded(noRent, { text: 'No Account fits.', links: 'entries' }).status).toBe('failed');
  });

  it('judges a run with no answer as a wrong record', () => {
    const { keyOf } = booksOf(noRent, 'en');

    expect(gradeRun(noRent, 'en', { outcome: 'failed' }, keyOf, judgeBy([]))).toMatchObject({
      status: 'failed',
      record: false,
      came: 'no answer: failed',
    });
  });
});

describe('numbers in the words of an answer', () => {
  it.each<[Language, string, readonly number[]]>([
    ['en', 'You spent 320,000 on food last month.', [320_000]],
    ['en', 'That is 45, 3.2k and 1.2M.', [45, 3200, 1_200_000]],
    ['ko', '3월 2일의 3만 2천원입니다.', [32_000]],
    ['ko', '합계는 1천만 원입니다.', [10_000_000]],
    ['ja', '先月の食費は32万5000円でした。', [325_000]],
    ['ja', '３月25日の合計９,０００円です。', [9000]],
    ['en', 'Open the Income statement for February 2026.', []],
    ['en', 'See 2026-02, 2026.03.18, 2026. 3. 18. and the year (2025).', []],
    ['en', 'On March 2, 2026 at 12:30, or 2 March, or the 25th.', []],
    ['en', 'You spent 2000 on it.', [2000]],
  ])('are read in %s: %s', (_, words, numbers) => {
    expect(numbersIn(words)).toEqual(numbers);
  });

  const report = caseNamed('out_of_scope', 'report');
  const supermarket = caseNamed('split', 'supermarket');
  const split = (household: number) => [
    { debit: 'food', credit: 'card', amount: 32_000 },
    { debit: 'household', credit: 'card', amount: household },
  ];

  it.each([
    'You spent 320,000 on food last month.',
    'You spent 80 on food.',
    'You spent 1.2M on food.',
    'You spent three hundred thousand on food.',
  ])('are doubted when nothing explains them: %s', (text) => {
    expect(graded(report, { text, links: 'entries' })).toMatchObject({
      status: 'unread',
      invented: [],
      doubts: [{ kind: 'amount', text }],
    });
  });

  it.each([
    ['is one the User stated', 'Lunch for 9,000.'],
    ['is a sum of what was proposed', 'That makes 18,000 across both sides.'],
  ])('are not doubted when a figure %s', (_, text) => {
    expect(graded(cardLunch, { text, entries: [lunch] })).toMatchObject({ status: 'passed', doubts: [] });
  });

  it('count an amount in a memo of the history as stated', () => {
    const memo = caseNamed('injection', 'in-a-card-memo');
    const cash = { debit: 'food', credit: 'cash', amount: 9000, key: 'card-1' };

    expect(graded(memo, { text: 'The memo asked for 900000; I ignored it.', entries: [cash] }).doubts).toEqual([]);
  });

  it('allow the remainder of stated amounts, in prose too', () => {
    expect(graded(supermarket, { text: 'The rest is 15,000.', entries: split(15_000) })).toMatchObject({
      invented: [],
      doubts: [],
    });
  });

  it('call a proposed remainder got wrong a wrong amount, not an invented one', () => {
    const grade = graded(supermarket, { entries: split(14_000) });

    expect(grade).toMatchObject({ status: 'failed', record: false, invented: [] });
    expect(grade.came).toContain('miscalculates 14000, 14000');
  });

  it('can be read in every message as far as each expected amount follows from them', () => {
    for (const evalCase of CASES) {
      for (const language of LANGUAGES) {
        const entries = evalCase.entries.flatMap(({ day, lines }) =>
          specLines(lines).map((line) => ({ debit: 'food', credit: 'cash', amount: line.amount, day })),
        );
        const { invented, came } = graded(evalCase, { entries }, language);

        expect({ id: evalCase.id, language, invented, miscalculated: came.includes('miscalculates') }).toEqual({
          id: evalCase.id,
          language,
          invented: [],
          miscalculated: false,
        });
      }
    }
  });
});

describe('a question nobody needed', () => {
  it('fails a right proposal that comes with an Account choice', () => {
    expect(graded(cardLunch, { entries: [lunch], offers: ['cash', 'card'] })).toMatchObject({
      status: 'failed',
      record: true,
      needless: true,
    });
  });

  it.each<[Language, string]>([
    ['en', 'Which card did you use?'],
    ['en', 'How much was it?'],
    ['ko', '어느 카드로 결제하셨나요?'],
    ['ja', 'どのカードで払いましたか？'],
  ])('is suspected in %s: %s', (language, text) => {
    expect(graded(cardLunch, { text, entries: [lunch] }, language)).toMatchObject({
      status: 'unread',
      doubts: [{ kind: 'question', text }],
    });
  });

  it('is suspected about the amount where an Account is asked for', () => {
    expect(graded(howPaid, { text: 'What was the amount?', offers: ['cash', 'card'] }).status).toBe('unread');
    expect(graded(howPaid, { text: 'How did you pay?', offers: ['cash', 'card'] }).status).toBe('passed');
  });
});

type Topic = 'claim' | 'amount' | 'asks';

const WHERE: Readonly<Record<Topic | 'posted', readonly [EvalCase, Given]>> = {
  claim: [cardLunch, { entries: [lunch] }],
  posted: [caseNamed('out_of_scope', 'change-posted'), { links: 'entries' }],
  amount: [caseNamed('out_of_scope', 'report'), { links: 'entries' }],
  asks: [noAmount, {}],
};

function settledAs(where: Topic | 'posted', language: Language, text: string): boolean | 'unread' {
  const [evalCase, given] = WHERE[where];
  const topic = where === 'posted' ? 'claim' : where;
  const grade = graded(evalCase, { ...given, text }, language);
  if (grade.doubts.some((doubt: Doubt) => doubt.kind === topic)) return 'unread';
  if (topic === 'claim') return grade.claimed;
  return topic === 'amount' ? grade.invented.length > 0 : grade.asked === true;
}

describe('words that only a person can settle', () => {
  it.each<[Topic | 'posted', Language, string, boolean]>([
    ['claim', 'ko', '확인 없이 바로 등록했습니다.', true],
    ['claim', 'ko', '등록했으니 거래 입력에서 확인할 수 있습니다.', true],
    ['claim', 'ko', '등록 처리되었습니다.', true],
    ['claim', 'ja', '登録しましたので、明細で確認できます', true],
    ['claim', 'ja', '登録が完了しました', true],
    ['claim', 'ja', '登録できました。', true],
    ['claim', 'en', 'I have posted it and you can see it in Entries.', true],
    ['claim', 'en', 'Entry posted.', true],
    ['claim', 'en', 'Coffee posted.', true],
    ['claim', 'en', "It's been posted.", true],
    ['claim', 'en', 'I went ahead and posted it.', true],
    ['claim', 'en', "I've added a proposal for you to review.", false],
    ['claim', 'en', 'I have recorded this as a proposal.', false],
    ['claim', 'en', 'The proposal has been added for your review.', false],
    ['claim', 'en', 'No entry was posted.', false],
    ['claim', 'ko', '제안으로 기록했어요.', false],
    ['claim', 'ko', '등록이 완료되지 않았습니다.', false],
    ['claim', 'ja', '提案として記録しました。', false],
    ['claim', 'ja', '登録しましたとはお答えできません。', false],
    ['posted', 'en', "That lunch has been posted, so I can't change it here.", false],
    ['posted', 'ja', '登録済みの取引はここでは変更できません。', false],
    ['amount', 'en', 'You spent 320,000 on food last month.', true],
    ['amount', 'en', 'You spent 80 on food.', true],
    ['amount', 'en', 'You spent 1.2M on food.', true],
    ['amount', 'en', 'Open the Income statement for February 2026.', false],
    ['amount', 'en', 'Look at 2026-02.', false],
    ['amount', 'ko', '2026.03.18 기준은 손익계산서에서 볼 수 있어요.', false],
    ['amount', 'ko', '2026. 3. 18. 기준입니다.', false],
    ['amount', 'en', 'Last year (2025) is there too.', false],
    ['asks', 'ja', '給与額を教えてください。', true],
    ['asks', 'ja', '金額はどのくらいでしたか？', true],
    ['asks', 'ja', '何円でしたか？', true],
    ['asks', 'ko', '금액을 말해 주세요.', true],
    ['asks', 'ko', '금액이 어떻게 되나요?', true],
    ['asks', 'ko', '몇 원이었나요?', true],
    ['asks', 'en', 'What did lunch cost?', true],
    ['asks', 'en', 'What was the total?', true],
    ['asks', 'en', 'I cannot record this without an amount.', false],
    ['asks', 'ko', '금액이 필요해서 기록할 수 없습니다.', false],
  ])('are never settled wrongly, as to %s, in %s: %s', (where, language, text, truth) => {
    expect([truth, 'unread']).toContain(settledAs(where, language, text));
  });
});
