import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import stryker from '../stryker.config.ts';
import { runGh } from './gh.ts';
import { isRecord } from './read-json-records.ts';
import { findMergeBase, git } from './run-advisory-specs.ts';

export const CHANGE_TARGET = 95;
export const SMALL_SAMPLE = 20;
const UNTRIAGED_SHARE_PERCENT = 100 - CHANGE_TARGET;

export const REPORT_DIR = 'reports/mutation';
export const STRYKER_JSON = `${REPORT_DIR}/mutation.json`;
export const CHANGE_REPORT_MARKDOWN = `${REPORT_DIR}/change-report.md`;
export const CHANGE_REPORT_JSON = `${REPORT_DIR}/change-report.json`;
export const TOLERATED_REGISTER = 'tolerated-mutants.json';

const FINISHED = [
  'Killed',
  'Survived',
  'NoCoverage',
  'Timeout',
  'CompileError',
  'RuntimeError',
  'Ignored',
] as const;
type Finished = (typeof FINISHED)[number];

type Position = { readonly line: number; readonly column: number };

export type MutantIdentity = {
  readonly file: string;
  readonly mutator: string;
  readonly replacement: string;
  readonly original: string;
};

type Mutant = MutantIdentity & {
  readonly status: Finished;
  readonly start: Position;
  readonly end: Position;
  readonly killedBy: readonly string[];
};

export type ToleratedEntry = {
  readonly file: string;
  readonly mutator: string;
  readonly original: string;
  readonly replacement: string;
  readonly reason: string;
  readonly recorded: string;
  readonly revisitBy: string;
};

export type Tolerated = Position & {
  readonly mutator: string;
  readonly reason: string;
  readonly revisitBy: string;
};

export type StaleReason = 'outside-mutate' | 'no-match' | 'ambiguous' | 'not-survived';

export type RegisterEntry = Pick<
  ToleratedEntry,
  'file' | 'mutator' | 'original' | 'replacement' | 'revisitBy'
>;

export type StaleEntry = RegisterEntry & { readonly why: StaleReason };

export type RegisterSummary = {
  readonly tolerating: number;
  readonly unjudged: number;
  readonly stale: readonly StaleEntry[];
  readonly expired: readonly RegisterEntry[];
};

export type Counts = {
  readonly killed: number;
  readonly survived: number;
  readonly noCoverage: number;
  readonly timeout: number;
  readonly errors: number;
  readonly ignored: number;
};

export type Unkilled = Position & {
  readonly mutator: string;
  readonly status: 'Survived' | 'NoCoverage';
};

type MeasurableKind = 'created' | 'modified' | 'renamed' | 'whole';

type FileChange<Kind> = {
  readonly path: string;
  readonly from?: string;
  readonly kind: Kind;
};

export type ChangedFile = FileChange<MeasurableKind> & {
  readonly counts: Counts;
  readonly score: number | null;
  readonly unkilled: readonly Unkilled[];
  readonly tolerated: readonly Tolerated[];
};

export type UnmeasuredFile = FileChange<MeasurableKind | 'deleted'> & {
  readonly reason: 'deleted' | 'excluded' | 'non-mutatable' | 'moved' | 'no-changed-mutant';
};

export type Measure = {
  readonly mutants: number;
  readonly score: number | null;
  readonly counts: Counts;
};

export const BASELINE_WINDOW = 50;

export type NoBaselineReason =
  | 'not-found'
  | 'too-far-back'
  | 'artifact-missing'
  | 'unusable'
  | 'different-mutate'
  | 'lookup-failed';

export type BaselineInput =
  | {
      readonly found: true;
      readonly report: string | undefined;
      readonly commit: string;
      readonly distance: number;
      readonly mutate: readonly string[];
      readonly renames: string;
    }
  | {
      readonly found: false;
      readonly reason: Extract<NoBaselineReason, 'not-found' | 'too-far-back' | 'artifact-missing' | 'lookup-failed'>;
      readonly detail?: string;
    };

export type SelectedBaseline =
  | { readonly found: true; readonly commit: string; readonly distance: number }
  | { readonly found: false; readonly reason: Extract<NoBaselineReason, 'not-found' | 'too-far-back'> };

export type RegressedLocation = Position & {
  readonly status: 'Survived' | 'NoCoverage';
  readonly tolerated?: { readonly reason: string; readonly revisitBy: string };
};

export type RegressedGroup = MutantIdentity & {
  readonly mutator: string;
  readonly shortfall: number;
  readonly baselineStatuses: readonly ('Killed' | 'Timeout')[];
  readonly killedBy: readonly string[];
  readonly locations: readonly RegressedLocation[];
};

export type RegressionCounts = {
  readonly matched: number;
  readonly unmatched: number;
  readonly ambiguous: number;
};

export type Regression =
  | { readonly state: 'no-baseline'; readonly reason: NoBaselineReason; readonly detail?: string }
  | (RegressionCounts & {
      readonly state: 'none' | 'regressed';
      readonly commit: string;
      readonly distance: number;
      readonly regressed: number;
      readonly groups: readonly RegressedGroup[];
    });

export const MODULE_TARGET = 90;

export type ModuleChange =
  | { readonly state: 'delta'; readonly points: number }
  | { readonly state: 'new' }
  | { readonly state: 'unscored' };

export type ModuleRow = {
  readonly module: string;
  readonly counts: Counts;
  readonly score: number | null;
  readonly tolerated: number;
  readonly untriaged: number;
  readonly smallSample: boolean;
  readonly belowTarget: boolean;
  readonly changed: boolean;
  readonly change?: ModuleChange;
};

export type ModuleBaseline =
  | { readonly state: 'no-baseline'; readonly reason: NoBaselineReason | 'not-compared'; readonly detail?: string }
  | { readonly state: 'compared'; readonly commit: string; readonly distance: number };

export type ModuleListing = 'changed' | 'whole';

export type ModuleReport = {
  readonly target: number;
  readonly listing: ModuleListing;
  readonly baseline: ModuleBaseline;
  readonly modules: readonly ModuleRow[];
};

export type ChangeReport =
  | {
      readonly state: 'complete';
      readonly target: number;
      readonly change: Measure;
      readonly scope: ChangeScope;
      readonly measuresSurface: boolean;
      readonly push: boolean;
      readonly surface?: Measure;
      readonly smallSample: boolean;
      readonly untriaged: number;
      readonly register: RegisterSummary;
      readonly regression?: Regression;
      readonly modules?: ModuleReport;
      readonly files: readonly ChangedFile[];
      readonly unmeasured: readonly UnmeasuredFile[];
      readonly elapsedMs: number | undefined;
    }
  | {
      readonly state: 'invalid';
      readonly scope: ChangeScope;
      readonly measuresSurface: boolean;
      readonly push: boolean;
      readonly reason: string;
      readonly elapsedMs: number | undefined;
    }
  | {
      readonly state: 'incomplete';
      readonly scope: ChangeScope;
      readonly measuresSurface: boolean;
      readonly push: boolean;
      readonly reason: string;
      readonly elapsedMs: number | undefined;
    };

export type ChangeScope = 'change' | 'file';

export type ChangeReportInput = {
  readonly scope?: ChangeScope;
  readonly measureSurface?: boolean;
  readonly report: string | undefined;
  readonly register: string | undefined;
  readonly runDay: string;
  readonly diff: string;
  readonly mutate: readonly string[];
  readonly baseline?: BaselineInput;
  readonly push?: boolean;
  readonly elapsedMs: number | undefined;
};

type DiffFile = {
  readonly path: string;
  readonly from: string | undefined;
  readonly created: boolean;
  readonly deleted: boolean;
  readonly lines: ReadonlySet<number>;
};

type Parsed<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

const isPosition = (value: unknown): value is Position =>
  isRecord(value) && typeof value['line'] === 'number' && typeof value['column'] === 'number';

const textAt = (source: string, start: Position, end: Position): string => {
  const lines = source.split('\n');
  const offsetOf = ({ line, column }: Position): number =>
    lines.slice(0, line - 1).reduce((total, text) => total + text.length + 1, 0) + column - 1;
  return source.slice(offsetOf(start), offsetOf(end));
};

const parseMutant = (value: unknown, file: string, source: string): Mutant | 'pending' | undefined => {
  if (!isRecord(value)) return undefined;
  const { status, mutatorName, location, replacement, killedBy } = value;
  if (status === 'Pending') return 'pending';
  if (!FINISHED.some((finished) => finished === status)) return undefined;
  if (typeof mutatorName !== 'string' || typeof replacement !== 'string') return undefined;
  if (!isRecord(location)) return undefined;
  const { start, end } = location;
  if (!isPosition(start) || !isPosition(end)) return undefined;
  return {
    status: status as Finished,
    file,
    mutator: mutatorName,
    replacement,
    original: textAt(source, start, end),
    start,
    end,
    killedBy: Array.isArray(killedBy) ? killedBy.filter((id): id is string => typeof id === 'string') : [],
  };
};

type StrykerReport = {
  readonly files: ReadonlyMap<string, readonly Mutant[]>;
  readonly testNames: ReadonlyMap<string, string>;
};

const parseTestNames = (testFiles: unknown): ReadonlyMap<string, string> => {
  const names = new Map<string, string>();
  if (!isRecord(testFiles)) return names;
  for (const file of Object.values(testFiles)) {
    if (!isRecord(file) || !Array.isArray(file['tests'])) continue;
    for (const test of file['tests'] as readonly unknown[]) {
      if (isRecord(test) && typeof test['id'] === 'string' && typeof test['name'] === 'string') {
        names.set(test['id'], test['name']);
      }
    }
  }
  return names;
};

const parseStrykerReport = (text: string | undefined): Parsed<StrykerReport> => {
  if (text === undefined) return { ok: false, reason: 'neither Stryker nor the merge of the shard reports wrote a JSON report' };

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'the Stryker JSON report is not valid JSON' };
  }

  if (!isRecord(json) || !isRecord(json['files'])) {
    return { ok: false, reason: 'the Stryker JSON report has no files' };
  }

  const files = new Map<string, readonly Mutant[]>();
  for (const [name, file] of Object.entries(json['files'])) {
    if (!isRecord(file) || !Array.isArray(file['mutants'])) {
      return { ok: false, reason: `the Stryker JSON report holds no mutants for ${name}` };
    }
    const mutants: Mutant[] = [];
    const source = file['source'];
    if (typeof source !== 'string') {
      return { ok: false, reason: `the Stryker JSON report holds no source for ${name}` };
    }
    for (const raw of file['mutants'] as readonly unknown[]) {
      const parsed = parseMutant(raw, name, source);
      if (parsed === 'pending') {
        return { ok: false, reason: `a mutant of ${name} was never run` };
      }
      if (parsed === undefined) {
        return { ok: false, reason: `a mutant of ${name} is not a Stryker mutant result` };
      }
      mutants.push(parsed);
    }
    files.set(name, mutants);
  }
  return { ok: true, value: { files, testNames: parseTestNames(json['testFiles']) } };
};

const ENTRY_FIELDS = [
  'file',
  'mutator',
  'original',
  'replacement',
  'reason',
  'recorded',
  'revisitBy',
] as const;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const daysIn = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

const parseDay = (text: string): { year: number; month: number; day: number } | undefined => {
  const match = DAY.exec(text);
  if (match === null) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1 || day > daysIn(year, month)) return undefined;
  return { year, month, day };
};

const sixMonthsAfter = (recorded: string): string => {
  const { year, month, day } = parseDay(recorded) ?? { year: 0, month: 1, day: 1 };
  const index = year * 12 + (month - 1) + 6;
  const lateYear = Math.floor(index / 12);
  const lateMonth = (index % 12) + 1;
  const lateDay = Math.min(day, daysIn(lateYear, lateMonth));
  return [lateYear, lateMonth, lateDay].map((part, at) => String(part).padStart(at === 0 ? 4 : 2, '0')).join('-');
};

const checkEntry = (value: unknown, position: number): string | undefined => {
  const where = `entry ${String(position)} of the register`;
  if (!isRecord(value)) return `${where} is not an object`;
  for (const field of ENTRY_FIELDS) {
    if (typeof value[field] !== 'string') return `${where} has no string \`${field}\``;
  }
  const extra = Object.keys(value).find((key) => !ENTRY_FIELDS.some((field) => field === key));
  if (extra !== undefined) return `${where} has an unknown field \`${extra}\``;

  const entry = value as ToleratedEntry;
  if (entry.original === '') return `${where} has an empty \`original\``;
  if (entry.reason.trim() === '') return `${where} has an empty \`reason\``;
  for (const field of ['recorded', 'revisitBy'] as const) {
    if (parseDay(entry[field]) === undefined) {
      return `${where} has a \`${field}\` that is not a YYYY-MM-DD date`;
    }
  }
  if (entry.revisitBy < entry.recorded) return `${where} has a \`revisitBy\` before its \`recorded\``;
  if (entry.revisitBy > sixMonthsAfter(entry.recorded)) {
    return `${where} has a \`revisitBy\` more than six months after its \`recorded\``;
  }
  return undefined;
};

const parseRegister = (text: string | undefined): Parsed<readonly ToleratedEntry[]> => {
  if (text === undefined) return { ok: false, reason: `the register ${TOLERATED_REGISTER} is missing` };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: `the register ${TOLERATED_REGISTER} is not valid JSON` };
  }
  if (!Array.isArray(json)) {
    return { ok: false, reason: `the register ${TOLERATED_REGISTER} is not an array of entries` };
  }
  const entries = json as readonly unknown[];
  for (const [index, entry] of entries.entries()) {
    const problem = checkEntry(entry, index + 1);
    if (problem !== undefined) return { ok: false, reason: problem };
  }
  return { ok: true, value: entries as readonly ToleratedEntry[] };
};

const identityKey = ({ file, mutator, replacement, original }: MutantIdentity): string =>
  JSON.stringify([file, mutator, replacement, original]);

export const matchesEntry = (entry: ToleratedEntry, mutant: MutantIdentity): boolean =>
  identityKey(entry) === identityKey(mutant);

const identityOf = ({ file, mutator, original, replacement, revisitBy }: ToleratedEntry): RegisterEntry => ({
  file,
  mutator,
  original,
  replacement,
  revisitBy,
});

const staleReason = (matched: readonly Mutant[], inside: boolean): StaleReason | undefined => {
  if (!inside) return 'outside-mutate';
  const [only] = matched;
  if (only === undefined) return 'no-match';
  if (matched.length > 1) return 'ambiguous';
  return only.status === 'Survived' ? undefined : 'not-survived';
};

type Judgement = {
  readonly tolerated: ReadonlyMap<Mutant, ToleratedEntry>;
  readonly summary: RegisterSummary;
};

const judgeRegister = (
  entries: readonly ToleratedEntry[],
  files: ReadonlyMap<string, readonly Mutant[]>,
  context: { readonly runDay: string; readonly mutate: readonly string[]; readonly wholeSurface: boolean },
): Parsed<Judgement> => {
  const mutants = [...files.values()].flat();
  for (const mutant of mutants) {
    if (entries.filter((entry) => matchesEntry(entry, mutant)).length > 1) {
      return {
        ok: false,
        reason: `two entries of the register match the same mutant: ${mutant.mutator} of \`${mutant.file}\` replacing \`${mutant.original}\` with \`${mutant.replacement}\``,
      };
    }
  }
  const tolerated = new Map<Mutant, ToleratedEntry>();
  const stale: StaleEntry[] = [];
  const expired: RegisterEntry[] = [];
  let unjudged = 0;
  for (const entry of entries) {
    if (!context.wholeSurface && !files.has(entry.file)) {
      unjudged += 1;
      continue;
    }
    if (entry.revisitBy < context.runDay) {
      expired.push(identityOf(entry));
      continue;
    }
    const matched = mutants.filter((mutant) => matchesEntry(entry, mutant));
    const why = staleReason(matched, inSurface(entry.file, context.mutate));
    const [only] = matched;
    if (why !== undefined) stale.push({ ...identityOf(entry), why });
    else if (only !== undefined) tolerated.set(only, entry);
  }
  return { ok: true, value: { tolerated, summary: { tolerating: tolerated.size, unjudged, stale, expired } } };
};

export const DIFF_ARGUMENTS = [
  '-c',
  'core.quotePath=false',
  'diff',
  '--no-color',
  '--no-ext-diff',
  '-U0',
  '-M',
] as const;

const HUNK = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
const DIFF_HEADER = /^diff --git a\/.* b\/(.*)$/;

export function parseDiff(text: string): readonly DiffFile[] {
  const files: DiffFile[] = [];
  let current:
    | { path: string; from: string | undefined; created: boolean; deleted: boolean; lines: Set<number> }
    | undefined;
  let oldLeft = 0;
  let newLeft = 0;

  for (const line of text.split('\n')) {
    if (oldLeft > 0 || newLeft > 0) {
      if (line.startsWith('-')) oldLeft -= 1;
      else if (line.startsWith('+')) newLeft -= 1;
      continue;
    }

    const header = DIFF_HEADER.exec(line);
    if (header !== null) {
      current = {
        path: header[1] ?? '',
        from: undefined,
        created: false,
        deleted: false,
        lines: new Set(),
      };
      files.push(current);
      continue;
    }
    if (current === undefined) continue;

    if (line.startsWith('new file mode')) current.created = true;
    else if (line.startsWith('deleted file mode') || line === '+++ /dev/null') current.deleted = true;
    else if (line.startsWith('rename from ')) current.from = line.slice('rename from '.length);
    else if (line.startsWith('rename to ')) current.path = line.slice('rename to '.length);
    else if (line.startsWith('+++ b/')) current.path = line.slice('+++ b/'.length);
    else {
      const hunk = HUNK.exec(line);
      if (hunk === null) continue;
      oldLeft = Number(hunk[1] ?? '1');
      const start = Number(hunk[2]);
      newLeft = Number(hunk[3] ?? '1');
      for (let added = start; added < start + newLeft; added += 1) current.lines.add(added);
    }
  }
  return files;
}

export function inSurface(file: string, mutate: readonly string[]): boolean {
  const included = mutate.some(
    (pattern) => !pattern.startsWith('!') && path.posix.matchesGlob(file, pattern),
  );
  const excluded = mutate.some(
    (pattern) => pattern.startsWith('!') && path.posix.matchesGlob(file, pattern.slice(1)),
  );
  return included && !excluded;
}

const lastLine = ({ start, end }: Mutant): number =>
  end.line > start.line && end.column <= 1 ? end.line - 1 : end.line;

const overlaps = (mutant: Mutant, lines: ReadonlySet<number>): boolean => {
  for (let line = mutant.start.line; line <= lastLine(mutant); line += 1) {
    if (lines.has(line)) return true;
  }
  return false;
};

export const count = (mutants: readonly { readonly status: string }[]): Counts => {
  const of = (...statuses: readonly Finished[]): number =>
    mutants.filter((mutant) => (statuses as readonly string[]).includes(mutant.status)).length;
  return {
    killed: of('Killed'),
    survived: of('Survived'),
    noCoverage: of('NoCoverage'),
    timeout: of('Timeout'),
    errors: of('CompileError', 'RuntimeError'),
    ignored: of('Ignored'),
  };
};

export const scoredOf = ({ killed, timeout, survived, noCoverage }: Counts): number =>
  killed + timeout + survived + noCoverage;

const scoreOf = (counts: Counts): number | null => {
  const scored = scoredOf(counts);
  if (scored === 0) return null;
  return Math.round(((counts.killed + counts.timeout) / scored) * 10_000) / 100;
};

const measure = (mutants: readonly Mutant[]): Measure => {
  const counts = count(mutants);
  return { mutants: mutants.length, score: scoreOf(counts), counts };
};

const measurableKindOf = (changed: DiffFile): MeasurableKind => {
  if (changed.created) return 'created';
  return changed.from === undefined ? 'modified' : 'renamed';
};

const isOnlyMoved = (changed: DiffFile): boolean =>
  changed.from !== undefined && changed.lines.size === 0;

const unmeasuredReason = (
  changed: DiffFile,
  mutants: readonly Mutant[],
  mutate: readonly string[],
  reported: boolean,
): UnmeasuredFile['reason'] | undefined => {
  if (changed.deleted) return 'deleted';
  if (!inSurface(changed.path, mutate)) return 'excluded';
  if (!reported && isOnlyMoved(changed)) return 'moved';
  if (mutants.length === 0) return 'non-mutatable';
  if (isOnlyMoved(changed)) return 'moved';
  return undefined;
};

const isUnkilled = (
  mutant: Mutant,
): mutant is Mutant & { readonly status: 'Survived' | 'NoCoverage' } =>
  mutant.status === 'Survived' || mutant.status === 'NoCoverage';

const isDetected = (mutant: Mutant): mutant is Mutant & { readonly status: 'Killed' | 'Timeout' } =>
  mutant.status === 'Killed' || mutant.status === 'Timeout';

const byPosition = (a: Position, b: Position): number => a.line - b.line || a.column - b.column;

const renamesOf = (diff: string): ReadonlyMap<string, string> =>
  new Map(
    parseDiff(diff).flatMap((changed) => (changed.from === undefined ? [] : [[changed.from, changed.path] as const])),
  );

const groupByIdentity = (
  report: StrykerReport,
  renames: ReadonlyMap<string, string> = new Map(),
): ReadonlyMap<string, readonly Mutant[]> => {
  const groups = new Map<string, Mutant[]>();
  for (const mutant of [...report.files.values()].flat()) {
    if (!isDetected(mutant) && !isUnkilled(mutant)) continue;
    const key = identityKey({ ...mutant, file: renames.get(mutant.file) ?? mutant.file });
    groups.set(key, [...(groups.get(key) ?? []), mutant]);
  }
  return groups;
};

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((pattern, index) => pattern === b[index]);

const unique = (values: readonly string[]): readonly string[] =>
  [...new Set(values)].sort((a, b) => a.localeCompare(b));

type UsableBaseline =
  | { readonly usable: true; readonly report: StrykerReport; readonly commit: string; readonly distance: number; readonly renames: ReadonlyMap<string, string> }
  | { readonly usable: false; readonly reason: NoBaselineReason; readonly detail?: string };

function readBaseline(baseline: BaselineInput, mutate: readonly string[]): UsableBaseline {
  if (!baseline.found) return { usable: false, ...whyUnusable(baseline) };
  if (baseline.report === undefined) return { usable: false, reason: 'artifact-missing' };
  const parsed = parseStrykerReport(baseline.report);
  if (!parsed.ok) return { usable: false, reason: 'unusable', detail: parsed.reason };
  if (!sameList(baseline.mutate, mutate)) return { usable: false, reason: 'different-mutate' };
  return {
    usable: true,
    report: parsed.value,
    commit: baseline.commit,
    distance: baseline.distance,
    renames: renamesOf(baseline.renames),
  };
}

const whyUnusable = ({ reason, detail }: { readonly reason: NoBaselineReason; readonly detail?: string }) => ({
  reason,
  ...(detail === undefined ? {} : { detail }),
});

function compareWithBaseline(
  baseline: UsableBaseline,
  head: StrykerReport,
  tolerated: ReadonlyMap<Mutant, ToleratedEntry>,
): Regression {
  if (!baseline.usable) return { state: 'no-baseline', ...whyUnusable(baseline) };
  const before = groupByIdentity(baseline.report, baseline.renames);
  const groups: RegressedGroup[] = [];
  let matched = 0;
  let unmatched = 0;
  let ambiguous = 0;
  const after = groupByIdentity(head);
  for (const [key, was] of before) {
    if (!after.has(key)) unmatched += was.length;
  }
  for (const [key, now] of after) {
    const was = before.get(key);
    if (was === undefined) {
      unmatched += now.length;
      continue;
    }
    if (was.length === 1 && now.length === 1) matched += 1;
    else ambiguous += now.length;

    const undetected = now.filter(isUnkilled);
    const detectedBefore = was.filter(isDetected);
    const shortfall = Math.min(detectedBefore.length - now.filter(isDetected).length, undetected.length);
    const [sample] = now;
    if (shortfall <= 0 || sample === undefined) continue;
    groups.push({
      file: sample.file,
      mutator: sample.mutator,
      original: sample.original,
      replacement: sample.replacement,
      shortfall,
      baselineStatuses: [...new Set(detectedBefore.map(({ status }) => status))].sort(),
      killedBy: unique(
        detectedBefore.flatMap(({ killedBy }) =>
          killedBy.map((id) => baseline.report.testNames.get(id) ?? id),
        ),
      ),
      locations: undetected
        .map((mutant): RegressedLocation => {
          const entry = tolerated.get(mutant);
          return {
            line: mutant.start.line,
            column: mutant.start.column,
            status: mutant.status,
            ...(entry === undefined ? {} : { tolerated: { reason: entry.reason, revisitBy: entry.revisitBy } }),
          };
        })
        .sort(byPosition),
    });
  }
  groups.sort(
    (a, b) =>
      a.file.localeCompare(b.file) ||
      byPosition(a.locations[0] ?? { line: 0, column: 0 }, b.locations[0] ?? { line: 0, column: 0 }),
  );
  const regressed = groups.reduce((total, group) => total + group.shortfall, 0);
  return {
    state: regressed === 0 ? 'none' : 'regressed',
    commit: baseline.commit,
    distance: baseline.distance,
    matched,
    unmatched,
    ambiguous,
    regressed,
    groups,
  };
}

export function selectBaseline(
  ancestors: readonly string[],
  withArtifact: ReadonlySet<string>,
): SelectedBaseline {
  const distance = ancestors.slice(0, BASELINE_WINDOW + 1).findIndex((commit) => withArtifact.has(commit));
  const commit = ancestors[distance];
  if (distance >= 0 && commit !== undefined) return { found: true, commit, distance };
  return { found: false, reason: ancestors.length > BASELINE_WINDOW + 1 ? 'too-far-back' : 'not-found' };
}

const CORE_LAYER = /^packages\/core\/src\/([^/]+)\/([^/]+)\//;
const GLOB_SEGMENT = /[*{?[]/;

const staticPrefix = (pattern: string): string => {
  const segments = pattern.split('/');
  const glob = segments.findIndex((segment) => GLOB_SEGMENT.test(segment));
  return segments.slice(0, glob === -1 ? segments.length - 1 : glob).join('/');
};

export function moduleOf(file: string, mutate: readonly string[]): string {
  const layer = CORE_LAYER.exec(file);
  if (layer !== null) return `core/${layer[1] ?? ''}/${layer[2] ?? ''}`;
  const pattern = mutate.find(
    (candidate) => !candidate.startsWith('!') && path.posix.matchesGlob(file, candidate),
  );
  return pattern === undefined ? path.posix.dirname(file) : staticPrefix(pattern);
}

const groupByModule = (
  files: ReadonlyMap<string, readonly Mutant[]>,
  mutate: readonly string[],
  renames: ReadonlyMap<string, string> = new Map(),
): ReadonlyMap<string, readonly Mutant[]> => {
  const groups = new Map<string, Mutant[]>();
  for (const [file, mutants] of files) {
    if (mutants.length === 0) continue;
    const module = moduleOf(renames.get(file) ?? file, mutate);
    groups.set(module, [...(groups.get(module) ?? []), ...mutants]);
  }
  return groups;
};

const touchedModules = (diff: string, mutate: readonly string[]): ReadonlySet<string> =>
  new Set(
    parseDiff(diff)
      .flatMap((changed) => (changed.from === undefined ? [changed.path] : [changed.path, changed.from]))
      .filter((file) => inSurface(file, mutate))
      .map((file) => moduleOf(file, mutate)),
  );

const changeOf = (now: number | null, was: number | null | undefined): ModuleChange => {
  if (was === undefined) return { state: 'new' };
  if (now === null || was === null) return { state: 'unscored' };
  return { state: 'delta', points: Math.round((now - was) * 100) / 100 };
};

function buildModuleReport(input: {
  readonly head: StrykerReport;
  readonly tolerated: ReadonlyMap<Mutant, ToleratedEntry>;
  readonly mutate: readonly string[];
  readonly diff: string;
  readonly usable: UsableBaseline | undefined;
  readonly listing: ModuleListing;
}): ModuleReport {
  const { head, tolerated, mutate, usable, listing } = input;
  const touched = touchedModules(input.diff, mutate);
  const before =
    usable?.usable === true
      ? new Map(
          [...groupByModule(usable.report.files, mutate, usable.renames)].map(
            ([module, mutants]) => [module, scoreOf(count(mutants))] as const,
          ),
        )
      : undefined;

  const modules = [...groupByModule(head.files, mutate)]
    .map(([module, mutants]): ModuleRow => {
      const counts = count(mutants);
      const score = scoreOf(counts);
      const smallSample = scoredOf(counts) < SMALL_SAMPLE;
      const toleratedHere = mutants.filter((mutant) => tolerated.has(mutant)).length;
      return {
        module,
        counts,
        score,
        tolerated: toleratedHere,
        untriaged: counts.survived + counts.noCoverage - toleratedHere,
        smallSample,
        belowTarget: !smallSample && score !== null && score < MODULE_TARGET,
        changed: touched.has(module),
        ...(before === undefined ? {} : { change: changeOf(score, before.get(module)) }),
      };
    })
    .sort((a, b) => a.module.localeCompare(b.module));

  const baseline: ModuleBaseline =
    usable === undefined
      ? { state: 'no-baseline', reason: 'not-compared' }
      : usable.usable
        ? { state: 'compared', commit: usable.commit, distance: usable.distance }
        : { state: 'no-baseline', ...whyUnusable(usable) };
  return { target: MODULE_TARGET, listing, baseline, modules };
}

export function buildChangeReport(input: ChangeReportInput): ChangeReport {
  const { elapsedMs } = input;
  const scope = input.scope ?? 'change';
  const measuresSurface = input.measureSurface !== false;
  const push = input.push === true;
  const parsed = parseStrykerReport(input.report);
  if (!parsed.ok) {
    return { state: 'incomplete', scope, measuresSurface, push, reason: parsed.reason, elapsedMs };
  }

  const register = parseRegister(input.register);
  if (!register.ok) {
    return { state: 'invalid', scope, measuresSurface, push, reason: register.reason, elapsedMs };
  }
  const tolerating = judgeRegister(register.value, parsed.value.files, {
    runDay: input.runDay,
    mutate: input.mutate,
    wholeSurface: measuresSurface,
  });
  if (!tolerating.ok) {
    return { state: 'invalid', scope, measuresSurface, push, reason: tolerating.reason, elapsedMs };
  }

  const files: ChangedFile[] = [];
  const unmeasured: UnmeasuredFile[] = [];
  const changedMutants: Mutant[] = [];
  for (const changed of parseDiff(input.diff)) {
    const kind = input.scope === 'file' ? 'whole' : measurableKindOf(changed);
    const from = changed.from === undefined ? {} : { from: changed.from };
    const all = parsed.value.files.get(changed.path) ?? [];
    const reason = unmeasuredReason(changed, all, input.mutate, parsed.value.files.has(changed.path));
    const mutants = all.filter((mutant) => changed.created || overlaps(mutant, changed.lines));
    if (reason !== undefined || mutants.length === 0) {
      unmeasured.push({
        path: changed.path,
        ...from,
        kind: changed.deleted ? 'deleted' : kind,
        reason: reason ?? 'no-changed-mutant',
      });
      continue;
    }
    changedMutants.push(...mutants);
    const counts = count(mutants);
    files.push({
      path: changed.path,
      ...from,
      kind,
      counts,
      score: scoreOf(counts),
      unkilled: mutants
        .filter(isUnkilled)
        .filter((mutant) => !tolerating.value.tolerated.has(mutant))
        .map(({ start, mutator, status }) => ({
          line: start.line,
          column: start.column,
          mutator,
          status,
        }))
        .sort(byPosition),
      tolerated: mutants
        .flatMap((mutant) => {
          const entry = tolerating.value.tolerated.get(mutant);
          return entry === undefined
            ? []
            : [
                {
                  line: mutant.start.line,
                  column: mutant.start.column,
                  mutator: mutant.mutator,
                  reason: entry.reason,
                  revisitBy: entry.revisitBy,
                },
              ];
        })
        .sort(byPosition),
    });
  }
  files.sort((a, b) => a.path.localeCompare(b.path));
  unmeasured.sort((a, b) => a.path.localeCompare(b.path));

  const usable = input.baseline === undefined ? undefined : readBaseline(input.baseline, input.mutate);
  const change = measure(changedMutants);
  return {
    state: 'complete',
    target: CHANGE_TARGET,
    change,
    scope,
    measuresSurface,
    push,
    ...(measuresSurface ? { surface: measure([...parsed.value.files.values()].flat()) } : {}),
    smallSample: change.mutants > 0 && scoredOf(change.counts) < SMALL_SAMPLE,
    register: tolerating.value.summary,
    ...(usable === undefined || push
      ? {}
      : {
          regression: compareWithBaseline(usable, parsed.value, tolerating.value.tolerated),
        }),
    ...(measuresSurface
      ? {
          modules: buildModuleReport({
            head: parsed.value,
            tolerated: tolerating.value.tolerated,
            mutate: input.mutate,
            diff: input.diff,
            usable,
            listing: push ? 'whole' : 'changed',
          }),
        }
      : {}),
    untriaged: files.reduce((total, file) => total + file.unkilled.length, 0),
    files,
    unmeasured,
    elapsedMs,
  };
}

const percent = (score: number): string => `${score.toFixed(2)}%`;

export const formatElapsed = (ms: number | undefined): string => {
  if (ms === undefined) return 'unknown';
  const seconds = Math.round(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes === 0 ? `${String(rest)}s` : `${String(minutes)}m ${String(rest)}s`;
};

const WHY_NOT_MEASURED: Record<UnmeasuredFile['reason'], string> = {
  deleted: 'contributes nothing',
  excluded: 'excluded, outside the `mutate` patterns',
  'non-mutatable': 'non-mutatable, inside the `mutate` patterns with no mutant',
  moved: 'moved with no edited line',
  'no-changed-mutant': 'no Changed mutant, no mutant on an edited line',
};

const describeKind = ({ kind, from }: UnmeasuredFile): string =>
  from === undefined ? kind : `${kind} from \`${from}\``;

const rawCounts = ({ killed, timeout, survived, noCoverage, errors, ignored }: Counts): string =>
  [
    `${String(killed)} killed`,
    `${String(timeout)} timeout`,
    `${String(survived)} survived`,
    `${String(noCoverage)} no coverage`,
    `${String(errors)} ${errors === 1 ? 'error' : 'errors'}`,
    `${String(ignored)} ignored`,
  ].join(', ');

const remaining = (unkilled: number): string => {
  if (unkilled === 0) return 'none remain';
  return unkilled === 1 ? '1 remains' : `${String(unkilled)} remain`;
};

export type Verdict = {
  readonly state: 'passed' | 'failed' | 'not-applicable';
  readonly untriaged: number;
  readonly scored: number;
  readonly limit: number;
  readonly smallSample: boolean;
};

export function verdictOf(report: ChangeReport): Verdict | undefined {
  if (report.state !== 'complete' || report.scope !== 'change' || report.push) return undefined;
  const scored = scoredOf(report.change.counts);
  const smallSample = scored < SMALL_SAMPLE;
  const limit = smallSample ? 0 : Math.floor((scored * UNTRIAGED_SHARE_PERCENT) / 100);
  const { untriaged } = report;
  const state = scored === 0 ? 'not-applicable' : untriaged <= limit ? 'passed' : 'failed';
  return { state, untriaged, scored, limit, smallSample };
}

export function exitCodeOf(report: ChangeReport): 0 | 1 {
  if (report.state === 'invalid') return 1;
  if (report.push) return 0;
  if (report.state === 'incomplete') return 1;
  return verdictOf(report)?.state === 'failed' ? 1 : 0;
}

const renderVerdict = ({ state, untriaged, scored, limit, smallSample }: Verdict): string => {
  if (state === 'not-applicable') {
    return '**Verdict:** not applicable: no Changed mutant is scored, so nothing is untriaged.';
  }
  const basis = smallSample
    ? `none allowed below ${String(SMALL_SAMPLE)} scored`
    : `${String(UNTRIAGED_SHARE_PERCENT)}% of the scored, from raw counts`;
  return `**Verdict:** ${state}. ${String(untriaged)} untriaged of ${String(scored)} scored, against a limit of ${String(limit)} (${basis}). An untriaged mutant is a survived or no-coverage one that no live register entry tolerates.`;
};

const SCORE_NAME: Record<ChangeScope, string> = { change: 'Change score', file: 'File score' };

const changeScoreLine = (report: Extract<ChangeReport, { state: 'complete' }>): string => {
  const { change, target, smallSample, scope, measuresSurface, untriaged } = report;
  const name = SCORE_NAME[scope];
  const mutants = scope === 'file' ? 'mutants' : 'Changed mutants';
  if (change.mutants === 0) {
    const why =
      scope === 'file'
        ? 'the named files hold no mutant'
        : `no mutant overlaps a line this ${measuresSurface ? 'pull request' : 'change'} adds or modifies`;
    return `**${name}:** N/A: ${why}. Target ${String(target)}%.`;
  }
  if (smallSample || change.score === null) {
    return `**${name}:** ${String(scoredOf(change.counts))} scored of ${String(change.mutants)} ${mutants}, fewer than ${String(SMALL_SAMPLE)} scored: ${rawCounts(change.counts)}. The target is zero untriaged survived or no-coverage mutants, and ${remaining(untriaged)}.`;
  }
  return `**${name}:** ${percent(change.score)} of ${String(change.mutants)} ${mutants}, against a target of ${String(target)}%.`;
};

const STALE_WHY: Record<StaleReason, string> = {
  'outside-mutate': 'its file is outside the `mutate` patterns',
  'no-match': 'no mutant matches it',
  ambiguous: 'it matches more than one mutant of its file',
  'not-survived': 'it matches a mutant that is not Survived',
};

const describeEntry = (entry: RegisterEntry): string =>
  `\`${entry.file}\` ${entry.mutator} replacing \`${entry.original}\` with \`${entry.replacement}\``;

const plural = (amount: number, one: string, many: string): string =>
  `${String(amount)} ${amount === 1 ? one : many}`;

const renderRegister = (
  { tolerating, unjudged, stale, expired }: RegisterSummary,
  judged: boolean,
): readonly string[] => [
  '### Register of tolerated mutants',
  '',
  `${plural(tolerating, 'entry tolerates', 'entries tolerate')} a mutant. A stale or expired entry ${judged ? 'excuses nothing from the verdict' : 'fails nothing'}.`,
  '',
  ...(unjudged > 0
    ? [
        `${plural(unjudged, 'entry is', 'entries are')} unjudged: ${unjudged === 1 ? 'its file was' : 'their files were'} not measured by this run.`,
        '',
      ]
    : []),
  ...(stale.length > 0
    ? ['#### Stale', '', ...stale.map((entry) => `- ${describeEntry(entry)}: ${STALE_WHY[entry.why]}.`), '']
    : []),
  ...(expired.length > 0
    ? [
        '#### Expired',
        '',
        ...expired.map(
          (entry) =>
            `- ${describeEntry(entry)}: revisit by ${entry.revisitBy} has passed, so it tolerates nothing.`,
        ),
        '',
      ]
    : []),
];

const NO_BASELINE_WHY: Record<NoBaselineReason, string> = {
  'not-found': 'the history of `main` ends before any commit with a report',
  'too-far-back': `no commit within ${String(BASELINE_WINDOW)} of the merge base has a report`,
  'artifact-missing': 'the report of the Baseline commit has expired or is missing',
  unusable: 'the report of the Baseline commit is unusable',
  'different-mutate': 'the Baseline was measured under different `mutate` patterns',
  'lookup-failed': 'looking for the Baseline failed',
};

const renderRegression = (regression: Regression): readonly string[] => {
  if (regression.state === 'no-baseline') {
    const detail = regression.detail === undefined ? '' : `: ${regression.detail}`;
    return [
      '### Regressed mutants',
      '',
      `**No baseline:** ${NO_BASELINE_WHY[regression.reason]}${detail}. Nothing was compared, so this says nothing about regressions.`,
      '',
    ];
  }
  const { commit, distance, matched, unmatched, ambiguous, regressed, groups } = regression;
  return [
    '### Regressed mutants',
    '',
    `Baseline: \`${commit}\` on \`main\`, ${plural(distance, 'commit', 'commits')} before the merge base. Compared ${String(matched)} matched, ${String(unmatched)} unmatched and ${String(ambiguous)} ambiguous mutants. A Regressed mutant is advisory: it fails nothing.`,
    '',
    regressed === 0
      ? '**Regressed:** none.'
      : `**Regressed:** ${plural(regressed, 'mutant', 'mutants')} killed or timed out in the Baseline and now surviving or not covered.`,
    '',
    ...groups.flatMap((group) => [
      `- \`${group.file}\` ${group.mutator} replacing \`${group.original}\` with \`${group.replacement}\`: Baseline ${group.baselineStatuses.join(' and ')}, ${String(group.shortfall)} fewer detected now.`,
      ...group.locations.map(
        ({ line, column, status, tolerated }) =>
          `  - \`${group.file}:${String(line)}:${String(column)}\` ${status}${tolerated === undefined ? '' : `, tolerated: ${tolerated.reason} Revisit by ${tolerated.revisitBy}.`}`,
      ),
      ...(group.killedBy.length === 0
        ? []
        : [`  - Killed in the Baseline by: ${group.killedBy.map((name) => `\`${name}\``).join(', ')}`]),
    ]),
    ...(groups.length > 0 ? [''] : []),
  ];
};

const NO_MODULE_BASELINE_WHY: Record<NoBaselineReason | 'not-compared', string> = {
  ...NO_BASELINE_WHY,
  'not-compared': 'this run does not look for one',
};

const PUSH_BASELINE_WHY = {
  ...NO_MODULE_BASELINE_WHY,
  'too-far-back': `no commit within ${String(BASELINE_WINDOW)} of the first parent has a report`,
};

const signed = (points: number): string =>
  points > 0 ? `+${points.toFixed(2)}` : points.toFixed(2);

const moduleChangeCell = (row: ModuleRow): string => {
  const { change } = row;
  if (change === undefined) return 'no Baseline';
  if (change.state === 'new') return 'new';
  if (change.state === 'unscored') return 'n/a';
  return signed(change.points);
};

const moduleScoreCell = (row: ModuleRow): string => {
  if (row.smallSample) {
    return `${String(row.untriaged)} untriaged, fewer than ${String(SMALL_SAMPLE)} counted`;
  }
  const text = row.score === null ? 'n/a' : percent(row.score);
  return row.belowTarget ? `**${text}, below ${String(MODULE_TARGET)}%**` : text;
};

const moduleTable = (rows: readonly ModuleRow[]): readonly string[] => [
  '| Module | Killed | Timeout | Survived | No coverage | Errors | Ignored | Tolerated | Score | Change |',
  '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...rows.map(
    (row) =>
      `| \`${row.module}\` | ${String(row.counts.killed)} | ${String(row.counts.timeout)} | ${String(row.counts.survived)} | ${String(row.counts.noCoverage)} | ${String(row.counts.errors)} | ${String(row.counts.ignored)} | ${String(row.tolerated)} | ${moduleScoreCell(row)} | ${moduleChangeCell(row)} |`,
  ),
  '',
];

const renderModuleReport = ({ listing, baseline, modules }: ModuleReport): readonly string[] => {
  const changed = modules.filter((row) => row.changed);
  const others = modules.filter((row) => !row.changed);
  return [
    '## Module score',
    '',
    `Advisory: a low Module score fails nothing. A Module below ${String(MODULE_TARGET)}% is marked. A Module with fewer than ${String(SMALL_SAMPLE)} counted mutants shows its raw counts against a target of zero untriaged survived or no-coverage mutants, not a verdict on its percentage. Tolerated survivors are counted as survived in the score.`,
    '',
    baseline.state === 'compared'
      ? `Baseline: \`${baseline.commit}\` on \`main\`, ${plural(baseline.distance + (listing === 'whole' ? 1 : 0), 'commit', 'commits')} before ${listing === 'whole' ? 'this one' : 'the merge base'}.`
      : `**No baseline:** ${(listing === 'whole' ? PUSH_BASELINE_WHY : NO_MODULE_BASELINE_WHY)[baseline.reason]}${baseline.detail === undefined ? '' : `: ${baseline.detail}`}. No change is shown, and that is never the same as no change.`,
    '',
    ...(listing === 'whole'
      ? ['### All Modules', '', ...moduleTable(modules)]
      : [
          '### Changed Modules',
          '',
          ...(changed.length === 0
            ? ['No Module this change touches holds a mutant.', '']
            : moduleTable(changed)),
          '<details>',
          `<summary>Other Modules (${String(others.length)})</summary>`,
          '',
          ...moduleTable(others),
          '</details>',
          '',
        ]),
  ];
};

const renderModuleSection = (report: ChangeReport): readonly string[] => {
  if (!report.measuresSurface) {
    return [
      'Module scores come only from a full run, which CI makes on the whole mutation surface; this narrowed run reports none.',
      '',
    ];
  }
  if (report.state === 'complete') {
    return report.modules === undefined ? [] : renderModuleReport(report.modules);
  }
  return [
    '## Module score',
    '',
    `**${report.state === 'invalid' ? 'Invalid' : 'Incomplete'}:** ${report.reason}. There is no Module score for this run.`,
    '',
  ];
};

export function renderChangeReport(report: ChangeReport): string {
  const name = report.push ? 'whole-surface score' : SCORE_NAME[report.scope];
  const heading = report.push ? '## Whole-surface score' : `## ${name}`;
  const elapsed = `Elapsed: ${formatElapsed(report.elapsedMs)}.`;

  if (report.state === 'invalid') {
    return [
      heading,
      '',
      `**Invalid:** ${report.reason}. There is no ${name}${report.measuresSurface && !report.push ? ' and no whole-surface score' : ''} for this run, and the step fails.`,
      '',
      elapsed,
      '',
      ...renderModuleSection(report),
    ].join('\n');
  }

  if (report.state === 'incomplete') {
    return [
      heading,
      '',
      `**Incomplete:** ${report.reason}. There is no ${name}${report.measuresSurface && !report.push ? ' and no whole-surface score' : ''} for this run.`,
      '',
      elapsed,
      '',
      ...renderModuleSection(report),
    ].join('\n');
  }

  const { surface, files, unmeasured } = report;
  const changeLine = changeScoreLine(report);
  const surfaceLine = (measured: Measure): string =>
    measured.score === null
      ? `**Whole-surface score:** not applicable: the surface holds no mutant.`
      : `**Whole-surface score:** ${percent(measured.score)} of ${String(measured.mutants)} mutants, the floor that fails below the break threshold.`;

  if (report.push) {
    return [
      heading,
      '',
      ...(surface === undefined ? [] : [surfaceLine(surface), '']),
      ...renderRegister(report.register, false),
      elapsed,
      '',
      ...renderModuleSection(report),
    ].join('\n');
  }

  const verdict = verdictOf(report);
  const lines = [
    heading,
    '',
    changeLine,
    '',
    ...(report.measuresSurface && surface !== undefined ? [surfaceLine(surface), ''] : []),
    ...(verdict === undefined
      ? [`The ${name} is advisory: a low one fails nothing.`, '']
      : [renderVerdict(verdict), '']),
  ];

  if (files.length > 0) {
    lines.push(
      '| File | Kind | Killed | Survived | No coverage | Timeout | Errors | Ignored | Score |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
      ...files.map(
        ({ path: file, kind, counts, score }) =>
          `| \`${file}\` | ${kind} | ${String(counts.killed)} | ${String(counts.survived)} | ${String(counts.noCoverage)} | ${String(counts.timeout)} | ${String(counts.errors)} | ${String(counts.ignored)} | ${score === null ? 'n/a' : percent(score)} |`,
      ),
      '',
    );

    const unkilled = files.flatMap(({ path: file, unkilled: mutants }) =>
      mutants.map(
        ({ line, column, mutator, status }) =>
          `- \`${file}:${String(line)}:${String(column)}\` ${mutator}, ${status}`,
      ),
    );
    if (unkilled.length > 0) lines.push('### Survived and no coverage', '', ...unkilled, '');

    const tolerated = files.flatMap(({ path: file, tolerated: mutants }) =>
      mutants.map(
        ({ line, column, mutator, reason, revisitBy }) =>
          `- \`${file}:${String(line)}:${String(column)}\` ${mutator}, tolerated: ${reason} Revisit by ${revisitBy}.`,
      ),
    );
    if (tolerated.length > 0) lines.push('### Tolerated', '', ...tolerated, '');
  }

  if (unmeasured.length > 0) {
    lines.push(
      '### Not measured',
      '',
      ...unmeasured.map(
        (file) => `- \`${file.path}\`, ${describeKind(file)}: ${WHY_NOT_MEASURED[file.reason]}`,
      ),
      '',
    );
  }

  lines.push(
    ...(report.regression === undefined ? [] : renderRegression(report.regression)),
    ...renderRegister(report.register, verdict !== undefined),
    elapsed,
    '',
    ...renderModuleSection(report),
  );
  return lines.join('\n');
}

export const narrowedStrykerConfig = (
  mutate: readonly string[],
  jsonReport: string,
): Record<string, unknown> => ({
  ...stryker,
  mutate,
  jsonReporter: { fileName: jsonReport },
  thresholds: { high: stryker.thresholds.high, low: stryker.thresholds.low },
});

export const LOCAL_BASE = 'origin/main';
export const LOCAL_REPORT_DIR = 'reports/mutation-changed';
export const LOCAL_STRYKER_JSON = `${LOCAL_REPORT_DIR}/mutation.json`;
export const LOCAL_STRYKER_LOG = `${LOCAL_REPORT_DIR}/stryker.log`;
export const LOCAL_CHANGE_REPORT_MARKDOWN = `${LOCAL_REPORT_DIR}/change-report.md`;
export const LOCAL_CHANGE_REPORT_JSON = `${LOCAL_REPORT_DIR}/change-report.json`;

export type LocalArguments =
  | { readonly ok: true; readonly mode: 'change'; readonly base: string }
  | { readonly ok: true; readonly mode: 'file'; readonly files: readonly string[] }
  | { readonly ok: false; readonly problem: string };

const flagValue = (args: readonly string[], index: number): string | undefined => {
  const value = args[index + 1];
  return value === undefined || value === '' || value.startsWith('-') ? undefined : value;
};

export function parseLocalArguments(args: readonly string[]): LocalArguments {
  let base: string | undefined;
  const files: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index] ?? '';
    if (arg !== '--base' && arg !== '--file') return { ok: false, problem: `unknown argument ${arg}` };
    const value = flagValue(args, index);
    if (value === undefined) {
      return { ok: false, problem: arg === '--base' ? '--base needs a ref' : '--file needs a path' };
    }
    if (arg === '--base') base = value;
    else files.push(value);
    index += 1;
  }
  if (files.length === 0) return { ok: true, mode: 'change', base: base ?? LOCAL_BASE };
  if (base !== undefined) {
    return { ok: false, problem: '--file measures named files whole and cannot be combined with --base' };
  }
  return { ok: true, mode: 'file', files };
}

export type LocalPlan =
  | { readonly kind: 'error'; readonly problem: string }
  | { readonly kind: 'none'; readonly scope: ChangeScope; readonly diff: string }
  | {
      readonly kind: 'run';
      readonly scope: ChangeScope;
      readonly diff: string;
      readonly mutate: readonly string[];
    };

export type DiffReader = (
  base: string,
) => { readonly ok: true; readonly diff: string } | { readonly ok: false; readonly problem: string };

const createdDiff = (file: string): string =>
  [
    `diff --git a/${file} b/${file}`,
    'new file mode 100644',
    '--- /dev/null',
    `+++ b/${file}`,
    '@@ -0,0 +1 @@',
    '+',
  ].join('\n');

function planFiles(input: {
  readonly files: readonly string[];
  readonly mutate: readonly string[];
  readonly exists: (file: string) => boolean;
}): LocalPlan {
  const named = [...new Set(input.files.map((file) => path.posix.normalize(file)))].sort((a, b) =>
    a.localeCompare(b),
  );
  const refusals = named.flatMap((file) => {
    if (!input.exists(file)) return [`${file} does not exist`];
    if (!inSurface(file, input.mutate)) return [`${file} is outside the mutate patterns`];
    return [];
  });
  if (refusals.length > 0) return { kind: 'error', problem: refusals.join('; ') };
  return { kind: 'run', scope: 'file', diff: named.map(createdDiff).join('\n'), mutate: named };
}

export function planLocalRun(input: {
  readonly args: readonly string[];
  readonly mutate: readonly string[];
  readonly readDiff: DiffReader;
  readonly exists: (file: string) => boolean;
}): LocalPlan {
  const args = parseLocalArguments(input.args);
  if (!args.ok) return { kind: 'error', problem: args.problem };
  if (args.mode === 'file') {
    return planFiles({ files: args.files, mutate: input.mutate, exists: input.exists });
  }
  const read = input.readDiff(args.base);
  if (!read.ok) return { kind: 'error', problem: read.problem };

  const mutate = parseDiff(read.diff)
    .filter((file) => !file.deleted && !isOnlyMoved(file) && inSurface(file.path, input.mutate))
    .map((file) => file.path)
    .sort((a, b) => a.localeCompare(b));
  return mutate.length === 0
    ? { kind: 'none', scope: 'change', diff: read.diff }
    : { kind: 'run', scope: 'change', diff: read.diff, mutate };
}

const CI_WORKFLOW = 'ci.yml';
const BASELINE_ARTIFACT = 'mutation-json';
const ARTIFACT_GONE = /no valid artifacts|not found|404|expired|gone/i;

const gh = (args: readonly string[]): string => runGh(args, process.env);

const ghJson = (endpoint: string): Record<string, unknown> => {
  const parsed: unknown = JSON.parse(gh(['api', endpoint]));
  if (!isRecord(parsed)) throw new Error(`${endpoint} did not answer with an object`);
  return parsed;
};

const listOf = (value: unknown): readonly Record<string, unknown>[] =>
  Array.isArray(value) ? (value as readonly unknown[]).filter(isRecord) : [];

function runWithArtifact(repository: string, commit: string): number | undefined {
  const listing = ghJson(
    `repos/${repository}/actions/workflows/${CI_WORKFLOW}/runs?head_sha=${commit}&branch=main&event=push&status=completed`,
  );
  for (const run of listOf(listing['workflow_runs'])) {
    const id = run['id'];
    if (typeof id !== 'number') continue;
    const artifacts = listOf(
      ghJson(`repos/${repository}/actions/runs/${String(id)}/artifacts?name=${BASELINE_ARTIFACT}`)['artifacts'],
    );
    if (artifacts.some((artifact) => artifact['expired'] === false)) return id;
  }
  return undefined;
}

async function mutateAt(commit: string): Promise<readonly string[]> {
  const config = git(process.cwd(), ['show', `${commit}:stryker.config.ts`]);
  if (!config.ok) throw new Error(config.problem);
  const directory = mkdtempSync(path.join(tmpdir(), 'baseline-stryker-'));
  const file = path.join(directory, 'stryker.config.ts');
  writeFileSync(file, config.stdout);
  const loaded = (await import(pathToFileURL(file).href)) as { readonly default?: { readonly mutate?: unknown } };
  const mutate = loaded.default?.mutate;
  if (!Array.isArray(mutate) || !mutate.every((pattern) => typeof pattern === 'string')) {
    throw new Error(`stryker.config.ts at ${commit} holds no mutate patterns`);
  }
  return mutate;
}

async function findBaseline(push: boolean): Promise<BaselineInput> {
  const repository = process.env['GITHUB_REPOSITORY'] ?? '';
  if (repository === '') throw new Error('GITHUB_REPOSITORY is not set');
  const found = findMergeBase(process.cwd(), 'origin/main');
  if (!found.ok) throw new Error(found.problem);
  const listed = git(process.cwd(), [
    'rev-list',
    '--first-parent',
    `--max-count=${String(BASELINE_WINDOW + 2 + (push ? 1 : 0))}`,
    found.mergeBase,
  ]);
  if (!listed.ok) throw new Error(listed.problem);
  const ancestors = listed.stdout
    .split('\n')
    .filter((commit) => commit !== '')
    .slice(push ? 1 : 0);

  const runs = new Map<string, number>();
  for (const commit of ancestors.slice(0, BASELINE_WINDOW + 1)) {
    const run = runWithArtifact(repository, commit);
    if (run !== undefined) runs.set(commit, run);
  }
  const selected = selectBaseline(ancestors, new Set(runs.keys()));
  if (!selected.found) return selected;

  const run = runs.get(selected.commit);
  if (run === undefined) throw new Error(`no run found for ${selected.commit}`);
  const directory = mkdtempSync(path.join(tmpdir(), 'baseline-report-'));
  try {
    gh(['run', 'download', String(run), '--repo', repository, '--name', BASELINE_ARTIFACT, '--dir', directory]);
  } catch (error) {
    if (error instanceof Error && ARTIFACT_GONE.test(error.message)) {
      return { found: false, reason: 'artifact-missing' };
    }
    throw error;
  }
  const reportFile = path.join(directory, 'mutation.json');
  const renames = git(process.cwd(), [...DIFF_ARGUMENTS, selected.commit, found.head]);
  if (!renames.ok) throw new Error(renames.problem);
  return {
    found: true,
    report: existsSync(reportFile) ? readFileSync(reportFile, 'utf8') : undefined,
    commit: selected.commit,
    distance: selected.distance,
    mutate: await mutateAt(selected.commit),
    renames: renames.stdout,
  };
}

async function findBaselineOrSay(): Promise<BaselineInput> {
  try {
    return await findBaseline(true);
  } catch (error) {
    return {
      found: false,
      reason: 'lookup-failed',
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

if (import.meta.main) {
  const isPullRequest = process.env['GITHUB_EVENT_NAME'] === 'pull_request';
  const base = process.argv[2];
  if (isPullRequest && (base === undefined || base === '')) {
    throw new Error('Usage: node tools/change-score.ts <base-ref>');
  }

  let diff = '';
  if (isPullRequest) {
    const found = findMergeBase(process.cwd(), base ?? '');
    if (!found.ok) throw new Error(found.problem);
    const changes = git(process.cwd(), [...DIFF_ARGUMENTS, found.mergeBase, found.head]);
    if (!changes.ok) throw new Error(changes.problem);
    diff = changes.stdout;
  }
  const startedAt = Number(process.env['MUTATION_STARTED_AT']);

  const report = buildChangeReport({
    report: existsSync(STRYKER_JSON) ? readFileSync(STRYKER_JSON, 'utf8') : undefined,
    register: existsSync(TOLERATED_REGISTER) ? readFileSync(TOLERATED_REGISTER, 'utf8') : undefined,
    runDay: new Date().toISOString().slice(0, 10),
    diff,
    mutate: stryker.mutate,
    push: !isPullRequest,
    baseline: isPullRequest ? await findBaseline(false) : await findBaselineOrSay(),
    elapsedMs: Number.isFinite(startedAt) && startedAt > 0 ? Date.now() - startedAt * 1000 : undefined,
  });
  const markdown = renderChangeReport(report);

  mkdirSync(REPORT_DIR, { recursive: true });
  writeFileSync(CHANGE_REPORT_MARKDOWN, markdown);
  writeFileSync(CHANGE_REPORT_JSON, `${JSON.stringify(report, null, 2)}\n`);

  const summary = process.env['GITHUB_STEP_SUMMARY'];
  if (summary !== undefined && summary !== '') appendFileSync(summary, markdown);
  console.log(markdown);
  process.exitCode = exitCodeOf(report);
}
