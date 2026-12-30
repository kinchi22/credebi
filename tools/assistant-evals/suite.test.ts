import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ok } from '@repo/contracts';
import { type AssistantModel, type ModelRequest } from '@repo/core/assistant';
import { describe, expect, it } from 'vitest';
import { createAnthropicAssistantModel } from '../../packages/core/src/assistant/adapters/anthropic-assistant-model.ts';
import { GATE_STEPS } from '../run-gates.ts';
import { CASES, KINDS, type EvalCase } from './cases.ts';
import { CHARTS, LANGUAGES, type Language } from './charts.ts';
import { specLines } from './grading.ts';
import { AMOUNT_QUESTIONS } from './phrases.ts';
import { measuresOf, passes, percentile90, renderReport } from './report.ts';
import { costUsd, createLedger, PRICES, type Price } from './spending.ts';
import { booksOf, conversationOf, runSuite, type Connect } from './suite.ts';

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
      { type: 'text', text: evalCase.ask?.about === 'amount' ? AMOUNT_QUESTIONS[language] : 'Done.' },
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
    const result = await runSuite({ connect: ideal, ledger: ledger(), clock: () => 0 });

    expect(result.runs.filter((run) => !run.passed)).toEqual([]);
    expect(result.runs).toHaveLength(540);
    expect(result.stopped).toBeNull();
    expect(measuresOf(result.runs).filter((measure) => !measure.passed)).toEqual([]);
    expect(passes(result)).toBe(true);
  });

  const lunch = CASES.filter((evalCase) => evalCase.id === 'card-lunch');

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
    const result = await runSuite({
      connect: real,
      fetching: answering(200, message),
      ledger: ledger(),
      cases: lunch,
      languages: ['en'],
      repeats: 2,
    });

    expect(result.tokens).toEqual({ input: 2000, output: 200 });
    expect(result.spentUsd).toBeCloseTo(costUsd({ input: 2000, output: 200 }, HAIKU), 10);
    expect(renderReport('claude-haiku-5-5', result)).toContain(
      'purchase/card-lunch [en, run 1] expected: 2026-03-18 food 9000 / card 9000. Came: no entry.',
    );
  });

  it('stops before the cap and says so', async () => {
    const dear: Price = { inputPerMillion: 2, outputPerMillion: 10 };
    const result = await runSuite({
      connect: real,
      fetching: answering(200, { ...message, usage: { input_tokens: 4000, output_tokens: 8000 } }),
      ledger: ledger(1, dear),
      cases: lunch,
      languages: ['en'],
      repeats: 50,
    });

    expect(result.spentUsd).toBeLessThan(1);
    expect(result.runs.length).toBeLessThan(result.planned);
    expect(passes(result)).toBe(false);
    expect(renderReport('claude-sonnet-5-6', result)).toContain('**Stopped early:**');
  });

  it('stops at the first request Anthropic refuses and repeats what it said', async () => {
    const result = await runSuite({
      connect: real,
      fetching: answering(400, { type: 'error', error: { type: 'invalid_request_error', message: 'bad schema' } }),
      ledger: ledger(),
      concurrency: 1,
    });

    expect(result.runs).toHaveLength(1);
    expect(result.spentUsd).toBe(0);
    expect(result.stopped).toContain('bad schema');
  });

  it('counts a request that may have been billed at its most', async () => {
    const result = await runSuite({
      connect: real,
      fetching: () => Promise.reject(new Error('socket closed')),
      ledger: ledger(),
      cases: lunch,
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

  it('prices both models the app may use', () => {
    expect(Object.keys(PRICES)).toEqual(['claude-haiku-5-5', 'claude-sonnet-5-6']);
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
