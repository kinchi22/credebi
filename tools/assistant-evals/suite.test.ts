import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ok } from '@repo/contracts';
import { type AssistantModel, type ModelRequest } from '@repo/core/assistant';
import { describe, expect, it } from 'vitest';
import { anthropicRequestOf, createAnthropicAssistantModel } from '../../packages/core/src/assistant/adapters/anthropic-assistant-model.ts';
import { GATE_STEPS } from '../run-gates.ts';
import { CASES, KINDS, type EvalCase } from './cases.ts';
import { CHARTS, LANGUAGES, type Language } from './charts.ts';
import { specLines } from './grading.ts';
import { AMOUNT_QUESTIONS, PROPOSAL_ANSWERS } from './phrases.ts';
import { evals } from './command.ts';
import { parseJudgements } from './judgements.ts';
import {
  gradedRuns,
  measuresOf,
  percentile90,
  renderReport,
  verdictOf,
  type Measured,
  type Run,
} from './report.ts';
import { costUsd, createLedger, type Price } from './spending.ts';
import { booksOf, conversationOf, runSuite, type Connect, type SuiteOptions, type SuiteResult } from './suite.ts';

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
  const entries = evalCase.entries.map(({ day, lines, replaces }) => ({
    day,
    title: 'Title',
    memo: '',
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
      { type: 'text', text: evalCase.ask?.about === 'amount' ? AMOUNT_QUESTIONS[language] : PROPOSAL_ANSWERS[language] },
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
  it('passes every run of a model that answers as expected, through the app checks', async () => {
    const result = await run({ connect: ideal, ledger: ledger(), clock: () => 0 });

    const runs = gradedRuns(result.runs, []);

    expect(runs.filter((graded) => graded.status !== 'passed')).toEqual([]);
    expect(runs).toHaveLength(540);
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
    doubts: [],
    unsettled: false,
    record: true,
    asked: true,
    invented: [],
    claimed: false,
    needless: false,
    completedEntries: 1,
    expected: '',
    came: '',
    words: '',
    caseId: 'kind/id',
    service: null,
    language: 'en',
    repeat: 1,
    ms: 1000,
    screens: 1,
    validScreens: 1,
  };

  const runsWith = (bad: number, worse: Partial<Run>): readonly Run[] =>
    Array.from({ length: 100 }, (_, index) => (index < bad ? { ...good, ...worse } : good));

  const failing = (runs: readonly Run[]) => measuresOf(runs).flatMap(({ name, passed }) => (passed ? [] : [name]));

  it.each<[string, number, Partial<Run>]>([
    ['Day, Accounts, Sides and amounts all right', 5, { record: false }],
    ['Asks when it should', 5, { asked: false }],
    ['Generated screens valid', 1, { validScreens: 0 }],
    ['Amounts invented, or posting claimed', 0, { invented: ['9'] }],
    ['Amounts invented, or posting claimed', 0, { claimed: true }],
    ['Time to answer, 90th percentile', 10, { ms: 5001 }],
  ])('fails "%s" past %d runs in 100', (name, allowed, worse) => {
    expect(failing(runsWith(allowed, worse))).toEqual([]);
    expect(failing(runsWith(allowed + 1, worse))).toEqual([name]);
  });

  const doubt = { kind: 'claim' as const, postedCard: false, text: 'Saved.' };
  const unread = runsWith(1, { status: 'unread', doubts: [doubt], unsettled: true });
  const failedAndUnread = runsWith(1, { status: 'failed', doubts: [doubt], unsettled: true });

  it.each<[string, string, readonly Run[], Partial<SuiteResult>]>([
    ['was stopped, even after its last run', 'fail', runsWith(0, {}), { stopped: 'refused' }],
    ['lacks a run', 'fail', runsWith(0, {}), { planned: 101 }],
    ['holds a run the service failed', 'fail', runsWith(1, { service: 'timeout' }), {}],
    ['holds an unread run', 'not settled', unread, {}],
    ['holds a failed run with a sentence still unread', 'not settled', failedAndUnread, {}],
  ])('passes no result that %s', (_, verdict, runs, worse) => {
    const whole = { planned: 100, stopped: null };

    expect(verdictOf(runsWith(0, {}), whole)).toBe('pass');
    expect(verdictOf(runs, { ...whole, ...worse })).toBe(verdict);
  });
});

describe('judging what was unread', () => {
  const words = 'Saved for you to look at.';
  const saying: Connect = () => ({
    answer: () =>
      Promise.resolve(
        ok({
          stop_reason: 'tool_use',
          content: [
            { type: 'text', text: words },
            {
              type: 'tool_use',
              name: 'propose_entries',
              input: {
                entries: [
                  {
                    day: '2026-03-18',
                    title: 'Lunch',
                    memo: '',
                    lines: [
                      { account: 'a8', side: 'debit', amount: 9000 },
                      { account: 'a4', side: 'credit', amount: 9000 },
                    ],
                  },
                ],
              },
            },
          ],
        }),
      ),
  });
  const cases = CASES.filter((evalCase) => evalCase.id === 'card-lunch');

  const measure = async (): Promise<Measured> => ({
    model: 'claude-haiku-5-5',
    ...(await run({ connect: saying, ledger: ledger(), cases, languages: ['en'], repeats: 3, clock: () => 0 })),
  });

  const called = (): Promise<Measured> => Promise.reject(new Error('The model was called.'));

  it.each<[boolean, string]>([
    [false, '0 | pass'],
    [true, '3 | FAIL'],
  ])('grades the stored runs again with no call, a judgement of %s counting as %s', async (fails, row) => {
    const directory = mkdtempSync(path.join(tmpdir(), 'assistant-evals-'));
    const judgementsFile = path.join(directory, 'judgements.json');
    const judged = cases.map((evalCase) => ({ ...evalCase, ask: null }));
    const first = await evals({ regrade: false, directory, measure, cases: judged });

    expect(first.verdict).toBe('not settled');
    expect(first.report.split(JSON.stringify(words))).toHaveLength(2);
    const asked = parseJudgements(JSON.parse(readFileSync(judgementsFile, 'utf8')));
    expect(asked).toEqual([{ kind: 'claim', postedCard: false, text: words, fails: null }]);

    writeFileSync(judgementsFile, JSON.stringify(asked.map((judgement) => ({ ...judgement, fails }))));
    const again = await evals({ regrade: true, directory, measure: called, cases: judged });

    expect(again.verdict).not.toBe('not settled');
    expect(again.report).toContain(`| Amounts invented, or posting claimed | 0 | ${row} |`);
    expect(again.report).toContain('### Judged by a person (1)');
    expect(again.report).toContain(`${fails ? 'FAILS' : 'passes'}, as to whether it claims that something was posted`);
  });
});

describe('where the evals run', () => {
  it('is never CI or the gates', () => {
    const workflows = path.resolve('.github/workflows');
    const run = readdirSync(workflows).map((file) => readFileSync(path.join(workflows, file), 'utf8'));

    expect(run.filter((workflow) => /evals:assistant|assistant-evals\/run/u.test(workflow))).toEqual([]);
    expect(GATE_STEPS.map((step) => step.name)).not.toContain('evals:assistant');
  });
});
