import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const MOCK_ONLY_CONFIG = 'fixtures/mutation/stryker.fixture.config.json';
const LOAD_FAILURE_CONFIG = 'fixtures/mutation/load-failure/stryker.fixture.config.json';
const LOAD_FAILURE_REPORT = path.join(REPO_ROOT, 'reports/mutation-fixture/load-failure.json');

const runStryker = (config) =>
  new Promise((resolve, reject) => {
    const child = spawn('pnpm', ['exec', 'stryker', 'run', config], { cwd: REPO_ROOT });
    const chunks = [];
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.stderr.on('data', (chunk) => chunks.push(chunk));
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, output: Buffer.concat(chunks).toString('utf8') }));
  });

const fail = (message, output) => {
  console.error(`mutation gate is NOT alive: ${message}`);
  console.error(output.slice(-4000));
  process.exitCode = 1;
};

const checkMockOnly = ({ status, output }) => {
  if (status === 0) {
    fail('Stryker accepted a test that only asserts on a mock.', output);
  } else if (!/break threshold|under the break threshold|mutation score/i.test(output)) {
    fail('Stryker failed for an unrelated reason.', output);
  } else {
    console.log('mutation gate is alive: Stryker rejected the mock-only test.');
  }
};

const statusOf = (mutants, mutatorName, replacement) =>
  mutants.find((mutant) => mutant.mutatorName === mutatorName && mutant.replacement === replacement)
    ?.status ?? 'absent';

const checkLoadFailure = ({ status, output }) => {
  if (status !== 0 || !existsSync(LOAD_FAILURE_REPORT)) {
    fail('Stryker did not finish on the load-failure fixture, or wrote no report.', output);
    return;
  }

  const report = JSON.parse(readFileSync(LOAD_FAILURE_REPORT, 'utf8'));
  const mutants = Object.values(report.files).flatMap((file) => file.mutants);
  const atLoad = statusOf(mutants, 'StringLiteral', '""');
  const unnoticed = statusOf(mutants, 'EqualityOperator', 'balanceMinor <= 0');

  if (atLoad !== 'RuntimeError') {
    fail(`a mutant that breaks the module at load is ${atLoad}, not RuntimeError.`, output);
  } else if (unnoticed !== 'Survived') {
    fail(`a mutant no test notices is ${unnoticed}, not Survived.`, output);
  } else {
    console.log('mutation gate is alive: a load failure is an error, an unnoticed mutant survives.');
  }
};

rmSync(LOAD_FAILURE_REPORT, { force: true });

const [mockOnly, loadFailure] = await Promise.all([
  runStryker(MOCK_ONLY_CONFIG),
  runStryker(LOAD_FAILURE_CONFIG),
]);

checkMockOnly(mockOnly);
checkLoadFailure(loadFailure);
