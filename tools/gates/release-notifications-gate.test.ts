import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOG, type EventName } from '../discord-notify';
import { REPO_ROOT } from '../run-command';
import { field, jobBlock, required, stepNamed, stepsOf } from './workflow-shape';

const WORKFLOWS = path.join(REPO_ROOT, '.github', 'workflows');
const read = (name: string): string => readFileSync(path.join(WORKFLOWS, name), 'utf8');

const ci = read('ci.yml');
const release = read('production-release.yml');
const candidate = read('candidate-production-smoke.yml');
const promoted = read('promoted-production-smoke.yml');
const e2eBuild = read('e2e-build.yml');

const WEBHOOK = { alert: 'DISCORD_ALERTS_WEBHOOK_URL', info: 'DISCORD_EVENTS_WEBHOOK_URL' } as const;

type Sender = { workflow: string; job: string; step: string; event: EventName; condition: string };

const SENDERS: readonly Sender[] = [
  {
    workflow: release,
    job: 'pending',
    step: 'Announce the migration awaiting approval',
    event: 'Production migration awaiting approval',
    condition: "steps.current.outputs.current == 'true' && steps.find.outputs.pending != 'false'",
  },
  { workflow: release, job: 'migrate', step: 'Announce the applied migration', event: 'Production migration applied', condition: 'success()' },
  { workflow: release, job: 'migrate', step: 'Alert that the migration failed', event: 'Production migration failed', condition: 'failure()' },
  {
    workflow: release,
    job: 'notify-failure',
    step: 'Alert that the release workflow failed',
    event: 'Release workflow failed',
    condition: '',
  },
  {
    workflow: candidate,
    job: 'smoke',
    step: 'Alert that the candidate smoke failed',
    event: 'Candidate smoke failed',
    condition: "failure() && steps.superseded.outputs.superseded != 'true'",
  },
  { workflow: promoted, job: 'smoke', step: 'Alert that the promoted smoke failed', event: 'Promoted smoke failed', condition: 'failure()' },
  {
    workflow: e2eBuild,
    job: 'notify-failure',
    step: 'Alert that the Deployment Check failed',
    event: 'Deployment Check failed',
    condition: "steps.superseded.outputs.superseded != 'true'",
  },
  {
    workflow: ci,
    job: 'notify-production-ready-failure',
    step: 'Alert that the Deployment Check failed',
    event: 'Deployment Check failed',
    condition: "steps.superseded.outputs.superseded != 'true'",
  },
  { workflow: promoted, job: 'smoke', step: 'Announce the completed Promotion', event: 'Promotion completed', condition: 'success()' },
];

const senderIn = (workflow: string): Sender => {
  const found = SENDERS.find((entry) => entry.workflow === workflow && entry.event === 'Deployment Check failed');
  if (found === undefined) throw new Error('the Deployment Check sender is missing');
  return found;
};

const sender = (entry: Sender): string => stepNamed(stepsOf(jobBlock(entry.workflow, entry.job)), entry.step);

describe('the release workflows send Operational events', () => {
  it('sends every event in the catalog from one step of the workflows, and a failed Deployment Check from exactly two', () => {
    const files = readdirSync(WORKFLOWS).filter((name) => /\.ya?ml$/.test(name));
    const counts = Object.fromEntries(
      Object.keys(CATALOG).map((event) => [
        event,
        files.reduce((total, name) => total + read(name).split(`--event '${event}'`).length - 1, 0),
      ]),
    );

    expect(counts).toEqual(
      Object.fromEntries(Object.keys(CATALOG).map((event) => [event, event === 'Deployment Check failed' ? 2 : 1])),
    );
  });

  it.each(SENDERS)('sends "$event" from $job under its condition', (entry) => {
    const step = sender(entry);

    expect(step).toContain(`--event '${entry.event}' --severity ${CATALOG[entry.event]}`);
    expect(field(step, 'if') ?? '').toBe(entry.condition);
    expect(field(step, 'continue-on-error')).toBe('true');
  });

  it.each(SENDERS)('gives "$event" only the webhook of its severity', (entry) => {
    const step = sender(entry);
    const own = WEBHOOK[CATALOG[entry.event]];
    const other = Object.values(WEBHOOK).filter((name) => name !== own);

    expect(step).toContain(`${own}: \${{ secrets.${own} }}`);
    for (const name of other) expect(step).not.toContain(name);
    expect(step).not.toContain('DISCORD_TEST_WEBHOOK_URL');
  });

  it('alerts that the release failed only when a job other than the migration failed', () => {
    const job = jobBlock(release, 'notify-failure');
    const condition = required(field(job, 'if'), 'the notify-failure condition');

    expect(condition).toContain('always()');
    for (const id of ['select', 'preview', 'pending', 'result', 'compatibility']) {
      expect(condition).toContain(`needs.${id}.result == 'failure'`);
    }
    expect(condition).not.toContain('needs.migrate');
  });

  it('names the commit of the run from the workflows that act on it', () => {
    for (const entry of SENDERS.filter((candidateEntry) => candidateEntry.workflow !== candidate && candidateEntry.workflow !== promoted)) {
      expect(sender(entry)).toContain('--sha "${GITHUB_SHA:0:7}"');
    }
    expect(read('discord-test.yml')).toContain('--sample --sha "${GITHUB_SHA:0:7}"');
  });

  it('names the commit of the event in the smoke workflows, and none when it is unknown', () => {
    const expected = new Map([
      [promoted, 'sha=${PROMOTED_SHA:0:7}'],
      [candidate, 'sha=${CANDIDATE_SHA:0:7}'],
    ]);
    for (const entry of SENDERS.filter((candidateEntry) => expected.has(candidateEntry.workflow))) {
      const step = sender(entry);

      expect(step).toContain('--deployment-url "$deployment"');
      expect(step).toContain('${sha:+--sha "$sha"}');
      expect(step).toContain(required(expected.get(entry.workflow), 'the expected SHA reduction'));
      expect(step).not.toContain('GITHUB_SHA');
    }
  });

  it('runs the release only for a push to main that passed its prerequisites', () => {
    const job = jobBlock(ci, 'release');

    expect(field(job, 'if')).toBe(
      "github.event_name == 'push' && github.ref == 'refs/heads/main' && needs.gates.result == 'success' && needs.integration.result == 'success' && needs.mutation.result == 'success'",
    );
    expect(field(job, 'uses')).toBe('./.github/workflows/production-release.yml');
  });

  it('runs a smoke job only for a Production event', () => {
    const production =
      "github.event.client_payload.environment == 'production' || github.event.client_payload.environment == ''";

    expect(field(jobBlock(candidate, 'smoke'), 'if')).toBe(production);
    expect(field(jobBlock(promoted, 'smoke'), 'if')).toBe(production);
    expect(jobBlock(release, 'preview')).not.toContain('discord-notify');
  });

  it('reaches the notifier from a copy saved before the checkout of another commit', () => {
    expect(candidate).toContain('cp tools/discord-notify.ts "$RUNNER_TEMP/discord-notify.ts"');
    expect(promoted).toContain('cp tools/discord-notify.ts "$RUNNER_TEMP/discord-notify.ts"');
    expect(candidate.indexOf('cp tools/discord-notify.ts')).toBeLessThan(candidate.indexOf('ref: ${{ steps.pending.outputs.sha }}'));
    expect(promoted.indexOf('cp tools/discord-notify.ts')).toBeLessThan(promoted.indexOf('ref: ${{ steps.promoted.outputs.sha }}'));
  });

  it('saves the promoted notifier before any step that can fail but the checkout', () => {
    const names = stepsOf(jobBlock(promoted, 'smoke')).map((step) => /name: (.+)/.exec(step)?.[1] ?? step.split('\n')[0]);

    expect(names.indexOf('Save the notifier')).toBeGreaterThanOrEqual(0);
    expect(names.indexOf('Save the notifier')).toBeLessThan(names.indexOf('Check the promoted event'));
    expect(names.indexOf('Save the notifier')).toBeLessThan(names.indexOf('Check the production domain reports the promoted SHA'));
  });

  it('sends from no other workflow than the release, the smoke runs and the manual check', () => {
    const senders = readdirSync(WORKFLOWS)
      .filter((name) => /\.ya?ml$/.test(name) && read(name).includes('discord-notify'))
      .sort();

    expect(senders).toEqual([
      'candidate-production-smoke.yml',
      'ci.yml',
      'discord-test.yml',
      'e2e-build.yml',
      'production-release.yml',
      'promoted-production-smoke.yml',
    ]);
  });

  it('alerts that E2E build failed on a push to main unless the run was cancelled or the check passed', () => {
    const job = jobBlock(e2eBuild, 'notify-failure');

    expect(field(job, 'needs')).toBe('[e2e-build-result]');
    expect(field(job, 'if')).toBe(
      "!cancelled() && github.event_name == 'push' && github.ref == 'refs/heads/main' && needs.e2e-build-result.result != 'success'",
    );
    expect(sender(senderIn(e2eBuild))).toContain(
      "--summary 'E2E build failed on main'",
    );
  });

  it('alerts that Production ready failed on a push to main unless the run was cancelled or the release sequence failed', () => {
    const job = jobBlock(ci, 'notify-production-ready-failure');

    expect(field(job, 'needs')).toBe('[production-ready, release]');
    expect(field(job, 'if')).toBe(
      "!cancelled() && github.event_name == 'push' && github.ref == 'refs/heads/main' && needs.production-ready.result != 'success' && needs.release.result != 'failure'",
    );
    expect(sender(senderIn(ci))).toContain(
      "--summary 'Production ready failed on main'",
    );
  });

  it('decides a superseded commit before alerting, and alerts when that decision cannot be made', () => {
    for (const [workflow, id] of [[e2eBuild, 'notify-failure'], [ci, 'notify-production-ready-failure']] as const) {
      const steps = stepsOf(jobBlock(workflow, id));
      const decision = stepNamed(steps, 'Check whether main has moved on');

      expect(decision).toContain('node tools/production-release.ts superseded "$input"');
      expect(field(decision, 'continue-on-error')).toBe('true');
      expect(field(decision, 'id')).toBe('superseded');
      expect(steps.indexOf(decision)).toBeLessThan(steps.findIndex((step) => step.includes('--event')));
    }
  });

  it('decides whether the candidate itself is superseded before alerting, and alerts when its commit is unknown', () => {
    const steps = stepsOf(jobBlock(candidate, 'smoke'));
    const decision = stepNamed(steps, 'Check whether main has moved on');

    expect(decision).toContain('commit:process.env.CANDIDATE_SHA');
    expect(decision).toContain('CANDIDATE_SHA: ${{ steps.pending.outputs.sha }}');
    expect(decision).not.toContain('GITHUB_SHA');
    expect(decision).toContain('node "$RUNNER_TEMP/production-release.ts" superseded "$input"');
    expect(field(decision, 'if')).toBe("failure() && steps.pending.outputs.sha != ''");
    expect(field(decision, 'continue-on-error')).toBe('true');
    expect(field(decision, 'id')).toBe('superseded');
    expect(steps.indexOf(decision)).toBeLessThan(steps.findIndex((step) => step.includes('--event')));
  });

  it('sends nothing from pull-request CI, Preview or a milestone push', () => {
    const conditions = [
      required(field(jobBlock(e2eBuild, 'notify-failure'), 'if'), 'the E2E build condition'),
      required(field(jobBlock(ci, 'notify-production-ready-failure'), 'if'), 'the CI condition'),
    ];

    for (const condition of conditions) {
      expect(condition).toContain("github.event_name == 'push'");
      expect(condition).toContain("github.ref == 'refs/heads/main'");
    }
    expect(read('manual-preview.yml')).not.toContain('discord-notify');
    expect(read('seed-preview.yml')).not.toContain('discord-notify');
  });

  it('never lets a Discord step set the outcome of a job', () => {
    const notifying = SENDERS.map(sender).filter((step) => step.includes('--event'));

    expect(notifying).toHaveLength(SENDERS.length);
    for (const step of notifying) expect(step).toContain('continue-on-error: true');
  });
});
