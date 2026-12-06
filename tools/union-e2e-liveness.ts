import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { parsePositiveInteger } from './gates/positive-integer-env.ts';
import { bin, REPO_ROOT, runGate } from './gates/run-gate.ts';
import { findUnionProblems, type EvidenceFile, type LivenessReport } from './verify-e2e-liveness.ts';

export function collectInventory(repoRoot: string, args: readonly string[] = []): LivenessReport {
  const listed = runGate(
    bin('playwright'),
    ['test', '--list', '--forbid-only', '--reporter=json', ...args],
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

export type UnionArgs = { readonly shards: number; readonly evidence: string };

export function parseUnionArgs(argv: readonly string[]): UnionArgs | undefined {
  try {
    const { values } = parseArgs({
      args: [...argv],
      options: { shards: { type: 'string' }, evidence: { type: 'string' } },
    });
    const shards = parsePositiveInteger(values.shards ?? '');
    return shards === undefined || values.evidence === undefined
      ? undefined
      : { shards, evidence: values.evidence };
  } catch {
    return undefined;
  }
}

const main = (): number => {
  const args = parseUnionArgs(process.argv.slice(2));
  if (args === undefined) {
    console.error('Usage: union-e2e-liveness.ts --shards <N> --evidence <directory>');
    return 2;
  }

  const problems = findUnionProblems(
    collectInventory(REPO_ROOT).suites,
    readEvidence(path.resolve(args.evidence)),
    args.shards,
  );
  if (problems.length > 0) {
    console.error(`E2E liveness is not proven by the union of ${String(args.shards)} shards:`);
    for (const problem of problems) console.error(`  ${problem}`);
    return 1;
  }
  console.log(`E2E liveness holds across all ${String(args.shards)} shards.`);
  return 0;
};

if (process.argv[1] === import.meta.filename) process.exitCode = main();
