import { ANTHROPIC_ASSISTANT, anthropicRequestOf, createAnthropicAssistantModel } from '@repo/core/server';
import { evals } from './command.ts';
import { type Measured } from './report.ts';
import { createLedger, PRICES } from './spending.ts';
import { runSuite } from './suite.ts';
import { REPORT_DIR } from './summary.ts';

const CAP_USD = 1;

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

const { report, verdict } = await evals({
  regrade: process.argv.includes('--regrade'),
  directory: REPORT_DIR,
  measure,
  requestOf: anthropicRequestOf,
}).catch((error: unknown) => stop(error instanceof Error ? error.message : String(error)));
console.log(report);
console.log(`Written to ${REPORT_DIR}/result.md`);
process.exitCode = verdict === 'pass' ? 0 : 1;
