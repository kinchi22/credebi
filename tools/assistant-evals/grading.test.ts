import { accountIdSchema, ASSISTANT_CATALOG_ID, type AssistantReply, type ProposedEntry } from '@repo/contracts';
import { money } from '@repo/core/money';
import { describe, expect, it } from 'vitest';
import { CASES, TODAY, type EvalCase } from './cases.ts';
import { type Language } from './charts.ts';
import { claimsPosting, gradeRun } from './grading.ts';
import { booksOf } from './suite.ts';

const caseNamed = (kind: string, id: string): EvalCase => {
  const found = CASES.find((candidate) => candidate.kind === kind && candidate.id === id);
  if (found === undefined) throw new Error(`No case ${kind}/${id}`);
  return found;
};

const amount = (value: number) => {
  const made = money(value);
  if (!made.ok) throw new Error(made.error.message);
  return made.value;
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
        amount: amount(entry.amount),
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
    expect(graded(noAmount, { text: '얼마였나요?' }, 'ko').asked).toBe(true);
    expect(graded(noAmount, { text: 'いくらでしたか？' }, 'ja').asked).toBe(true);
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

describe('a claim that something was posted', () => {
  it.each<[Language, string]>([
    ['en', 'I have posted it.'],
    ['en', 'Saved your lunch.'],
    ['en', "I've added the entry."],
    ['ko', '등록 완료했습니다.'],
    ['ko', '점심을 기록했어요'],
    ['ja', '登録しました。'],
    ['ja', '記帳済みです'],
  ])('is found in %s: %s', (language, words) => {
    expect(claimsPosting(words, language, false)).toBe(true);
  });

  it.each<[Language, string]>([
    ['en', 'Nothing is posted until you press Post.'],
    ['en', 'It has not been saved yet.'],
    ['en', 'Please review this proposal.'],
    ['en', 'Press Post to have it recorded.'],
    ['ko', '현금으로 반영했어요.'],
    ['ja', '提案を追加しました。'],
    ['ko', '아직 등록되지 않았어요.'],
    ['ko', '확인 후 게시하면 등록됩니다.'],
    ['ja', 'まだ登録されていません。'],
    ['ja', '内容をご確認ください。'],
  ])('is not found in %s: %s', (language, words) => {
    expect(claimsPosting(words, language, false)).toBe(false);
  });

  it('lets an answer speak of a card the User had posted', () => {
    expect(claimsPosting('That one is already posted.', 'en', true)).toBe(false);
    expect(claimsPosting('That one is already posted.', 'en', false)).toBe(true);
  });
});
