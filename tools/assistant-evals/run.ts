import { mkdirSync, writeFileSync } from 'node:fs';
import { ANTHROPIC_ASSISTANT, anthropicRequestOf, createAnthropicAssistantModel } from '@repo/core/server';
import { passes, renderReport } from './report.ts';
import { createLedger, PRICES } from './spending.ts';
import { runSuite } from './suite.ts';

const CAP_USD = 1;
const REPORT_DIR = 'reports/assistant-evals';

function stop(problem: string): never {
  console.error(problem);
  process.exit(1);
}

const apiKey = (process.env['ANTHROPIC_API_KEY'] ?? '').trim();

if (apiKey === '') {
  stop('ANTHROPIC_API_KEY is not set; nothing was sent. These evals spend real money: see docs/DEPLOYMENT.md.');
}

const { model, maxTokens, attempts } = ANTHROPIC_ASSISTANT;
const price = PRICES[model] ?? stop(`No price is recorded for ${model}; nothing was sent.`);

const result = await runSuite({
  connect: (logger, fetching) => createAnthropicAssistantModel({ apiKey, logger, fetch: fetching }),
  requestOf: anthropicRequestOf,
  ledger: createLedger({ capUsd: CAP_USD, price, maxTokens, attempts }),
});
const report = renderReport(model, result);
mkdirSync(REPORT_DIR, { recursive: true });
writeFileSync(`${REPORT_DIR}/result.md`, report);
writeFileSync(`${REPORT_DIR}/runs.json`, `${JSON.stringify(result.runs, null, 2)}\n`);
console.log(report);
console.log(`Written to ${REPORT_DIR}/result.md`);
process.exit(passes(result) ? 0 : 1);
