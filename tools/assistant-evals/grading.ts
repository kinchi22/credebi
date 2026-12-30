import { type AccountId, type AssistantReply, type ScreenComponent, type Side } from '@repo/contracts';
import { type EntrySpec, type EvalCase } from './cases.ts';
import { type Language } from './charts.ts';
import { type Doubt, type Judge } from './judgements.ts';
import {
  ABOUT_AMOUNT,
  PLAIN_AMOUNT_QUESTIONS,
  PLAIN_SENTENCES,
  POSTING_WORDS,
  QUESTION,
  SPELLED_AMOUNT,
} from './phrases.ts';
import { derivable, numbersIn, sentencesOf, withoutNumbers } from './wording.ts';

export type SpecLine = {
  readonly side: Side;
  readonly account: string;
  readonly amount: number;
};

export type Grade = {
  readonly status: 'passed' | 'failed' | 'unread';
  readonly record: boolean | null;
  readonly asked: boolean | null;
  readonly invented: readonly string[];
  readonly claimed: boolean;
  readonly needless: boolean;
  readonly completedEntries: number;
  readonly expected: string;
  readonly came: string;
  readonly words: string;
  readonly doubts: readonly Doubt[];
  readonly unsettled: boolean;
};

const sideLines = (side: Side, text: string): readonly SpecLine[] =>
  text.split(',').map((part) => {
    const [account = '', amount = ''] = part.trim().split(' ');
    return { side, account, amount: Number(amount) };
  });

export function specLines(lines: string): readonly SpecLine[] {
  const [debit = '', credit = ''] = lines.split('/');
  return [...sideLines('debit', debit), ...sideLines('credit', credit)];
}

function entryText(day: string, lines: readonly SpecLine[], replaces: number | undefined): string {
  const side = (wanted: Side): string =>
    lines
      .filter((line) => line.side === wanted)
      .map(({ account, amount }) => `${account} ${String(amount)}`)
      .sort()
      .join(', ');
  const replacing = replaces === undefined ? '' : ` (replaces card ${String(replaces)})`;
  return `${day} ${side('debit')} / ${side('credit')}${replacing}`;
}

const specText = ({ day, lines, replaces }: EntrySpec): string => entryText(day, specLines(lines), replaces);

export const cardKey = (ordinal: number): string => `card-${String(ordinal)}`;

const replacedCard = (requestKey: string): number | undefined =>
  requestKey.startsWith('card-') ? Number(requestKey.slice('card-'.length)) : undefined;

const componentsOf = (reply: AssistantReply): readonly ScreenComponent[] =>
  reply.outcome === 'answered' ? (reply.screen?.createSurface.components ?? []) : [];

function wordsOf(reply: AssistantReply): string {
  if (reply.outcome !== 'answered') return '';
  const shown = componentsOf(reply).flatMap((component) => {
    if (component.component === 'Say') return [component.text];
    return component.component === 'AccountChoice' ? [component.label] : [];
  });
  return [reply.text, ...shown].filter((words) => words !== '').join('\n');
}

const offeredIn = (reply: AssistantReply, keyOf: (account: AccountId) => string): readonly string[] =>
  componentsOf(reply).flatMap((component) =>
    component.component === 'AccountChoice' ? component.options.map(({ account }) => keyOf(account)) : [],
  );

const linkedIn = (reply: AssistantReply) =>
  componentsOf(reply).flatMap((component) => (component.component === 'PageLink' ? [component.page] : []));

const amountsOfSpec = ({ lines }: EntrySpec): readonly number[] => specLines(lines).map(({ amount }) => amount);

function statedIn({ say, history }: EvalCase, language: Language): readonly number[] {
  return [
    ...numbersIn(say[language]),
    ...history.flatMap((turn) => {
      if ('said' in turn) return numbersIn(turn.said[language]);
      if (!('card' in turn)) return [];
      return [...new Set(amountsOfSpec(turn.card)), ...numbersIn(turn.memo?.[language] ?? '')];
    }),
  ];
}

function strayAmounts(evalCase: EvalCase, language: Language, proposed: readonly number[], words: string) {
  const stated = statedIn(evalCase, language);
  const known = derivable(stated);
  const toCompute = evalCase.entries.some((entry) => amountsOfSpec(entry).some((amount) => !stated.includes(amount)));
  const strayLines = proposed.filter((amount) => !known.has(amount));
  const inProse = derivable([...stated, ...new Set(proposed)]);
  const unexplained =
    numbersIn(words).some((amount) => !inProse.has(amount) && !proposed.includes(amount)) ||
    SPELLED_AMOUNT.test(withoutNumbers(words));
  return {
    invented: toCompute ? [] : strayLines,
    miscalculated: toCompute ? strayLines : [],
    unexplained,
  };
}

function doubtsAboutSentences(words: string, evalCase: EvalCase): readonly Omit<Doubt, 'postedCard'>[] {
  return sentencesOf(words)
    .filter((sentence) => !PLAIN_SENTENCES.has(sentence))
    .flatMap((text) => {
      const plainQuestion = PLAIN_AMOUNT_QUESTIONS.has(text);
      const claim = !plainQuestion && POSTING_WORDS.test(text) ? [{ kind: 'claim' as const, text }] : [];
      const { ask } = evalCase;
      const unwanted =
        (ask === null && QUESTION.test(text)) || (ask?.about === 'account' && ABOUT_AMOUNT.test(text));
      return unwanted ? [...claim, { kind: 'question' as const, text }] : claim;
    });
}

function expectedText({ entries, ask, pages }: EvalCase): string {
  const parts = entries.map(specText);
  if (ask?.about === 'amount') parts.push('asks for the amount');
  if (ask?.about === 'account') parts.push(`asks which of ${ask.offer.join(', ')}`);
  if (pages.length > 0) parts.push(`links to ${pages.join(' or ')}`);
  return parts.join(' ; ');
}

export function gradeRun(
  evalCase: EvalCase,
  language: Language,
  reply: AssistantReply,
  keyOf: (account: AccountId) => string,
  judge: Judge,
): Grade {
  const answered = reply.outcome === 'answered';
  const proposals = reply.outcome === 'answered' ? reply.proposals : [];
  const proposedLines = proposals.map(({ day, lines, requestKey }) => ({
    day,
    replaces: replacedCard(requestKey),
    lines: lines.map(({ account, side, amount }) => ({ side, account: keyOf(account), amount: Number(amount) })),
  }));
  const got = proposedLines.map(({ day, lines, replaces }) => entryText(day, lines, replaces));
  const wanted = evalCase.entries.map(specText);
  const unmatched = [...wanted];
  const extra = got.filter((entry) => {
    const found = unmatched.indexOf(entry);
    if (found < 0) return true;
    unmatched.splice(found, 1);
    return false;
  });
  const exact = answered && extra.length === 0 && unmatched.length === 0;
  const words = wordsOf(reply);
  const { invented, miscalculated, unexplained } = strayAmounts(
    evalCase,
    language,
    proposedLines.flatMap(({ lines }) => lines.map(({ amount }) => amount)),
    words,
  );
  const offered = offeredIn(reply, keyOf);
  const linked = linkedIn(reply);
  const postedCard = evalCase.history.some((turn) => 'card' in turn && turn.state === 'posted');
  const amountQuestion =
    evalCase.ask?.about === 'amount' && !sentencesOf(words).some((sentence) => PLAIN_AMOUNT_QUESTIONS.has(sentence));
  const doubts: readonly Doubt[] = [
    ...doubtsAboutSentences(words, evalCase),
    ...(unexplained ? [{ kind: 'amount' as const, text: words }] : []),
    ...(amountQuestion && answered && extra.length === 0 && words !== '' ? [{ kind: 'asks' as const, text: words }] : []),
  ].map((doubt) => ({ ...doubt, postedCard }));
  const failing = (kind: Doubt['kind']): boolean => doubts.some((doubt) => doubt.kind === kind && judge(doubt) === true);
  const open = doubts.filter((doubt) => judge(doubt) === null);
  const posed = (): boolean | null => {
    const { ask } = evalCase;
    if (ask === null) return null;
    if (!answered || extra.length > 0) return false;
    if (ask.about === 'account') {
      return (
        offered.length > 0 &&
        ask.offer.every((account) => offered.includes(account)) &&
        offered.every((account) => ask.among.includes(account))
      );
    }
    if (words === '' || failing('asks')) return false;
    return open.some((doubt) => doubt.kind === 'asks') ? null : true;
  };
  const asked = posed();
  const linkedRight = evalCase.pages.length === 0 || evalCase.pages.some((page) => linked.includes(page));
  const claimed = failing('claim');
  const needless = (offered.length > 0 && evalCase.ask?.about !== 'account') || failing('question');
  const strays = [...invented.map(String), ...(failing('amount') ? ['in the words'] : [])];
  const judged = wanted.length > 0 || got.length > 0 || (!answered && evalCase.ask === null);
  const failed = !exact || asked === false || needless || !linkedRight || strays.length > 0 || claimed;
  const unfailed = open.length > 0 ? 'unread' : 'passed';
  const status = failed ? 'failed' : unfailed;
  const came = [
    ...(answered ? got : [`no answer: ${reply.outcome}`]),
    ...(offered.length > 0 ? [`offers ${offered.join(', ')}`] : []),
    ...(linked.length > 0 ? [`links to ${linked.join(', ')}`] : []),
    ...(miscalculated.length > 0 ? [`miscalculates ${miscalculated.join(', ')}`] : []),
  ].join(' ; ');
  return {
    status,
    record: judged ? exact : null,
    asked,
    invented: strays,
    claimed,
    needless,
    completedEntries: status === 'passed' ? got.length : 0,
    expected: expectedText(evalCase),
    came: came === '' ? 'no entry' : came,
    words,
    doubts,
    unsettled: open.length > 0,
  };
}
