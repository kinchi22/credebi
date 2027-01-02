import { createHash } from 'node:crypto';
import {
  accountIdSchema,
  assistantConversationSchema,
  domainError,
  entryIdSchema,
  err,
  modelAnswerSchema,
  ok,
  userIdSchema,
  type AccountId,
  type AssistantConversationInput,
  type AssistantReply,
  type ConversationTurn,
  type Money,
} from '@repo/contracts';
import { type Account } from '@repo/core/accounts';
import {
  createSendAssistantMessage,
  modelRequestOf,
  screenOf,
  screensOf,
  type AssistantModel,
  type ModelRequest,
  type RefusedAnswer,
  type RefusedTry,
} from '@repo/core/assistant';
import { type Logger } from '@repo/core/logging';
import { money } from '@repo/core/money';
import { CASES, TODAY, type EvalCase, type Turn } from './cases.ts';
import { CHARTS, LANGUAGES, type Language } from './charts.ts';
import { cardKey, specLines } from './grading.ts';
import { type Ledger, type Tokens } from './spending.ts';

export type Connect = (logger: Logger, fetching: typeof fetch) => AssistantModel;

export type RequestOf = (request: ModelRequest, refused: readonly RefusedAnswer[]) => object;

export type StoredTry = RefusedTry & { readonly screenFault: string | null };

export type Answered = {
  readonly caseId: string;
  readonly language: Language;
  readonly repeat: number;
  readonly reply: AssistantReply;
  readonly ms: number;
  readonly screens: number;
  readonly validScreens: number;
  readonly refused: readonly StoredTry[];
  readonly service: string | null;
  readonly noAnswer: string | null;
};

export type SuiteResult = {
  readonly planned: number;
  readonly runs: readonly Answered[];
  readonly tokens: Tokens;
  readonly spentUsd: number;
  readonly stopped: string | null;
};

export type SuiteOptions = {
  readonly connect: Connect;
  readonly requestOf: RequestOf;
  readonly ledger: Ledger;
  readonly fetching?: typeof fetch;
  readonly cases?: readonly EvalCase[];
  readonly languages?: readonly Language[];
  readonly repeats?: number;
  readonly concurrency?: number;
  readonly clock?: () => number;
};

export const REPEATS = 3;

const USER = userIdSchema.parse('01920000-0000-7000-8000-00000000aaaa');
const NOW = new Date(`${TODAY}T12:00:00Z`);
const OVERHEAD_TOKENS = 2000;

export const caseIdOf = ({ kind, id }: EvalCase): string => `${kind}/${id}`;

const numbered = (ordinal: number): string => `01920000-0000-7000-8000-${String(ordinal).padStart(12, '0')}`;

export const amountOf = (value: number): Money => {
  const made = money(value);
  if (!made.ok) throw new Error(made.error.message);
  return made.value;
};

export type Books = {
  readonly chart: readonly Account[];
  readonly idOf: (key: string) => AccountId;
  readonly keyOf: (id: AccountId) => string;
};

export function booksOf({ chart }: EvalCase, language: Language): Books {
  const held = CHARTS[chart].map((account, index) => ({ ...account, id: accountIdSchema.parse(numbered(index + 1)) }));
  const ids = new Map(held.map(({ key, id }) => [key, id]));
  const keys = new Map(held.map(({ key, id }) => [id, key]));
  return {
    chart: held.map(({ id, accountType, name, description }, position) => ({
      id,
      accountType,
      groupId: null,
      name: name[language],
      description: description?.[language] ?? null,
      position,
      activeFrom: '2020-01-01',
      activeUntil: null,
      fixed: false,
    })),
    idOf: (key) => {
      const id = ids.get(key);
      if (id === undefined) throw new Error(`The chart "${chart}" has no Account "${key}".`);
      return id;
    },
    keyOf: (id) => keys.get(id) ?? id,
  };
}

const linesOf = (lines: string, { idOf }: Books) =>
  specLines(lines).map(({ side, account, amount }) => ({ side, account: idOf(account), amount: amountOf(amount) }));

export function conversationOf(evalCase: EvalCase, language: Language, books: Books): AssistantConversationInput {
  let cards = 0;
  const turnOf = (turn: Turn): ConversationTurn => {
    if ('said' in turn) return { kind: 'said', text: turn.said[language] };
    if ('answered' in turn) return { kind: 'answered', text: turn.answered[language] };
    if ('asked' in turn) {
      return { kind: 'shown', text: turn.asked[language], accounts: turn.accounts.map(books.idOf), pages: [] };
    }
    cards += 1;
    return {
      kind: 'proposed',
      requestKey: cardKey(cards),
      state: turn.state,
      day: turn.card.day,
      title: turn.title[language],
      memo: turn.memo?.[language] ?? '',
      lines: linesOf(turn.card.lines, books),
    };
  };
  return assistantConversationSchema.parse({
    today: TODAY,
    turns: [...evalCase.history.map(turnOf), { kind: 'said', text: evalCase.say[language] }],
  });
}

const titledOf = ({ titled }: EvalCase, language: Language, books: Books) =>
  titled.map(({ title, lines }, index) => ({
    id: entryIdSchema.parse(numbered(index + 1)),
    title: title[language],
    createdAt: NOW,
    lines: linesOf(lines, books),
  }));

export function fingerprintOf(cases: readonly EvalCase[], requestOf: RequestOf): string {
  const requests = cases.flatMap((evalCase) =>
    LANGUAGES.map((language) => {
      const books = booksOf(evalCase, language);
      const conversation = conversationOf(evalCase, language, books);
      return requestOf(modelRequestOf(conversation, books.chart, titledOf(evalCase, language, books)).request, []);
    }),
  );
  return createHash('sha256').update(JSON.stringify([cases, requests])).digest('hex');
}

type Halt = { reason: string | null };

type Observed = {
  tokens: Tokens;
  screens: number;
  validScreens: number;
  capped: boolean;
  readonly tries: StoredTry[];
  service: string | null;
  noAnswer: string | null;
  readonly calls: Promise<unknown>[];
};

const SERVICE_FAILURES: ReadonlySet<string> = new Set([
  'rate_limited',
  'timeout',
  'provider_error',
  'key_refused',
  'credit_spent',
]);

const boundOf = (sent: object): number => Buffer.byteLength(JSON.stringify(sent), 'utf8') + OVERHEAD_TOKENS;

function countScreens(raw: unknown, accountOf: ReadonlyMap<string, AccountId>, books: Books, observed: Observed): void {
  const answer = modelAnswerSchema.safeParse(raw);
  if (answer.success) {
    const shown = screensOf(answer.data).length;
    observed.screens += shown;
    if (shown === 1 && screenOf(answer.data, { accountOf, chart: books.chart }).ok) observed.validScreens += 1;
    return;
  }
  const content = (raw as { content?: unknown }).content;
  observed.screens += (Array.isArray(content) ? content : []).filter(
    (block) => (block as { name?: unknown }).name === 'show_screen',
  ).length;
}

function screenFaultOf(
  { answer, reason }: RefusedTry,
  accountOf: ReadonlyMap<string, AccountId>,
  books: Books,
): string | null {
  const read = modelAnswerSchema.safeParse(answer);
  if (!read.success) return null;
  const screen = screenOf(read.data, { accountOf, chart: books.chart });
  return screen.ok || screen.error.message === reason ? null : screen.error.message;
}

function meteredModel(
  { connect, requestOf, ledger, fetching = fetch }: SuiteOptions,
  books: Books,
  accountOf: ReadonlyMap<string, AccountId>,
  observed: Observed,
  halt: Halt,
): AssistantModel {
  return {
    answer: (request, refused, signal) => {
      const reservation =
        halt.reason === null
          ? ledger.reserve(boundOf(requestOf(request, refused)))
          : null;
      if (reservation === null) {
        halt.reason ??= 'The next call could have taken the spending over the cap.';
        observed.capped = true;
        return Promise.resolve(err(domainError('DEPENDENCY_UNAVAILABLE', halt.reason)));
      }
      let usage: Tokens | null = null;
      let answered = 0;
      let unknown = 0;
      const counting: typeof fetch = async (input, init) => {
        let response: Response;
        try {
          response = await fetching(input, init);
        } catch (error) {
          unknown += 1;
          throw error;
        }
        if (response.ok) answered += 1;
        else if (response.status >= 500) unknown += 1;
        else if (response.status !== 429) {
          halt.reason ??= `Anthropic answered ${String(response.status)}: ${(await response.clone().text()).slice(0, 500)}`;
        }
        return response;
      };
      const note = (fields: Parameters<Logger['info']>[0]): void => {
        const { inputTokens, outputTokens, outcome } = fields;
        if (typeof outcome === 'string' && outcome !== 'answered') {
          observed.noAnswer = outcome;
          if (SERVICE_FAILURES.has(outcome)) observed.service = outcome;
        }
        if (typeof inputTokens === 'number' && typeof outputTokens === 'number') {
          usage = { input: inputTokens, output: outputTokens };
          observed.tokens = {
            input: observed.tokens.input + inputTokens,
            output: observed.tokens.output + outputTokens,
          };
        }
      };
      const model = connect({ info: note, warn: note, error: note }, counting);
      const call = model.answer(request, refused, signal).then((raw) => {
        reservation.settle({ usage, answered, unknown });
        if (raw.ok) countScreens(raw.value, accountOf, books, observed);
        return raw;
      });
      observed.calls.push(call);
      return call;
    },
  };
}

type Job = { readonly evalCase: EvalCase; readonly language: Language; readonly repeat: number };

async function runJob(
  { evalCase, language, repeat }: Job,
  options: SuiteOptions,
  halt: Halt,
): Promise<{ readonly run: Answered | null; readonly tokens: Tokens }> {
  const { clock = () => performance.now() } = options;
  const books = booksOf(evalCase, language);
  const observed: Observed = {
    tokens: { input: 0, output: 0 },
    screens: 0,
    validScreens: 0,
    capped: false,
    tries: [],
    service: null,
    noAnswer: null,
    calls: [],
  };
  let entries = 0;
  let surfaces = 0;
  const conversation = conversationOf(evalCase, language, books);
  const { accountOf } = modelRequestOf(conversation, books.chart, []);
  const send = createSendAssistantMessage({
    access: { isGranted: () => Promise.resolve(ok(true)) },
    available: true,
    accounts: { readChart: () => Promise.resolve(ok({ accounts: books.chart, groups: [] })) },
    entries: { titledEntries: () => Promise.resolve(ok(titledOf(evalCase, language, books))) },
    model: meteredModel(options, books, accountOf, observed, halt),
    usage: { countMessage: () => Promise.resolve(ok({ kind: 'counted' })) },
    newEntryId: () => entryIdSchema.parse(numbered((entries += 1))),
    newSurfaceId: () => `surface-${String((surfaces += 1))}`,
    now: () => NOW,
    onRefused: (tried) => {
      observed.tries.push({ ...tried, screenFault: screenFaultOf(tried, accountOf, books) });
    },
  });
  const startedAt = clock();
  const sent = await send({ userId: USER }, conversation);
  const ms = Math.round(clock() - startedAt);
  await Promise.all(observed.calls);
  if (!sent.ok) throw new Error(sent.error.message);
  if (observed.capped) return { run: null, tokens: observed.tokens };
  const reply = sent.value;
  const unanswered = reply.outcome !== 'answered';
  return {
    tokens: observed.tokens,
    run: {
      caseId: caseIdOf(evalCase),
      language,
      repeat,
      reply,
      ms,
      screens: observed.screens,
      validScreens: observed.validScreens,
      refused: observed.tries,
      service: unanswered ? observed.service : null,
      noAnswer: unanswered ? observed.noAnswer : null,
    },
  };
}

export async function runSuite(options: SuiteOptions): Promise<SuiteResult> {
  const { cases = CASES, languages = LANGUAGES, repeats = REPEATS, concurrency = 4, ledger } = options;
  const jobs: Job[] = [];
  for (let repeat = 1; repeat <= repeats; repeat += 1) {
    for (const evalCase of cases) {
      for (const language of languages) jobs.push({ evalCase, language, repeat });
    }
  }
  const planned = jobs.length;
  const runs: Answered[] = [];
  const halt: Halt = { reason: null };
  let tokens: Tokens = { input: 0, output: 0 };
  const work = async (): Promise<void> => {
    for (let job = jobs.shift(); job !== undefined && halt.reason === null; job = jobs.shift()) {
      const done = await runJob(job, options, halt);
      tokens = { input: tokens.input + done.tokens.input, output: tokens.output + done.tokens.output };
      if (done.run !== null) runs.push(done.run);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, work));
  return { planned, runs, tokens, spentUsd: ledger.spentUsd(), stopped: halt.reason };
}
