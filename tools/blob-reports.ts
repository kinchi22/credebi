import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { bin } from './run-command.ts';
import type { LivenessReport } from './verify-e2e-liveness.ts';

export type MergeTarget = {
  readonly cwd: string;
  readonly config?: string | undefined;
  readonly reporter: string;
  readonly env: NodeJS.ProcessEnv;
  readonly reportFile: string;
};

export type UnreadableArchive = { readonly archive: string; readonly reason: string };

export type Merge =
  | { readonly ok: true; readonly report: LivenessReport; readonly unreadable: readonly UnreadableArchive[] }
  | { readonly ok: false; readonly problem: string; readonly unreadable: readonly UnreadableArchive[] };

export const blobArchives = (directory: string): readonly string[] =>
  existsSync(directory) ? readdirSync(directory).filter((entry) => entry.endsWith('.zip')).sort() : [];

const mergeReports = (
  { cwd, config, env, reportFile }: MergeTarget,
  directory: string,
  reporter: string,
): { readonly ok: boolean; readonly reason: string } => {
  rmSync(reportFile, { force: true });
  const merged = spawnSync(
    bin('playwright'),
    ['merge-reports', '--reporter', reporter, ...(config === undefined ? [] : ['--config', config]), directory],
    { cwd, encoding: 'utf8', shell: false, env: { ...env, PLAYWRIGHT_JSON_OUTPUT_NAME: reportFile } },
  );
  const reason = `${merged.stderr}${merged.error?.message ?? ''}`.trim().split('\n')[0] ?? '';
  return {
    ok: merged.status === 0 && (reporter === 'null' || existsSync(reportFile)),
    reason: `exit status ${String(merged.status)}${reason === '' ? '' : `: ${reason}`}`,
  };
};

export function mergeBlobs(target: MergeTarget, blobs: string): Merge {
  const { cwd, reporter, reportFile } = target;
  const archives = blobArchives(blobs);
  if (archives.length === 0) {
    return { ok: false, problem: `${path.relative(cwd, blobs) || '.'} holds no blob report.`, unreadable: [] };
  }
  mkdirSync(path.dirname(reportFile), { recursive: true });

  const scratch = mkdtempSync(path.join(tmpdir(), 'blob-reports-'));
  try {
    const unreadable: UnreadableArchive[] = [];
    let from = blobs;
    if (!mergeReports(target, blobs, reporter).ok) {
      from = path.join(scratch, 'readable');
      mkdirSync(from);
      for (const archive of archives) {
        const alone = path.join(scratch, 'alone');
        rmSync(alone, { recursive: true, force: true });
        mkdirSync(alone);
        copyFileSync(path.join(blobs, archive), path.join(alone, archive));
        const single = mergeReports(target, alone, 'null');
        if (single.ok) copyFileSync(path.join(blobs, archive), path.join(from, archive));
        else unreadable.push({ archive, reason: single.reason });
      }
      if (unreadable.length === archives.length) {
        const names = unreadable.map(({ archive }) => archive).join(', ');
        return { ok: false, problem: `no blob report can be read: ${names}.`, unreadable };
      }
      const rest = mergeReports(target, from, reporter);
      if (!rest.ok) {
        return { ok: false, problem: `the readable blob reports could not be merged (${rest.reason}).`, unreadable };
      }
    }
    try {
      return { ok: true, report: JSON.parse(readFileSync(reportFile, 'utf8')) as LivenessReport, unreadable };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, problem: `the merged JSON report cannot be read: ${message}`, unreadable };
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
