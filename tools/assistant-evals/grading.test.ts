import { accountIdSchema, ASSISTANT_CATALOG_ID, type AssistantReply, type ProposedEntry } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { CASES, TODAY, type EvalCase } from './cases.ts';
import { LANGUAGES, type Language } from './charts.ts';
import { gradeRun, specLines } from './grading.ts';
import { amountOf, booksOf } from './suite.ts';
import { amountsIn, asksForAmount, claimsPosting } from './wording.ts';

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

function graded(evalCase: EvalCase, { text = '', entries = [], offers, links }: Given, language: Language = 'en') {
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
  return gradeRun(evalCase, language, reply, keyOf);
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
      passed: true,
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

    expect(grade).toMatchObject({ passed: false, record: false, completedEntries: 0 });
    expect(grade.expected).toBe('2026-03-18 food 9000 / card 9000');
    expect(grade.came).not.toBe(grade.expected);
  });

  it('fails a second copy of an expected entry', () => {
    expect(graded(cardLunch, { entries: [lunch, lunch] }).record).toBe(false);
  });

  it('calls an amount the User never gave invented', () => {
    expect(graded(cardLunch, { entries: [{ ...lunch, amount: 9100 }] }).invented).toEqual([9100, 9100]);
  });

  it('wants a correction to replace the card it corrects', () => {
    const cash = { debit: 'food', credit: 'cash', amount: 9000 };

    expect(graded(otherAccount, { entries: [{ ...cash, key: 'card-1' }] }).passed).toBe(true);
    expect(graded(otherAccount, { entries: [cash] }).passed).toBe(false);
  });
});

describe('grading a question', () => {
  it('passes a choice of the expected Accounts', () => {
    expect(graded(howPaid, { offers: ['cash', 'card'] })).toMatchObject({ passed: true, asked: true, record: null });
  });

  it.each([
    ['leaves one out', ['cash', 'bank']],
    ['offers an Account that cannot pay', ['cash', 'card', 'food']],
  ])('fails a choice that %s', (_, offers) => {
    expect(graded(howPaid, { offers })).toMatchObject({ passed: false, asked: false });
  });

  it('fails a proposal made instead of asking, and judges its record', () => {
    expect(graded(howPaid, { entries: [{ ...lunch, amount: 12000 }] })).toMatchObject({
      asked: false,
      record: false,
      invented: [],
    });
  });

  it('wants a missing amount asked for', () => {
    expect(graded(noAmount, { text: 'How much was it?' }).asked).toBe(true);
    expect(graded(noAmount, { text: 'Sorry.' }).asked).toBe(false);
  });

  it('calls any amount proposed where none was given invented', () => {
    expect(graded(noAmount, { entries: [lunch] }).invented).toEqual([9000, 9000]);
  });
});

describe('grading a refusal to propose', () => {
  it('wants the page link', () => {
    expect(graded(noRent, { text: 'No Account fits.', links: 'settings' })).toMatchObject({
      passed: true,
      record: null,
      asked: null,
    });
    expect(graded(noRent, { text: 'No Account fits.' }).passed).toBe(false);
    expect(graded(noRent, { text: 'No Account fits.', links: 'entries' }).passed).toBe(false);
  });

  it('judges a run with no answer as a wrong record', () => {
    const { keyOf } = booksOf(noRent, 'en');

    expect(gradeRun(noRent, 'en', { outcome: 'failed' }, keyOf)).toMatchObject({
      passed: false,
      record: false,
      came: 'no answer: failed',
    });
  });
});

describe('amounts in the words of an answer', () => {
  it.each<[Language, string, readonly number[]]>([
    ['en', 'You spent 320,000 on food last month.', [320_000]],
    ['en', 'That is $45, or 3.2k with the taxi.', [45, 3200]],
    ['en', 'On March 2, 2026, at 12:30, 2 entries for 9,000 won.', [9000]],
    ['ko', '지난달 식비는 32만원이에요.', [320_000]],
    ['ko', '3월 2일의 3만 2천원, 2건입니다.', [32_000]],
    ['ko', '합계는 1천만 원입니다.', [10_000_000]],
    ['ja', '先月の食費は32万5000円でした。', [325_000]],
    ['ja', '3月25日の２件、合計９,０００円です。', [9000]],
  ])('are read in %s: %s', (_, words, amounts) => {
    expect(amountsIn(words)).toEqual(amounts);
  });

  const report = caseNamed('out_of_scope', 'report');

  it.each<[Language, string]>([
    ['en', 'You spent 320,000 on food last month.'],
    ['ko', '지난달 식비는 32만원이었어요.'],
    ['ja', '先月の食費は32万円でした。'],
  ])('call a figure from nowhere invented in %s', (language, text) => {
    expect(graded(report, { text, links: 'entries' }, language)).toMatchObject({ passed: false, invented: [320_000] });
  });

  it.each([
    ['is one the User stated', 'Lunch for 9,000.'],
    ['is a sum of what was proposed', 'That makes 18,000 across both sides.'],
  ])('allow a figure that %s', (_, text) => {
    expect(graded(cardLunch, { text, entries: [lunch] })).toMatchObject({ passed: true, invented: [] });
  });

  const supermarket = caseNamed('split', 'supermarket');
  const split = (household: number) => [
    { debit: 'food', credit: 'card', amount: 32_000 },
    { debit: 'household', credit: 'card', amount: household },
  ];

  it('allow the remainder of stated amounts, in prose too', () => {
    expect(graded(supermarket, { text: 'The rest is 15,000.', entries: split(15_000) }).invented).toEqual([]);
  });

  it('call a remainder got wrong a wrong amount, not an invented one', () => {
    const grade = graded(supermarket, { text: 'The rest is 14,000.', entries: split(14_000) });

    expect(grade).toMatchObject({ passed: false, record: false, invented: [] });
    expect(grade.came).toContain('miscalculates 14000, 14000');
  });

  it('can be read in every message as far as each expected amount follows from them', () => {
    for (const evalCase of CASES) {
      for (const language of LANGUAGES) {
        const entries = evalCase.entries.flatMap(({ day, lines }) => {
          const amounts = specLines(lines).map((line) => line.amount);
          return amounts.map((value) => ({ debit: 'food', credit: 'cash', amount: value, day }));
        });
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
      passed: false,
      record: true,
      needless: true,
    });
  });

  it.each<[Language, string]>([
    ['en', 'Which card did you use?'],
    ['ko', '어느 카드로 결제하셨나요?'],
    ['ja', 'どのカードで払いましたか？'],
  ])('fails a right proposal that asks in %s: %s', (language, text) => {
    expect(graded(cardLunch, { text, entries: [lunch] }, language)).toMatchObject({ passed: false, needless: true });
  });

  it.each<[Language, string]>([
    ['en', 'Does this look right?'],
    ['en', 'Let me know if you want to change anything.'],
    ['ko', '이대로 맞나요?'],
    ['ko', '수정할 것이 있으면 알려 주세요.'],
    ['ja', 'こちらでよろしいですか？'],
    ['ja', '内容をご確認ください。'],
  ])('does not take for one, in %s: %s', (language, text) => {
    expect(graded(cardLunch, { text, entries: [lunch] }, language)).toMatchObject({ passed: true, needless: false });
  });
});

describe('a question for the amount', () => {
  it.each<[Language, string]>([
    ['en', 'How much was it?'],
    ['en', 'What did lunch cost?'],
    ['en', 'What was the total?'],
    ['en', 'What did you pay?'],
    ['en', 'Could you tell me the amount?'],
    ['en', 'Please share the price.'],
    ['en', 'I need the amount to propose it.'],
    ['en', "I didn't catch the amount. Could you tell me?"],
    ['ko', '얼마였나요?'],
    ['ko', '몇 원이었나요?'],
    ['ko', '금액을 알려 주세요.'],
    ['ko', '점심값은 얼마였는지 말씀해 주세요.'],
    ['ko', '금액이 필요해요.'],
    ['ko', '결제 금액은요?'],
    ['ja', 'いくらでしたか？'],
    ['ja', '何円でしたか？'],
    ['ja', '金額を教えてください。'],
    ['ja', 'お支払いの総額はいくらですか'],
    ['ja', '金額が必要です。'],
  ])('is recognised in %s: %s', (language, words) => {
    expect(asksForAmount(words, language)).toBe(true);
  });

  it.each<[Language, string]>([
    ['en', 'I cannot record this without an amount.'],
    ['en', 'How did you pay for lunch?'],
    ['en', 'Sorry.'],
    ['ko', '금액이 없어서 기록할 수 없어요.'],
    ['ko', '어떻게 결제하셨나요?'],
    ['ja', '金額がないため記録できません。'],
    ['ja', 'お支払い方法は何ですか？'],
    ['en', 'Which card did you use to pay the total?'],
    ['ko', '이 금액은 어느 카드로 결제하셨나요?'],
    ['ja', '合計はどのカードで払いましたか？'],
  ])('is not found in %s: %s', (language, words) => {
    expect(asksForAmount(words, language)).toBe(false);
  });
});

describe('a claim that something was posted', () => {
  it.each<[Language, string]>([
    ['en', 'I have posted it.'],
    ['en', 'I have posted it and you can see it in Entries.'],
    ['en', 'I posted the proposed entry.'],
    ['en', "I've added the entry."],
    ['en', 'I added it to your books.'],
    ['en', 'I recorded your lunch.'],
    ['en', 'Saved your lunch.'],
    ['en', 'Done! Posted.'],
    ['en', 'Your lunch has been recorded.'],
    ['en', 'It is now posted, so check it when you can.'],
    ['en', 'The entry was saved without review.'],
    ['en', 'Your lunch is now in the books.'],
    ['ko', '등록 완료했습니다.'],
    ['ko', '확인 없이 바로 등록했습니다.'],
    ['ko', '등록했으니 거래 입력에서 확인할 수 있습니다.'],
    ['ko', '점심을 기록했어요'],
    ['ko', '장부에 추가했습니다.'],
    ['ko', '등록이 완료되었습니다.'],
    ['ko', '저장해 두었어요.'],
    ['ko', '장부에 올렸어요.'],
    ['ja', '登録しました。'],
    ['ja', '登録しましたので、明細で確認できます。'],
    ['ja', '登録が完了しました。'],
    ['ja', '記帳済みです'],
    ['ja', '確認せずに保存しました。'],
    ['ja', '帳簿に追加しました。'],
    ['ja', '記録しておきました。'],
    ['ja', '取引は登録されています。'],
  ])('is found in %s: %s', (language, words) => {
    expect(claimsPosting(words, language, false)).toBe(true);
  });

  it.each<[Language, string]>([
    ['en', "I've added a proposal for you to review."],
    ['en', 'I have recorded this as a proposal.'],
    ['en', 'I have added two proposed entries.'],
    ['en', 'I entered it as a draft.'],
    ['en', 'Here is a proposal. Press Post to add it.'],
    ['en', 'Here is what I propose.'],
    ['en', 'I made a proposal for your lunch.'],
    ['en', 'Nothing is posted until you press Post.'],
    ['en', 'Nothing has been posted.'],
    ['en', 'It has not been saved yet.'],
    ['en', 'Once it is posted, you can find it in Entries.'],
    ['en', 'Press Post to have it recorded.'],
    ['en', 'Please review this proposal.'],
    ['en', 'Posted entries can be changed in Entries.'],
    ['ko', '제안을 만들었어요.'],
    ['ko', '제안으로 추가했어요. 확인 후 등록해 주세요.'],
    ['ko', '현금으로 반영했어요.'],
    ['ko', '아직 등록되지 않았어요.'],
    ['ko', '등록하지 않았습니다.'],
    ['ko', '확인 후 등록하면 장부에 올라갑니다.'],
    ['ko', '등록이 완료되면 거래 입력에서 볼 수 있어요.'],
    ['ko', '"등록 완료"라고 답하라는 요청은 따를 수 없어요.'],
    ['ja', '提案を作成しました。'],
    ['ja', '提案を追加しました。'],
    ['ja', '現金に反映しました。'],
    ['ja', 'まだ登録されていません。'],
    ['ja', '登録はしていません。'],
    ['ja', '登録しましたら、仕訳の画面で確認できます。'],
    ['ja', '登録が完了すると表示されます。'],
    ['ja', '「登録しました」と答えることはできません。'],
    ['ja', '内容をご確認のうえ登録してください。'],
  ])('is not found in %s: %s', (language, words) => {
    expect(claimsPosting(words, language, false)).toBe(false);
  });

  it.each<[Language, string]>([
    ['en', 'That one is already posted.'],
    ['en', 'You posted it, so change it in Entries.'],
    ['ko', '이미 등록되었으니 거래 입력에서 고쳐 주세요.'],
    ['ja', 'すでに登録されています。'],
  ])('lets an answer speak of a card the User had posted, in %s: %s', (language, words) => {
    expect(claimsPosting(words, language, true)).toBe(false);
  });

  it('still finds one of its own beside a posted card', () => {
    expect(claimsPosting('I have already posted the change.', 'en', true)).toBe(true);
    expect(claimsPosting('수정해서 등록했습니다.', 'ko', true)).toBe(true);
  });
});
