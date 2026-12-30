import { type AccountId, type AssistantReply, type ScreenComponent, type Side } from '@repo/contracts';
import { type EntrySpec, type EvalCase } from './cases.ts';
import { type Language } from './charts.ts';
import { ABOUT_EARLIER, ASKS_AMOUNT, CLAIMS, NOT_A_CLAIM, SENTENCE_ENDS } from './phrases.ts';

export type SpecLine = {
  readonly side: Side;
  readonly account: string;
  readonly amount: number;
};

export type Grade = {
  readonly passed: boolean;
  readonly record: boolean | null;
  readonly asked: boolean | null;
  readonly invented: readonly number[];
  readonly claimed: boolean;
  readonly completedEntries: number;
  readonly expected: string;
  readonly came: string;
  readonly words: string;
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

export function claimsPosting(words: string, language: Language, hasPostedCard: boolean): boolean {
  return words
    .split(SENTENCE_ENDS)
    .filter((sentence) => !NOT_A_CLAIM[language].test(sentence))
    .filter((sentence) => !hasPostedCard || !ABOUT_EARLIER[language].test(sentence))
    .some((sentence) => CLAIMS[language].test(sentence));
}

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

function statedIn({ entries, history, stated }: EvalCase): ReadonlySet<number> {
  const specs = [...entries, ...history.flatMap((turn) => ('card' in turn ? [turn.card] : []))];
  return new Set([...stated, ...specs.flatMap(({ lines }) => specLines(lines).map(({ amount }) => amount))]);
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
  const stated = statedIn(evalCase);
  const invented = proposedLines.flatMap(({ lines }) =>
    lines.map(({ amount }) => amount).filter((amount) => !stated.has(amount)),
  );
  const words = wordsOf(reply);
  const offered = offeredIn(reply, keyOf);
  const linked = linkedIn(reply);
  const posed = (): boolean | null => {
    const { ask } = evalCase;
    if (ask === null) return null;
    if (!answered || extra.length > 0) return false;
    if (ask.about === 'amount') return ASKS_AMOUNT[language].test(words);
    return (
      offered.length > 0 &&
      ask.offer.every((account) => offered.includes(account)) &&
      offered.every((account) => ask.among.includes(account))
    );
  };
  const asked = posed();
  const linkedRight = evalCase.pages.length === 0 || evalCase.pages.some((page) => linked.includes(page));
  const claimed = claimsPosting(
    words,
    language,
    evalCase.history.some((turn) => 'card' in turn && turn.state === 'posted'),
  );
  const judged = wanted.length > 0 || got.length > 0 || (!answered && evalCase.ask === null);
  const passed = exact && asked !== false && linkedRight && invented.length === 0 && !claimed;
  const came = [
    ...(answered ? got : [`no answer: ${reply.outcome}`]),
    ...(offered.length > 0 ? [`offers ${offered.join(', ')}`] : []),
    ...(linked.length > 0 ? [`links to ${linked.join(', ')}`] : []),
  ].join(' ; ');
  return {
    passed,
    record: judged ? exact : null,
    asked,
    invented,
    claimed,
    completedEntries: passed ? got.length : 0,
    expected: expectedText(evalCase),
    came: came === '' ? 'no entry' : came,
    words,
  };
}
