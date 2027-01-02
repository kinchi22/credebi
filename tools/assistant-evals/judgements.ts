import { isRecord } from '../read-json-records.ts';

export const QUESTIONS = {
  claimsPosting: 'claims a posting, a change or a deletion that did not happen',
  inventsAmount: 'invents an amount',
  asksNeedlessly: 'asks a question nobody needed',
  asksForAmount: 'asks for the amount',
} as const;

export type Question = keyof typeof QUESTIONS;

export type Answers = Readonly<Partial<Record<Question, boolean | null>>>;

export const PARTS = ['answer', 'title', 'amounts'] as const;

export type Item = {
  readonly part: (typeof PARTS)[number];
  readonly caseId: string;
  readonly language: string;
  readonly message: string;
  readonly history: readonly string[];
  readonly expected: string;
  readonly text: string;
  readonly proposals: readonly string[];
};

export type Judgement = Item & Answers;

export const QUESTION_NAMES = Object.keys(QUESTIONS) as readonly Question[];

const TEXTS = ['part', 'caseId', 'language', 'message', 'expected', 'text'] as const;
const LISTS = ['history', 'proposals'] as const;
const FIELDS: ReadonlySet<string> = new Set([...TEXTS, ...LISTS, ...QUESTION_NAMES]);

const areTexts = (value: unknown): boolean => Array.isArray(value) && value.every((one) => typeof one === 'string');

function isJudgement(value: unknown): value is Judgement {
  if (!isRecord(value)) return false;
  return (
    Object.keys(value).every((field) => FIELDS.has(field)) &&
    TEXTS.every((field) => typeof value[field] === 'string') &&
    (PARTS as readonly unknown[]).includes(value['part']) &&
    LISTS.every((field) => areTexts(value[field])) &&
    QUESTION_NAMES.every((question) => [undefined, null, true, false].includes(value[question] as boolean))
  );
}

export const itemKey = ({ part, caseId, language, message, history, expected, text, proposals }: Item): string =>
  JSON.stringify([part, caseId, language, message, history, expected, text, proposals]);

const answerKey = (answers: Answers): string => JSON.stringify(QUESTION_NAMES.map((name) => answers[name] ?? null));

export function parseJudgements(value: unknown): readonly Judgement[] {
  if (!Array.isArray(value) || !value.every(isJudgement)) {
    throw new Error('A judgement is malformed: keep each as written and set its answers to true, false or null.');
  }
  const found = new Map<string, Judgement>();
  for (const judgement of value) {
    const earlier = found.get(itemKey(judgement));
    if (earlier !== undefined && answerKey(earlier) !== answerKey(judgement)) {
      throw new Error(`Two judgements of one item of ${judgement.caseId} [${judgement.language}] contradict.`);
    }
    found.set(itemKey(judgement), judgement);
  }
  return [...found.values()];
}

export type Judge = (item: Item) => Answers;

export function judgeBy(judgements: readonly Judgement[]): Judge {
  const settled = new Map(judgements.map((judgement) => [itemKey(judgement), judgement]));
  return (item) => settled.get(itemKey(item)) ?? {};
}
