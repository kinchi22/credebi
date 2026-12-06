import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { bin, REPO_ROOT, runGate } from './gates/run-gate.ts';
import { findAggregateProblems, type EvidenceFile, type LivenessReport } from './verify-e2e-liveness.ts';

export function collectInventory(repoRoot: string, configFile?: string):LivenessReport {
  const listed = runGate(
    bin('playwright'),
    [
      'test',
      '--list',
      '--forbid-only',
      '--reporter=json',
      ...(configFile === undefined ? [] : ['--config', configFile]),
    ],
    repoRoot,
  );
  if (listed.status !== 0) {
    throw new Error(`Playwright could not list the specs (exit status ${String(listed.status)}).\n${listed.stderr}`);
  }
  return JSON.parse(listed.stdout) as LivenessReport;
}

export function readEvidence(directory: string): readonly EvidenceFile[] {
  const names = readdirSync(directory).filter((name) => name.endsWith('.json')).sort();
  return names.map((name) => {
    try {
      return { name, content: readFileSync(path.join(directory, name), 'utf8') };
    } catch {
      return { name, content: undefined };
    }
  });
}

const main = (): number => {
  const { values } = parseArgs({
    options: { shards: { type: 'string' }, evidence: { type: 'string' } },
  });
  const shards = Number(values.shards);
  if (!Number.isInteger(shards) || shards < 1 || values.evidence === undefined) {
    console.error('Usage: aggregate-e2e-liveness.ts --shards <N> --evidence <directory>');
    return 2;
  }

  const problems = findAggregateProblems(
    collectInventory(REPO_ROOT).suites,
    readEvidence(path.resolve(values.evidence)),
    shards,
  );
  if (problems.length > 0) {
    console.error(`E2E liveness is not proven by the union of ${String(shards)} shards:`);
    for (const problem of problems) console.error(`  ${problem}`);
    return 1;
  }
  console.log(`E2E liveness holds across all ${String(shards)} shards.`);
  return 0;
};

if (process.argv[1] === import.meta.filename) process.exitCode = main();
