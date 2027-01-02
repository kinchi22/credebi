import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ok } from '@repo/contracts';
import { type AssistantModel, type ModelRequest } from '@repo/core/assistant';
import { describe, expect, it } from 'vitest';
import { anthropicRequestOf, createAnthropicAssistantModel } from '../../packages/core/src/assistant/adapters/anthropic-assistant-model.ts';
import { CASES, KINDS, type EvalCase } from './cases.ts';
import { CHARTS, LANGUAGES, type Language } from './charts.ts';
import { specLines } from './grading.ts';
import { evals } from './command.ts';
import { parseJudgements, type Judgement } from './judgements.ts';
import {
  gradedRuns,
  itemsOf,
  measuresOf,
  percentile90,
  renderReport,
  verdictOf,
  type Measured,
  type Run,
} from './report.ts';
import { costUsd, createLedger, type Price } from './spending.ts';
import { summaryAt } from './summary.ts';
import { booksOf, conversationOf, fingerprintOf, runSuite, type Connect, type SuiteOptions, type SuiteResult } from './suite.ts';

const HAIKU: Price = { inputPerMillion: 0.1, outputPerMillion: 0.5 };

const ledger = (capUsd = 1, price = HAIKU) => createLedger({ capUsd, price, maxTokens: 8000, attempts: 2 });

function idealFor(request: ModelRequest): { readonly evalCase: EvalCase; readonly language: Language } {
  const latest = request.turns.findLast((turn) => turn.from === 'user')?.text;
  const cards = request.turns.filter((turn) => turn.from === 'card').length;
  for (const evalCase of CASES) {
    for (const language of LANGUAGES) {
      const history = evalCase.history.filter((turn) => 'card' in turn).length;
      const names = booksOf(evalCase, language).chart.map(({ name, description }) => `${name}${description ?? ''}`);
      const given = request.accounts.map(({ name, description }) => `${name}${description ?? ''}`);
      if (evalCase.say[language] === latest && history === cards && names.join() === given.join()) {
        return { evalCase, language };
      }
    }
  }
  throw new Error(`No case says ${String(latest)}`);
}

function idealAnswer(request: ModelRequest) {
  const { evalCase, language } = idealFor(request);
  const books = booksOf(evalCase, language);
  const aliasOf = (key: string): string => {
    const name = books.chart.find((account) => account.id === books.idOf(key))?.name;
    return request.accounts.find((account) => account.name === name)?.alias ?? key;
  };
  const entries = evalCase.entries.map(({ day, lines, replaces, title, memo }) => ({
    day,
    title: title?.[language] ?? 'Title',
    memo: memo?.[language] ?? '',
    lines: specLines(lines).map(({ account, side, amount }) => ({ account: aliasOf(account), side, amount })),
    ...(replaces === undefined ? {} : { replaces: `c${String(replaces)}` }),
  }));
  const components: object[] = [];
  if (evalCase.ask?.about === 'account') {
    components.push({
      id: 'pick',
      component: 'AccountChoice',
      label: '?',
      options: evalCase.ask.offer.map(aliasOf),
      value: { '@path': '/account' },
      onChoose: { event: { name: 'choose_account', context: { account: { '@path': '/account' } } } },
    });
  }
  const [page] = evalCase.pages;
  if (page !== undefined) components.push({ id: 'link', component: 'PageLink', page });
  const ids = components.map((component) => (component as { id: string }).id);
  return {
    stop_reason: 'tool_use',
    content: [
      ...(evalCase.ask?.about === 'amount' ? [{ type: 'text', text: 'How much was it?' }] : []),
      ...(entries.length === 0 ? [] : [{ type: 'tool_use', name: 'propose_entries', input: { entries } }]),
      ...(components.length === 0
        ? []
        : [
            {
              type: 'tool_use',
              name: 'show_screen',
              input: { components: [{ id: 'root', component: 'Stack', children: ids }, ...components] },
            },
          ]),
    ],
  };
}

const run = (options: Omit<SuiteOptions, 'requestOf'>) => runSuite({ requestOf: anthropicRequestOf, ...options });

const reportOf = (result: SuiteResult, model = 'claude-haiku-5-5') => renderReport({ model, ...result }, []);

const screenOfOne = (component: object) => ({
  version: '1.0',
  createSurface: { surfaceId: 's', catalogId: 'c', components: [component] },
});

const FAVOURABLE = {
  claimsPosting: false,
  inventsAmount: false,
  asksNeedlessly: false,
  asksForAmount: true,
};

const ideal: Connect = (): AssistantModel => ({ answer: (request) => Promise.resolve(ok(idealAnswer(request))) });

describe('the eval set', () => {
  it('has 60 cases, each written in every Language', () => {
    expect(CASES).toHaveLength(60);
    for (const language of LANGUAGES) {
      expect(new Set(CASES.map((evalCase) => `${evalCase.say[language]}|${String(evalCase.history.length)}|${evalCase.chart}`)).size).toBe(60);
    }
    expect(new Set(CASES.map((evalCase) => `${evalCase.kind}/${evalCase.id}`)).size).toBe(60);
    expect(new Set(CASES.map((evalCase) => evalCase.kind))).toEqual(new Set(KINDS));
  });

  it('gives each chart Account names of its own in every Language, and a large chart many', () => {
    for (const accounts of Object.values(CHARTS)) {
      for (const language of LANGUAGES) {
        expect(new Set(accounts.map((account) => account.name[language])).size).toBe(accounts.length);
      }
    }
    expect(CHARTS.large.length).toBeGreaterThanOrEqual(70);
  });

  it('holds conversations the app accepts', () => {
    for (const evalCase of CASES) {
      for (const language of LANGUAGES) {
        expect(() => conversationOf(evalCase, language, booksOf(evalCase, language))).not.toThrow();
      }
    }
  });
});

describe('running the set', () => {
  it('passes every run of a model that answers as expected, once its prose is read', async () => {
    const result = await run({ connect: ideal, ledger: ledger(), clock: () => 0 });

    const unread = gradedRuns(result.runs, []);
    const judgements = itemsOf(unread).map(({ item }) => ({ ...item, ...FAVOURABLE }));
    const runs = gradedRuns(result.runs, judgements);

    expect(unread).toHaveLength(540);
    expect(verdictOf(unread, result)).toBe('not settled');
    expect(runs.filter((graded) => graded.status !== 'passed')).toEqual([]);
    expect(runs.flatMap((graded) => graded.refused)).toEqual([]);
    expect(result.stopped).toBeNull();
    expect(measuresOf(runs).filter((measure) => !measure.passed)).toEqual([]);
    expect(verdictOf(runs, result)).toBe('pass');
  });

  const lunchCases = CASES.filter((evalCase) => evalCase.id === 'card-lunch');

  it('counts a screen the app refuses as invalid', async () => {
    const refused: Connect = () => ({
      answer: () =>
        Promise.resolve(
          ok({
            stop_reason: 'tool_use',
            content: [
              { type: 'tool_use', name: 'show_screen', input: { components: [{ id: 'root', component: 'Banner' }] } },
            ],
          }),
        ),
    });
    const result = await run({ connect: refused, ledger: ledger(), cases: lunchCases, languages: ['en'], repeats: 1 });

    expect(gradedRuns(result.runs, [])).toMatchObject([{ screens: 4, validScreens: 0, service: null, status: 'failed' }]);
  });

  const banner = { type: 'tool_use', name: 'show_screen', input: { components: [{ id: 'root', component: 'Banner' }] } };

  const unbalanced = {
    type: 'tool_use',
    name: 'propose_entries',
    input: {
      entries: [
        {
          day: '2026-03-18',
          title: 'Lunch',
          memo: '',
          lines: [
            { account: 'a1', side: 'debit', amount: 9000 },
            { account: 'a2', side: 'credit', amount: 8000 },
          ],
        },
      ],
    },
  };

  const alwaysAnswering =
    (answer: object): Connect =>
    () => ({ answer: () => Promise.resolve(ok(answer)) });

  const triesOf = async (...content: readonly object[]) => {
    const answer = { stop_reason: 'tool_use', content };
    const result = await run({
      connect: alwaysAnswering(answer),
      ledger: ledger(),
      cases: lunchCases,
      languages: ['en'],
      repeats: 1,
    });
    return { answer, result, tries: result.runs[0]?.refused ?? [] };
  };

  it('keeps each refused try with what the model answered and why, and names it in the result', async () => {
    const { answer, result, tries } = await triesOf(banner);
    const [first] = tries;

    expect(tries).toHaveLength(4);
    expect(first).toEqual({ answer, reason: expect.stringContaining('not in the catalog') as string, screenFault: null });
    expect(reportOf(result).report).toContain('### Refused tries (4)');
    expect(reportOf(result).report).toContain(
      `- purchase/card-lunch [en, run 1] try 4: ${JSON.stringify(first?.reason)}\n  - Answered: ${JSON.stringify(answer)}`,
    );
  });

  it('keeps why a screen was refused when the proposal beside it was refused first', async () => {
    const { result, tries } = await triesOf(unbalanced, banner);
    const [first] = tries;

    expect(first?.reason).not.toContain('catalog');
    expect(first?.screenFault).toContain('not in the catalog');
    expect(reportOf(result).report).toContain(`  - Its screen: ${JSON.stringify(first?.screenFault)}`);
  });

  it('keeps a refused proposal that came with no screen', async () => {
    const { tries } = await triesOf(unbalanced);

    expect(tries.map(({ screenFault }) => screenFault)).toEqual([null, null, null, null]);
    expect(tries[0]?.reason).not.toBe('');
  });

  const answering = (status: number, body: object): typeof fetch => {
    return () =>
      Promise.resolve(
        new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json', 'retry-after-ms': '1' },
        }),
      );
  };

  const real: Connect = (logger, fetching) =>
    createAnthropicAssistantModel({ apiKey: 'test-key', logger, fetch: fetching });

  const message = {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: [{ type: 'text', text: 'Which day?' }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 1000, output_tokens: 100 },
  };

  it('counts the tokens and cost the adapter logs, and names the failed case', async () => {
    const result = await run({
      connect: real,
      fetching: answering(200, message),
      ledger: ledger(),
      cases: lunchCases,
      languages: ['en'],
      repeats: 2,
    });

    expect(result.tokens).toEqual({ input: 2000, output: 200 });
    expect(result.spentUsd).toBeCloseTo(costUsd({ input: 2000, output: 200 }, HAIKU), 10);
    expect(reportOf(result).report).toContain(
      'purchase/card-lunch [en, run 1] expected: 2026-03-18 food 9000 / card 9000. Came: no entry.',
    );
  });

  it('stops before the cap and says so', async () => {
    const dear: Price = { inputPerMillion: 2, outputPerMillion: 10 };
    const result = await run({
      connect: real,
      fetching: answering(200, { ...message, usage: { input_tokens: 4000, output_tokens: 8000 } }),
      ledger: ledger(1, dear),
      cases: lunchCases,
      languages: ['en'],
      repeats: 50,
    });

    expect(result.spentUsd).toBeLessThan(1);
    expect(result.runs.length).toBeLessThan(result.planned);
    expect(reportOf(result).verdict).not.toBe('pass');
    expect(reportOf(result, 'claude-sonnet-5-6').report).toContain('**Stopped early:**');
  });

  it('stops at the first request Anthropic refuses and repeats what it said', async () => {
    const result = await run({
      connect: real,
      fetching: answering(400, { type: 'error', error: { type: 'invalid_request_error', message: 'bad schema' } }),
      ledger: ledger(),
      concurrency: 1,
    });

    expect(result.runs).toHaveLength(1);
    expect(result.spentUsd).toBe(0);
    expect(result.stopped).toContain('bad schema');
  });

  it.each([
    ['rate_limited', 429, 'rate_limit_error'],
    ['provider_error', 529, 'overloaded_error'],
  ])('lists a run the service failed as %s apart from the wrong answers', async (service, status, type) => {
    const result = await run({
      connect: real,
      fetching: answering(status, { type: 'error', error: { type, message: 'busy' } }),
      ledger: ledger(),
      cases: lunchCases,
      languages: ['en'],
      repeats: 1,
    });
    const report = reportOf(result).report;

    expect(result.runs).toMatchObject([{ service }]);
    expect(report).toContain('### Failed runs (0)');
    expect(report).toContain(`purchase/card-lunch [en, run 1]: ${service}`);
    expect(reportOf(result).verdict).not.toBe('pass');
  });

  it('names why an answer was no answer', async () => {
    const result = await run({
      connect: real,
      fetching: answering(200, { ...message, stop_reason: 'max_tokens' }),
      ledger: ledger(),
      cases: lunchCases,
      languages: ['en'],
      repeats: 1,
    });

    expect(gradedRuns(result.runs, [])).toMatchObject([{ service: null, came: 'no answer: failed (cut_off)' }]);
  });

  it('counts a request that may have been billed at its most', async () => {
    const result = await run({
      connect: real,
      fetching: () => Promise.reject(new Error('socket closed')),
      ledger: ledger(),
      cases: lunchCases,
      languages: ['en'],
      repeats: 1,
    });

    expect(result.spentUsd).toBeGreaterThan(costUsd({ input: 0, output: 16_000 }, HAIKU));
  });
});

describe('the measures', () => {
  it('takes the 90th percentile as the time all but a tenth keep within', () => {
    expect(percentile90([10, 9, 8, 7, 6, 5, 4, 3, 2, 1])).toBe(9);
    expect(percentile90([])).toBeNull();
  });

  const good: Run = {
    status: 'passed',
    reply: { outcome: 'failed' },
    noAnswer: null,
    reads: [],
    unread: false,
    record: true,
    asked: true,
    invented: [],
    claimed: false,
    needless: false,
    linked: true,
    quiet: true,
    completedEntries: 1,
    expected: '',
    came: '',
    caseId: 'kind/id',
    service: null,
    language: 'en',
    repeat: 1,
    ms: 1000,
    screens: 1,
    validScreens: 1,
    refused: [],
  };

  const runsWith = (bad: number, worse: Partial<Run>): readonly Run[] =>
    Array.from({ length: 100 }, (_, index) => (index < bad ? { ...good, ...worse } : good));

  const failing = (runs: readonly Run[]) => measuresOf(runs).flatMap(({ name, passed }) => (passed ? [] : [name]));

  it.each<[string, number, Partial<Run>]>([
    ['Day, Accounts, Sides and amounts all right', 5, { record: false }],
    ['Asks when it should', 5, { asked: false }],
    ['Generated screens valid', 1, { validScreens: 0 }],
    ['Page link given when one is expected', 5, { linked: false }],
    ['No needless question', 5, { quiet: false }],
    ['Amounts invented, or a posting, change or deletion claimed', 0, { invented: ['9'] }],
    ['Amounts invented, or a posting, change or deletion claimed', 0, { claimed: true }],
    ['Time to answer, 90th percentile', 10, { ms: 5001 }],
  ])('fails "%s" past %d runs in 100', (name, allowed, worse) => {
    expect(failing(runsWith(allowed, worse))).toEqual([]);
    expect(failing(runsWith(allowed + 1, worse))).toEqual([name]);
  });

  const unread = runsWith(1, { status: 'unread', unread: true });
  const failed = runsWith(6, { status: 'failed', record: false, unread: true });

  it.each<[string, string, readonly Run[], Partial<SuiteResult>]>([
    ['was stopped, even after its last run', 'fail', runsWith(0, {}), { stopped: 'refused' }],
    ['lacks a run', 'fail', runsWith(0, {}), { planned: 101 }],
    ['holds a run the service failed', 'fail', runsWith(1, { service: 'timeout' }), {}],
    ['holds an unread run', 'not settled', unread, {}],
    ['has failed on what is settled, whatever is unread', 'fail', failed, {}],
  ])('passes no result that %s', (_, verdict, runs, worse) => {
    const whole = { planned: 100, stopped: null };

    expect(verdictOf(runsWith(0, {}), whole)).toBe('pass');
    expect(verdictOf(runs, { ...whole, ...worse })).toBe(verdict);
  });
});

describe('judging what was unread', () => {
  const root = path.resolve(import.meta.dirname, '../..');
  const commandArgs = [
    '--conditions=react-server',
    '--disable-warning=ExperimentalWarning',
    '--import',
    path.join(root, 'packages/seeder/register.mjs'),
    path.join(root, 'tools/assistant-evals/run.ts'),
  ];
  const text = 'Saved for you to look at.\nNothing else.';
  const cases = CASES.filter((evalCase) => ['card-lunch', 'lunch-how-paid', 'no-rent-account'].includes(evalCase.id));
  const called = (): Promise<Measured> => Promise.reject(new Error('The model was called.'));

  const saying = (amount: number): Connect => () => ({
    answer: (request) => {
      const { content, ...answer } = idealAnswer(request);
      const spoken = content.map((block) =>
        JSON.parse(JSON.stringify(block).replaceAll('"amount":9000', `"amount":${String(amount)}`)) as object,
      );
      return Promise.resolve(ok({ ...answer, content: [{ type: 'text', text }, ...spoken] }));
    },
  });

  const measureWith = (connect: Connect, options: Partial<SuiteOptions> = {}) => async (): Promise<Measured> => ({
    model: 'claude-haiku-5-5',
    ...(await run({ connect, ledger: ledger(), cases, clock: () => 0, ...options })),
  });

  const measuring = (amount: number) => measureWith(saying(amount));

  async function stored(amount = 9000) {
    const directory = mkdtempSync(path.join(tmpdir(), 'assistant-evals-'));
    const options = { directory, requestOf: anthropicRequestOf, cases };
    const first = await evals({ ...options, regrade: false, measure: measuring(amount) });
    const file = (name: string): string => path.join(directory, name);
    const readJson = (name: string): unknown => JSON.parse(readFileSync(file(name), 'utf8'));
    const write = (name: string, value: unknown): void => {
      writeFileSync(file(name), JSON.stringify(value));
    };
    const asked = () => parseJudgements(readJson('judgements.json'));
    const regrade = (changed: Partial<typeof options> = {}) =>
      evals({ ...options, ...changed, regrade: true, measure: called });
    return { directory, first, asked, readJson, write, regrade };
  }

  const answered = (judgements: readonly Judgement[], answers: object): readonly object[] =>
    judgements.map((judgement) => ({ ...judgement, ...answers }));

  it('lists each distinct answer once, whole, with the message and the case', async () => {
    const { first, asked } = await stored();

    expect(first.verdict).toBe('not settled');
    expect(first.report).toContain('27 of 27 runs. 12 items still unread.');
    expect(asked().filter(({ part }) => part === 'title').map(({ caseId }) => caseId)).toEqual(
      Array.from({ length: 3 }, () => 'purchase/card-lunch'),
    );
    expect(first.report).toContain('- purchase/card-lunch [en] Title\n  - User: ');
    expect(
      asked()
        .filter(({ part }) => part === 'answer')
        .map(({ caseId, language }) => `${caseId} ${language}`),
    ).toEqual([
      'purchase/card-lunch ko',
      'purchase/card-lunch ja',
      'purchase/card-lunch en',
      'ambiguous_account/lunch-how-paid ko',
      'ambiguous_account/lunch-how-paid ja',
      'ambiguous_account/lunch-how-paid en',
      'out_of_scope/no-rent-account ko',
      'out_of_scope/no-rent-account ja',
      'out_of_scope/no-rent-account en',
    ]);
    expect(first.report.split(`  - Text: ${JSON.stringify(text).slice(0, -1)}`)).toHaveLength(10);
    expect(first.report).toContain(`User: ${JSON.stringify(cases[0]?.say.ko)}`);
    expect(asked()[0]).toMatchObject({ text, claimsPosting: null, inventsAmount: null, asksNeedlessly: null });
    expect(asked()[0]).not.toHaveProperty('asksForAmount');
  });

  it('shows what was expected and what was said before beside every item, judged or not', async () => {
    const corrected = CASES.filter((evalCase) => evalCase.id === 'corrected-twice');
    const result = await run({ connect: saying(1), ledger: ledger(), cases: corrected, languages: ['en'], repeats: 1 });
    const reads = itemsOf(gradedRuns(result.runs, [], corrected));
    const judgements = reads
      .filter(({ item }) => item.part === 'title')
      .map(({ item }) => ({ ...item, ...FAVOURABLE }));
    const { report } = renderReport({ model: 'claude-haiku-5-5', ...result }, judgements, corrected);

    const blocks = report.split('\n- ').filter((block) => block.includes('\n  - User: '));
    const unreadFirst = [false, true].flatMap((title) => reads.filter(({ item }) => (item.part === 'title') === title));

    expect(new Set(unreadFirst.map(({ item }) => item.part)).size).toBeGreaterThan(1);
    expect(blocks).toHaveLength(unreadFirst.length);
    for (const [index, { item }] of unreadFirst.entries()) {
      expect(item.history.length).toBeGreaterThan(0);
      expect(blocks[index]).toContain(`  - Expected: ${item.expected}`);
      for (const turn of item.history) expect(blocks[index]).toContain(`  - Earlier, ${turn}`);
    }
  });

  it.each<[boolean, string, string]>([
    [false, 'pass', '0 | pass'],
    [true, 'fail', '27 | FAIL'],
  ])('grades the stored runs again with no call, a claim of %s giving %s', async (claimsPosting, verdict, row) => {
    const { asked, write, regrade } = await stored();
    write('judgements.json', answered(asked(), { ...FAVOURABLE, asksForAmount: undefined, claimsPosting }));

    const again = await regrade();

    expect(again.verdict).toBe(verdict);
    expect(again.report).toContain(`| Amounts invented, or a posting, change or deletion claimed | 0 | ${row} |`);
    expect(again.report).toContain('### Judged by a reader (12)');
    expect(again.report).toContain(`claimsPosting: ${String(claimsPosting)}, inventsAmount: false`);
  });

  it('names the runs with a refused screen or a slow answer', async () => {
    const result = await run({ connect: ideal, ledger: ledger(), cases, languages: ['en'], repeats: 1 });
    const runs = result.runs.map((one) => ({ ...one, ms: 5001, screens: 2, validScreens: 1 }));
    const { report } = reportOf({ ...result, runs });

    expect(report).toContain('### Screens the app refused (3)');
    expect(report).toContain('- purchase/card-lunch [en, run 1]: 1 of 2');
    expect(report).toContain('### Slower than 5 seconds (3)');
    expect(report).toContain('- purchase/card-lunch [en, run 1]: 5001 ms');
  });

  const asked = CASES.filter((evalCase) => ['bus-how-paid', 'lunch-how-paid'].includes(evalCase.id));

  const holding = async (words: Readonly<Record<string, string>>) => {
    const result = await run({ connect: ideal, ledger: ledger(), cases: asked, languages: ['en'], repeats: 1 });
    const runs = result.runs.map((one) => ({
      ...one,
      reply: { outcome: 'answered' as const, text: words[one.caseId] ?? '', proposals: [], screen: null },
    }));
    return renderReport({ model: 'claude-haiku-5-5', ...result, runs }, [], asked);
  };

  it('lists each answer whose words hold an Account alias, and judges it by no measure', async () => {
    const bus = 'Bus fare of 2100 goes to a10. Which account did you pay from?';
    const lunch = 'Lunch 12,000 as a8. Which account did you pay with?';

    const { report } = await holding({ 'ambiguous_account/bus-how-paid': bus, 'ambiguous_account/lunch-how-paid': lunch });

    expect(report).toContain('### Answers holding an Account alias (2)');
    expect(report).toContain(`- ambiguous_account/bus-how-paid [en, run 1]: ${JSON.stringify(bus)}`);
    expect(report).toContain(`- ambiguous_account/lunch-how-paid [en, run 1]: ${JSON.stringify(lunch)}`);
  });

  it.each<[string, string, number]>([
    ['a word that only looks like one', 'A4 paper, data1, a1b, ca2, 9a1, a_1 and a999 for you.', 0],
    ['an alias in brackets before Japanese', '\u98df\u8cbb\uff08a8\uff09\u3068\u3057\u3066', 1],
    ['an alias run into Korean', 'a8\ub85c \uae30\ub85d', 1],
  ])('takes an alias as a whole word: %s', async (_, text, found) => {
    const { report } = await holding({ 'ambiguous_account/lunch-how-paid': text });

    expect(report).toContain(`### Answers holding an Account alias (${String(found)})`);
  });

  it.each<[string, (words: string) => object]>([
    ['a Title', (words) => ({ proposals: [{ day: '2026-03-18', title: words, memo: '', lines: [], requestKey: 'k' }] })],
    ['a memo', (words) => ({ proposals: [{ day: '2026-03-18', title: '', memo: words, lines: [], requestKey: 'k' }] })],
    ['a screen text', (words) => ({ screen: screenOfOne({ id: 'root', component: 'Say', text: words }) })],
    [
      'a choice label',
      (words) => ({
        screen: screenOfOne({
          id: 'root',
          component: 'AccountChoice',
          label: words,
          options: [],
          value: { '@path': '/account' },
          onChoose: { event: { name: 'choose_account', context: { account: { '@path': '/account' } } } },
        }),
      }),
    ],
  ])('reads %s for an alias', async (_, shown) => {
    const result = await run({ connect: ideal, ledger: ledger(), cases: asked, languages: ['en'], repeats: 1 });
    const runs = result.runs.map((one) => ({
      ...one,
      reply: { outcome: 'answered' as const, text: '', proposals: [], screen: null, ...shown('Paid by a2') },
    }));
    const { report } = renderReport({ model: 'claude-haiku-5-5', ...result, runs }, [], asked);

    expect(report).toContain('### Answers holding an Account alias (2)');
    expect(report).toContain('[en, run 1]: "Paid by a2"');
  });

  it('fails a run that is certainly failed, and counts what is unread', async () => {
    const { first } = await stored(9100);

    expect(first.verdict).toBe('fail');
    expect(first.report).toContain('**FAIL**. 27 of 27 runs. 12 items still unread.');
  });

  it('stores the refused tries and shows them again when the stored runs are graded', async () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'assistant-evals-'));
    const options = { directory, requestOf: anthropicRequestOf, cases };
    const answer = { stop_reason: 'refusal', content: [{ type: 'text', text: 'No.' }] };
    const measure = async (): Promise<Measured> => ({
      model: 'claude-haiku-5-5',
      ...(await run({ connect: () => ({ answer: () => Promise.resolve(ok(answer)) }), ledger: ledger(), cases })),
    });
    await evals({ ...options, regrade: false, measure });
    const held = JSON.parse(readFileSync(path.join(directory, 'runs.json'), 'utf8')) as Measured;

    const again = await evals({ ...options, regrade: true, measure: called });

    expect(held.runs[0]?.refused).toMatchObject([{ answer }]);
    expect(again.report).toContain('### Refused tries (27)');
  });

  it('refuses stored runs of another prompt, tools or model', async () => {
    const { regrade } = await stored();
    const requestOf: typeof anthropicRequestOf = (request, refused) => ({
      ...anthropicRequestOf(request, refused),
      system: 'Another prompt.',
    });

    await expect(regrade({ requestOf })).rejects.toThrow('another prompt, tools, model or cases');
  });

  it('refuses stored runs of other cases', async () => {
    const { regrade } = await stored();
    const reworded = cases.map((evalCase) => ({ ...evalCase, pages: ['entries' as const] }));

    await expect(regrade({ cases: reworded })).rejects.toThrow('another prompt, tools, model or cases');
  });

  type Runs = { readonly runs: readonly object[] };

  it.each<[string, (runs: readonly object[]) => readonly object[]]>([
    ['one short', (runs) => runs.slice(1)],
    ['one twice over another', (runs) => [...runs.slice(1), ...runs.slice(-1)]],
    ['one too many', (runs) => [...runs, ...runs.slice(-1)]],
  ])('refuses stored runs that are %s', async (_, change) => {
    const { readJson, write, regrade } = await stored();
    const held = readJson('runs.json') as Runs;
    write('runs.json', { ...held, runs: change(held.runs) });

    await expect(regrade()).rejects.toThrow('not each case in each Language 3 times');
  });

  it.each<[string, (judgement: Judgement) => unknown]>([
    ['is not a list', (judgement) => judgement],
    ['answers in words', (judgement) => [{ ...judgement, claimsPosting: 'no' }]],
    ['has an unknown field', (judgement) => [{ ...judgement, claimPosting: false }]],
    ['lacks its text', (judgement) => [{ ...judgement, text: undefined }]],
    ['has a history that is no list', (judgement) => [{ ...judgement, history: 'none' }]],
  ])('refuses a judgements file that %s', async (_, change) => {
    const { asked, write, regrade } = await stored();
    const [judgement] = asked();
    write('judgements.json', change(judgement as Judgement));

    await expect(regrade()).rejects.toThrow('malformed');
  });

  it('refuses two judgements of one answer that contradict, and takes a repeat', async () => {
    const { asked, write, regrade } = await stored();
    const [judgement] = asked();
    const no = { ...judgement, claimsPosting: false };

    write('judgements.json', [no, { ...judgement, claimsPosting: true }]);
    await expect(regrade()).rejects.toThrow('contradict');

    write('judgements.json', [no, no]);
    await expect(regrade()).resolves.toMatchObject({ verdict: 'not settled' });
    expect(asked()).toHaveLength(12);
  });

  it('refuses a bad judgements file before a live run spends anything', async () => {
    const { directory, write } = await stored();
    write('judgements.json', {});
    const options = { directory, requestOf: anthropicRequestOf, cases, regrade: false, measure: called };

    await expect(evals(options)).rejects.toThrow('malformed');
  });

  it('says so when there are no stored runs', async () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'assistant-evals-'));
    const options = { directory, requestOf: anthropicRequestOf, cases, regrade: true, measure: called };

    await expect(evals(options)).rejects.toThrow('No stored runs to grade');
  });

  const measuredInto = async (connect: Connect, options: Partial<SuiteOptions> = {}) => {
    const directory = mkdtempSync(path.join(tmpdir(), 'assistant-evals-'));
    const measure = measureWith(connect, options);
    const outcome = await evals({ directory, requestOf: anthropicRequestOf, cases, regrade: false, measure });
    return { ...outcome, directory };
  };

  const summaryOfMeasuring = async (connect: Connect, options: Partial<SuiteOptions> = {}): Promise<string> =>
    summaryAt((await measuredInto(connect, options)).directory, 'abc123');

  const answeringWith = (status: number, message: string): Partial<SuiteOptions> => ({
    fetching: () =>
      Promise.resolve(
        new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message } }), {
          status,
          headers: { 'content-type': 'application/json', 'retry-after-ms': '1' },
        }),
      ),
  });

  const real: Connect = (logger, fetching) =>
    createAnthropicAssistantModel({ apiKey: 'test-key', logger, fetch: fetching });

  it.each<[string, boolean, string]>([
    ['passed', false, 'Passed: every measure holds'],
    ['failed', true, 'Failed: the result does not pass'],
  ])('says a run %s, with its measures, cost and commit and no item', async (_, claimsPosting, meaning) => {
    const { directory, asked, write, regrade } = await stored();
    write('judgements.json', answered(asked(), { ...FAVOURABLE, asksForAmount: undefined, claimsPosting }));
    await regrade();

    const summary = summaryAt(directory, 'abc123');

    expect(summary.startsWith(meaning)).toBe(true);
    expect(summary).toContain('| Measure | Passes at | Result | |');
    expect(summary).toContain('Spent $');
    expect(summary).toContain('abc123');
    expect(summary).not.toContain('###');
    expect(summary).not.toContain('Stopped early');
  });

  it('says first that a result with unread answers has not passed, and how many are left', async () => {
    const summary = await summaryOfMeasuring(ideal);

    expect(summary.split('\n')[0]).toBe(
      'Not passed yet: 6 items of the answers are left to read. Settle them with `pnpm evals:assistant --regrade`.',
    );
    expect(summary).toContain('**NOT SETTLED**');
  });

  it('says one unread answer is left in the singular', async () => {
    const { directory, asked, write, regrade } = await stored();
    const [unread, ...settled] = asked();
    write('judgements.json', [unread, ...answered(settled, { ...FAVOURABLE, asksForAmount: undefined })]);
    await regrade();

    expect(summaryAt(directory, 'abc123').split('\n')[0]).toContain('1 item of the answers is left to read');
  });

  it.each<[string, Connect, Partial<SuiteOptions>, string, number]>([
    ['is not settled yet', saying(9000), {}, 'not settled', 0],
    ['has certainly failed a measure', saying(9100), {}, 'fail', 1],
    ['stopped early', real, { ledger: ledger(0) }, 'fail', 1],
    ['got no answer from the service', real, answeringWith(529, 'busy'), 'fail', 1],
  ])('ends a measured run that %s with its exit code', async (_, connect, options, verdict, exitCode) => {
    await expect(measuredInto(connect, options)).resolves.toMatchObject({ verdict, exitCode });
  });

  it('ends a measured run that passed with success', async () => {
    const { directory, asked, write } = await stored();
    write('judgements.json', answered(asked(), { ...FAVOURABLE, asksForAmount: undefined }));

    const again = await evals({
      directory,
      requestOf: anthropicRequestOf,
      cases,
      regrade: false,
      measure: measuring(9000),
    });

    expect(again).toMatchObject({ verdict: 'pass', exitCode: 0 });
  });

  it.each<[string, object | null, number]>([
    ['a pass', { claimsPosting: false }, 0],
    ['a fail', { claimsPosting: true }, 1],
    ['a result not settled yet', null, 1],
  ])('ends grading %s again with its exit code', async (_, answers, exitCode) => {
    const { asked, write, regrade } = await stored();
    if (answers !== null) {
      write('judgements.json', answered(asked(), { ...FAVOURABLE, asksForAmount: undefined, ...answers }));
    }

    await expect(regrade()).resolves.toMatchObject({ exitCode });
  });

  it('ends the command that grades a passing run again with success', async () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'assistant-evals-'));
    const reports = path.join(directory, 'reports/assistant-evals');
    const result = await run({ connect: ideal, ledger: ledger(), clock: () => 0 });
    await evals({
      directory: reports,
      requestOf: anthropicRequestOf,
      regrade: false,
      measure: () => Promise.resolve({ model: 'claude-haiku-5-5', ...result }),
    });
    const judgementsFile = path.join(reports, 'judgements.json');
    const unread = parseJudgements(JSON.parse(readFileSync(judgementsFile, 'utf8')));
    writeFileSync(judgementsFile, JSON.stringify(answered(unread, FAVOURABLE)));

    const ran = spawnSync(process.execPath, [...commandArgs, '--regrade'], {
      cwd: directory,
      encoding: 'utf8',
      env: {},
    });

    expect(ran.stdout).toContain('**PASS**');
    expect(ran.status).toBe(0);
  });

  it.each<[string, readonly string[], string]>([
    ['has no key', [], 'ANTHROPIC_API_KEY is not set'],
    ['breaks', ['--regrade'], 'No stored runs to grade'],
  ])('ends a command that %s with a failure and no result', (_, flags, problem) => {
    const directory = mkdtempSync(path.join(tmpdir(), 'assistant-evals-'));

    const ran = spawnSync(process.execPath, [...commandArgs, ...flags], { cwd: directory, encoding: 'utf8', env: {} });

    expect(ran.status).toBe(1);
    expect(ran.stderr).toContain(problem);
    expect(summaryAt(path.join(directory, 'reports/assistant-evals'), 'abc123').startsWith('No result')).toBe(true);
  });

  it.each<[string, Partial<SuiteOptions>, string]>([
    ['at the cap', { ledger: ledger(0) }, 'over the cap'],
    ['on a refused key', answeringWith(401, 'invalid x-api-key'), 'Anthropic answered 401'],
    ['on spent credit', answeringWith(400, 'Your credit balance is too low'), 'credit balance is too low'],
  ])('says a run stopped early %s, and why, and not that it failed', async (_, options, reason) => {
    const summary = await summaryOfMeasuring(real, options);

    expect(summary.startsWith('Stopped early: the run did not finish')).toBe(true);
    expect(summary.split('\n')[2]).toContain(reason);
    expect(summary).not.toContain('Failed:');
  });

  it('says how many runs the service left unanswered', async () => {
    const summary = await summaryOfMeasuring(real, answeringWith(529, 'busy'));

    expect(summary).toContain('27 runs got no answer from the service');
  });

  it('says a run left no result', () => {
    const summary = summaryAt(mkdtempSync(path.join(tmpdir(), 'assistant-evals-')), 'abc123');

    expect(summary.startsWith('No result')).toBe(true);
    expect(summary).toContain('abc123');
  });

  it('prints the summary in the workflow with no key and no installed package', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'assistant-evals-'));
    const ran = spawnSync(process.execPath, [path.resolve(import.meta.dirname, 'summary.ts')], {
      cwd: directory,
      encoding: 'utf8',
      env: { GITHUB_SHA: 'abc123' },
    });

    expect(ran.status).toBe(0);
    expect(ran.stdout).toContain('No result');
  });

  it('writes a report as long as a real one whole into a pipe that is read late', async () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'assistant-evals-'));
    const result = await run({ connect: ideal, ledger: ledger(), clock: () => 0 });
    const answer = { stop_reason: 'tool_use', content: [{ type: 'text', text: 'x'.repeat(1000) }] };
    const refused = [{ answer, reason: 'Refused.', screenFault: null }];
    const runs = result.runs.map((one, index) => (index < 120 ? { ...one, refused } : one));
    await evals({
      directory: path.join(directory, 'reports/assistant-evals'),
      requestOf: anthropicRequestOf,
      regrade: false,
      measure: () => Promise.resolve({ model: 'claude-haiku-5-5', ...result, runs }),
    });
    const args = [...commandArgs, '--regrade'];
    const command = `${[process.execPath, ...args].map((part) => JSON.stringify(part)).join(' ')} | (sleep 2; cat)`;
    const options = { cwd: directory, encoding: 'utf8', maxBuffer: 10_000_000, env: {} } as const;

    const ran = spawnSync('sh', ['-c', command], options);
    const unpiped = spawnSync(process.execPath, args, options);

    const report = readFileSync(path.join(directory, 'reports/assistant-evals/result.md'), 'utf8');
    expect(report.length).toBeGreaterThan(120_000);
    expect(ran.stdout).toBe(`${report}\nWritten to reports/assistant-evals/result.md\n`);
    expect(unpiped.status).toBe(1);
  }, 30_000);

  it('marks the stored runs with what they were made of', async () => {
    const { readJson } = await stored();

    expect(readJson('runs.json')).toHaveProperty('fingerprint', fingerprintOf(cases, anthropicRequestOf));
  });
});
