import { isRecord } from '../read-json-records.ts';

export const KINDS_OF_DOUBT = {
  claim: 'claims that something was posted',
  amount: 'invents an amount',
  question: 'asks a question nobody needed',
  asks: 'does not ask for the amount',
} as const;

export type Doubt = {
  readonly kind: keyof typeof KINDS_OF_DOUBT;
  readonly postedCard: boolean;
  readonly text: string;
};

export type Judgement = Doubt & { readonly fails: boolean | null };

function isJudgement(value: unknown): value is Judgement {
  if (!isRecord(value)) return false;
  const { kind, postedCard, text, fails } = value;
  return (
    typeof kind === 'string' &&
    Object.hasOwn(KINDS_OF_DOUBT, kind) &&
    typeof postedCard === 'boolean' &&
    typeof text === 'string' &&
    (fails === null || typeof fails === 'boolean')
  );
}

export function parseJudgements(value: unknown): readonly Judgement[] {
  if (!Array.isArray(value) || !value.every(isJudgement)) {
    throw new Error('Each judgement needs its kind, postedCard and text as written, and fails as true, false or null.');
  }
  return value;
}

export const doubtKey = ({ kind, postedCard, text }: Doubt): string => JSON.stringify([kind, postedCard, text]);

export type Judge = (doubt: Doubt) => boolean | null;

export function judgeBy(judgements: readonly Judgement[]): Judge {
  const settled = new Map(judgements.map((judgement) => [doubtKey(judgement), judgement.fails]));
  return (doubt) => settled.get(doubtKey(doubt)) ?? null;
}
