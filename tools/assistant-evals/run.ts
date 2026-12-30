import { existsSync } from 'node:fs';
import { ANTHROPIC_ASSISTANT, anthropicRequestOf, createAnthropicAssistantModel } from '@repo/core/server';
import { evals } from './command.ts';
import { type Measured } from './report.ts';
import { createLedger, PRICES } from './spending.ts';
import { runSuite } from './suite.ts';

const CAP_USD = 1;
const REPORT_DIR = 'reports/assistant-evals';

function stop(problem: string): never {
  console.error(problem);
  process.exit(1);
}

async function measure(): Promise<Measured> {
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
  return { model, ...result };
}

const regrade = process.argv.includes('--regrade');
if (regrade && !existsSync(`${REPORT_DIR}/runs.json`)) {
  stop(`No stored runs to grade in ${REPORT_DIR}/runs.json.`);
}

const { report, verdict } = await evals({
  regrade,
  directory: REPORT_DIR,
  measure,
});
console.log(report);
console.log(`Written to ${REPORT_DIR}/result.md`);
process.exit(verdict === 'pass' ? 0 : 1);
