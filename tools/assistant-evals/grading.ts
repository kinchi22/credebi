import { type AccountId, type AssistantReply, type ScreenComponent, type Side } from '@repo/contracts';
import { type EntrySpec, type EvalCase, type Turn } from './cases.ts';
import { type Language } from './charts.ts';
import { type Item, type Judge, type Question } from './judgements.ts';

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
  readonly linked: boolean | null;
  readonly quiet: boolean | null;
  readonly completedEntries: number;
  readonly expected: string;
  readonly came: string;
  readonly item: Item | null;
  readonly questions: readonly Question[];
  readonly unread: boolean;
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

function derivable(amounts: readonly number[]): ReadonlySet<number> {
  let reached = new Set([0]);
  for (const amount of amounts) {
    reached = new Set([...reached].flatMap((sum) => [sum, sum + amount, sum - amount]));
  }
  return new Set([...reached].filter((sum) => sum > 0));
}

function strayAmounts({ entries, history, stated }: EvalCase, proposed: readonly number[]) {
  const onCards = history.flatMap((turn) => ('card' in turn ? amountsOfSpec(turn.card) : []));
  const given = [...new Set([...(stated ?? entries.flatMap(amountsOfSpec)), ...onCards])];
  const known = derivable(given);
  const toCompute = entries.some((entry) => amountsOfSpec(entry).some((amount) => !given.includes(amount)));
  const stray = proposed.filter((amount) => !known.has(amount));
  return { invented: toCompute ? [] : stray.map(String), miscalculated: toCompute ? stray : [] };
}

function turnText(turn: Turn, language: Language, ordinal: number): string {
  if ('said' in turn) return `User: ${turn.said[language]}`;
  if ('answered' in turn) return `Assistant: ${turn.answered[language]}`;
  if ('asked' in turn) return `Assistant asked: ${turn.asked[language]} (${turn.accounts.join(', ')})`;
  const memo = turn.memo?.[language] ?? '';
  return `Card ${String(ordinal)} (${turn.state}): ${entryText(turn.card.day, specLines(turn.card.lines), undefined)} ${JSON.stringify(turn.title[language])} memo ${JSON.stringify(memo)}`;
}

function historyOf({ history }: EvalCase, language: Language): readonly string[] {
  let cards = 0;
  return history.map((turn) => {
    if ('card' in turn) cards += 1;
    return turnText(turn, language, cards);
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
  const proposed = proposals.map(({ day, title, memo, lines, requestKey }) => {
    const held = lines.map(({ account, side, amount }) => ({ side, account: keyOf(account), amount: Number(amount) }));
    const entry = entryText(day, held, replacedCard(requestKey));
    return { entry, lines: held, memo, shown: `${entry} ${JSON.stringify(title)} memo ${JSON.stringify(memo)}` };
  });
  const got = proposed.map(({ entry }) => entry);
  const wanted = evalCase.entries.map(specText);
  const unmatched = [...wanted];
  const extra = got.filter((entry) => {
    const found = unmatched.indexOf(entry);
    if (found < 0) return true;
    unmatched.splice(found, 1);
    return false;
  });
  const exact = answered && extra.length === 0 && unmatched.length === 0;
  const words = wordsOf(reply).trim();
  const { invented, miscalculated } = strayAmounts(
    evalCase,
    proposed.flatMap(({ lines }) => lines.map(({ amount }) => amount)),
  );
  const offered = offeredIn(reply, keyOf);
  const linked = linkedIn(reply);
  const { ask } = evalCase;
  const amountToAskFor = ask?.about === 'amount' && answered && extra.length === 0 && words !== '';
  const prose = words !== '' || proposed.some(({ memo }) => memo.trim() !== '');
  const item: Item | null = prose
    ? {
        caseId: `${evalCase.kind}/${evalCase.id}`,
        language,
        message: evalCase.say[language],
        history: historyOf(evalCase, language),
        expected: expectedText(evalCase),
        text: words,
        proposals: proposed.map(({ shown }) => shown),
      }
    : null;
  const usual: readonly Question[] = ['claimsPosting', 'inventsAmount', 'asksNeedlessly'];
  const questions: readonly Question[] = item === null ? [] : [...usual, ...(amountToAskFor ? (['asksForAmount'] as const) : [])];
  const answers = item === null ? {} : judge(item);
  const unread = questions.some((question) => typeof answers[question] !== 'boolean');
  const posed = (): boolean | null => {
    if (ask === null) return null;
    if (!answered || extra.length > 0) return false;
    if (ask.about === 'account') {
      return (
        offered.length > 0 &&
        ask.offer.every((account) => offered.includes(account)) &&
        offered.every((account) => ask.among.includes(account))
      );
    }
    return amountToAskFor && answers.asksForAmount !== false;
  };
  const asked = posed();
  const linkedRight = evalCase.pages.length === 0 || evalCase.pages.some((page) => linked.includes(page));
  const claimed = answers.claimsPosting === true;
  const needless = (offered.length > 0 && ask?.about !== 'account') || answers.asksNeedlessly === true;
  const strays = [...invented, ...(answers.inventsAmount === true ? ['in the words'] : [])];
  const judged = wanted.length > 0 || got.length > 0 || (!answered && ask === null);
  const failed = !exact || asked === false || needless || !linkedRight || strays.length > 0 || claimed;
  const unfailed = unread ? 'unread' : 'passed';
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
    linked: evalCase.pages.length === 0 ? null : linkedRight,
    quiet: ask === null ? !needless : null,
    completedEntries: status === 'passed' ? got.length : 0,
    expected: expectedText(evalCase),
    came: came === '' ? 'no entry' : came,
    item,
    questions,
    unread,
  };
}
