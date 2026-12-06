import { describe, expect, it } from 'vitest';
import type { GhEnv } from '../gh.ts';
import {
  formatClassification,
  ISSUE_TYPE_NAMES,
  KIND_NAMES,
  readClassification,
  readStatus,
  setType,
  setKind,
  setPriority,
  setEffort,
  PRIORITY_NAMES,
  EFFORT_NAMES,
  setStatus,
  STATUS_NAMES,
  type StatusName,
} from '../tracker';

type Call = { readonly args: readonly string[]; readonly env: GhEnv };

function fakeGh(outputs: readonly string[] = []) {
  const calls: Call[] = [];
  const gh = (args: readonly string[], env: GhEnv): string => {
    calls.push({ args, env });
    return outputs[calls.length - 1] ?? '';
  };
  return { gh, calls };
}

const missingMessage = /BOARD_TOKEN.*project.*read:org/;

describe('board token', () => {
  it('hands gh the board token over a GH_TOKEN and GITHUB_TOKEN already present', () => {
    const { gh, calls } = fakeGh(['Ready']);
    readStatus(7, { env: { BOARD_TOKEN: 'board', GH_TOKEN: 'app', GITHUB_TOKEN: 'app-too', HOME: '/home' }, gh });
    expect(calls[0]?.env['GH_TOKEN']).toBe('board');
    expect(calls[0]?.env['GITHUB_TOKEN']).toBeUndefined();
    expect(calls[0]?.env['HOME']).toBe('/home');
  });

  it.each([{ BOARD_TOKEN: undefined }, { BOARD_TOKEN: '' }, {}])(
    'throws naming the variable and both scopes, without calling gh, for %j',
    (env) => {
      const read = fakeGh();
      expect(() => readStatus(7, { env: { ...env, GH_TOKEN: 'app' }, gh: read.gh })).toThrow(missingMessage);
      expect(read.calls).toEqual([]);
      const write = fakeGh();
      expect(() => { setStatus(7, 'Ready', { env, gh: write.gh }); }).toThrow(missingMessage);
      expect(write.calls).toEqual([]);
    },
  );

  it('surfaces the message a failing gh runner throws', () => {
    const gh = (): string => {
      throw new Error('unknown owner type');
    };
    expect(() => { setStatus(7, 'Ready', { env: { BOARD_TOKEN: 'board' }, gh }); }).toThrow('unknown owner type');
  });
});

describe('reading a Status', () => {
  it('returns the Status name gh printed', () => {
    const { gh, calls } = fakeGh(['In Progress']);
    expect(readStatus(7, { env: { BOARD_TOKEN: 'board' }, gh })).toBe('In Progress');
    expect(calls[0]?.args).toContain('number=7');
  });

  it('reports an issue that is not on the board as undefined', () => {
    const { gh } = fakeGh(['']);
    expect(readStatus(7, { env: { BOARD_TOKEN: 'board' }, gh })).toBeUndefined();
  });
});

describe('setting a Status', () => {
  const taskAnswer = JSON.stringify({ data: { repository: { issue: { issueType: { name: 'Task' }, issueFieldValues: { nodes: [] } } } } });
  const outputsFor = (status: StatusName): readonly string[] => (status === 'Ready' ? [taskAnswer, 'PVTI_item'] : ['PVTI_item']);
  const optionOf = (status: StatusName): string | undefined => {
    const { gh, calls } = fakeGh(outputsFor(status));
    setStatus(7, status, { env: { BOARD_TOKEN: 'board' }, gh });
    const edit = calls.at(-1)?.args ?? [];
    return edit[edit.indexOf('--single-select-option-id') + 1];
  };

  it('adds the issue to the board then edits the item it returned', () => {
    const { gh, calls } = fakeGh(['PVTI_item']);
    setStatus(7, 'Done', { env: { BOARD_TOKEN: 'board' }, gh });
    expect(calls[0]?.args).toContain('https://github.com/kinchi22/credebi/issues/7');
    expect(calls[0]?.args.slice(0, 2)).toEqual(['project', 'item-add']);
    expect(calls[1]?.args.slice(0, 2)).toEqual(['project', 'item-edit']);
    expect(calls[1]?.args[calls[1].args.indexOf('--id') + 1]).toBe('PVTI_item');
    expect(calls.every((call) => call.env['GH_TOKEN'] === 'board')).toBe(true);
  });

  it('passes a distinct option id for each Status name', () => {
    const options = STATUS_NAMES.map(optionOf);
    expect(options).toHaveLength(5);
    expect(new Set(options).size).toBe(5);
    expect(optionOf('Ready')).toBe('412e474e');
    expect(optionOf('Done')).toBe('98236657');
  });
});

const appEnv = { GH_TOKEN: 'app', BOARD_TOKEN: 'board', HOME: '/home' };

const queryOf = (args: readonly string[] | undefined): string =>
  (args ?? []).find((arg) => arg.startsWith('query=')) ?? '';

const answer = (type: string | null, values: readonly (object | null)[]): string =>
  JSON.stringify({ data: { repository: { issue: { issueType: type === null ? null : { name: type }, issueFieldValues: { nodes: values } } } } });

const kindValue = (name: string): object => ({ name, field: { id: 'IFSS_kgDOAwkTYg' } });
const priorityValue = (name: string): object => ({ name, field: { id: 'IFSS_kgDOAwkRRQ' } });
const effortValue = (name: string): object => ({ name, field: { id: 'IFSS_kgDOAwkRSA' } });

describe('reading Type and Kind', () => {
  it('returns both when set, with the environment authentication untouched', () => {
    const { gh, calls } = fakeGh([answer('Feature', [kindValue('Infra')])]);
    expect(readClassification(7, { env: appEnv, gh })).toEqual({ type: 'Feature', kind: 'Infra', priority: undefined, effort: undefined });
    expect(calls[0]?.env).toEqual(appEnv);
    expect(calls[0]?.args).toContain('number=7');
  });

  it('reports each as undefined when unset', () => {
    const { gh } = fakeGh([answer(null, [])]);
    expect(readClassification(7, { env: appEnv, gh })).toEqual({ type: undefined, kind: undefined, priority: undefined, effort: undefined });
  });

  it('reports a Type without a Kind', () => {
    const { gh } = fakeGh([answer('Task', [])]);
    expect(readClassification(7, { env: appEnv, gh })).toEqual({ type: 'Task', kind: undefined, priority: undefined, effort: undefined });
  });

  it('picks the Kind by the field id, ignoring another field and a value with no field', () => {
    const other = { name: 'P1', field: { id: 'IFSS_other' } };
    const { gh } = fakeGh([answer('Feature', [other, {}, null, kindValue('Polish')])]);
    expect(readClassification(7, { env: appEnv, gh }).kind).toBe('Polish');
  });

  it('does not take a value named Kind from another field for the Kind', () => {
    const { gh } = fakeGh([answer('Feature', [{ name: 'Kind', field: { id: 'IFSS_other' } }])]);
    expect(readClassification(7, { env: appEnv, gh }).kind).toBeUndefined();
  });
});

describe('reading Priority and Effort', () => {
  it('returns each by its own field id', () => {
    const { gh } = fakeGh([answer('Feature', [kindValue('Infra'), effortValue('High'), priorityValue('P1')])]);
    expect(readClassification(7, { env: appEnv, gh })).toEqual({
      type: 'Feature',
      kind: 'Infra',
      priority: 'P1',
      effort: 'High',
    });
  });

  it('does not take the Priority for the Effort or the reverse', () => {
    const { gh } = fakeGh([answer('Bug', [priorityValue('P0')])]);
    const read = readClassification(7, { env: appEnv, gh });
    expect(read.priority).toBe('P0');
    expect(read.effort).toBeUndefined();
  });
});

describe('formatting a classification', () => {
  it('prints each value', () => {
    expect(
      formatClassification({ type: 'Feature', kind: 'Infra', priority: 'P2', effort: 'Low' }),
    ).toBe('Type: Feature\nKind: Infra\nPriority: P2\nEffort: Low');
  });

  it('says so when one is unset', () => {
    expect(
      formatClassification({ type: undefined, kind: undefined, priority: undefined, effort: undefined }),
    ).toBe('Type: not set\nKind: not set\nPriority: not set\nEffort: not set');
  });
});

describe('setting a Type', () => {
  const typeIdOf = (type: string): string | undefined => {
    const { gh, calls } = fakeGh(['I_node']);
    setType(7, type, { env: appEnv, gh });
    return /issueTypeId: "([^"]+)"/.exec(queryOf(calls[1]?.args))?.[1];
  };

  it('looks the issue up then sets its Type with the environment authentication', () => {
    const { gh, calls } = fakeGh(['I_node']);
    setType(7, 'Task', { env: appEnv, gh });
    expect(calls).toHaveLength(2);
    expect(calls[0]?.args).toContain('number=7');
    expect(queryOf(calls[1]?.args)).toContain('updateIssueIssueType');
    expect(calls[1]?.args).toContain('id=I_node');
    expect(calls.every((call) => call.env['GH_TOKEN'] === 'app')).toBe(true);
  });

  it('passes the id GitHub holds for each name', () => {
    expect(ISSUE_TYPE_NAMES.map((name) => [name, typeIdOf(name)])).toEqual([
      ['Task', 'IT_kwDOAPo8ps4EzDuY'],
      ['Bug', 'IT_kwDOAPo8ps4EzDuZ'],
      ['Feature', 'IT_kwDOAPo8ps4EzDua'],
    ]);
  });

  it.each(['task', 'Epic', ''])('refuses %j before calling gh', (value) => {
    const { gh, calls } = fakeGh();
    expect(() => { setType(7, value, { env: appEnv, gh }); }).toThrow(/Task, Bug, Feature/);
    expect(calls).toEqual([]);
  });
});

describe('setting a Kind', () => {
  const optionOf = (kind: string): string | undefined => {
    const { gh, calls } = fakeGh(['I_node']);
    setKind(7, kind, { env: appEnv, gh });
    return /singleSelectOptionId: "([^"]+)"/.exec(queryOf(calls[1]?.args))?.[1];
  };

  it('sets the Kind field on the issue it looked up', () => {
    const { gh, calls } = fakeGh(['I_node']);
    setKind(7, 'Infra', { env: appEnv, gh });
    expect(queryOf(calls[1]?.args)).toContain('setIssueFieldValue');
    expect(queryOf(calls[1]?.args)).toContain('IFSS_kgDOAwkTYg');
    expect(calls[1]?.args).toContain('id=I_node');
    expect(calls.every((call) => call.env['GH_TOKEN'] === 'app')).toBe(true);
  });

  it('passes the option id GitHub holds for each Kind', () => {
    expect(KIND_NAMES.map((name) => [name, optionOf(name)])).toEqual([
      ['Agent', 'IFSSO_kgDOBVC-mw'],
      ['Capability', 'IFSSO_kgDOBVC-nA'],
      ['Improvement', 'IFSSO_kgDOBVC-nQ'],
      ['Infra', 'IFSSO_kgDOBVC-ng'],
      ['Polish', 'IFSSO_kgDOBVC-nw'],
    ]);
  });

  it.each(['infra', 'Bogus', 'P0'])('refuses %j before calling gh', (value) => {
    const { gh, calls } = fakeGh();
    expect(() => { setKind(7, value, { env: appEnv, gh }); }).toThrow(/Agent, Capability, Improvement, Infra, Polish/);
    expect(calls).toEqual([]);
  });
});

describe('setting a Priority', () => {
  const optionOf = (value: string): string | undefined => {
    const { gh, calls } = fakeGh(['I_node']);
    setPriority(7, value, { env: appEnv, gh });
    return /singleSelectOptionId: "([^"]+)"/.exec(queryOf(calls[1]?.args))?.[1];
  };

  it('sets the Priority field on the issue it looked up', () => {
    const { gh, calls } = fakeGh(['I_node']);
    setPriority(7, 'P1', { env: appEnv, gh });
    expect(queryOf(calls[1]?.args)).toContain('setIssueFieldValue');
    expect(queryOf(calls[1]?.args)).toContain('fieldId: "IFSS_kgDOAwkRRQ"');
    expect(calls[1]?.args).toContain('id=I_node');
    expect(calls.every((call) => call.env['GH_TOKEN'] === 'app')).toBe(true);
  });

  it('passes the option id GitHub holds for each Priority', () => {
    expect(PRIORITY_NAMES.map((name) => [name, optionOf(name)])).toEqual([
      ['P0', 'IFSSO_kgDOBVC66A'],
      ['P1', 'IFSSO_kgDOBVC66Q'],
      ['P2', 'IFSSO_kgDOBVC66g'],
      ['P3', 'IFSSO_kgDOBVC66w'],
    ]);
  });

  it.each(['p0', 'P4', 'High', ''])('refuses %j before calling gh', (value) => {
    const { gh, calls } = fakeGh();
    expect(() => { setPriority(7, value, { env: appEnv, gh }); }).toThrow(/P0, P1, P2, P3/);
    expect(calls).toEqual([]);
  });
});

describe('setting an Effort', () => {
  const optionOf = (value: string): string | undefined => {
    const { gh, calls } = fakeGh(['I_node']);
    setEffort(7, value, { env: appEnv, gh });
    return /singleSelectOptionId: "([^"]+)"/.exec(queryOf(calls[1]?.args))?.[1];
  };

  it('sets the Effort field on the issue it looked up', () => {
    const { gh, calls } = fakeGh(['I_node']);
    setEffort(7, 'High', { env: appEnv, gh });
    expect(queryOf(calls[1]?.args)).toContain('fieldId: "IFSS_kgDOAwkRSA"');
    expect(calls[1]?.args).toContain('id=I_node');
    expect(calls.every((call) => call.env['GH_TOKEN'] === 'app')).toBe(true);
  });

  it('passes the option id GitHub holds for each Effort', () => {
    expect(EFFORT_NAMES.map((name) => [name, optionOf(name)])).toEqual([
      ['Low', 'IFSSO_kgDOBVC67g'],
      ['Medium', 'IFSSO_kgDOBVC67Q'],
      ['High', 'IFSSO_kgDOBVC67A'],
    ]);
  });

  it.each(['low', 'Huge', 'P0'])('refuses %j before calling gh', (value) => {
    const { gh, calls } = fakeGh();
    expect(() => { setEffort(7, value, { env: appEnv, gh }); }).toThrow(/Low, Medium, High/);
    expect(calls).toEqual([]);
  });
});

describe('setting Ready', () => {
  const ready = (type: string | null, values: readonly (object | null)[]) => {
    const fake = fakeGh([answer(type, values), 'PVTI_item']);
    const run = (): void => {
      setStatus(7, 'Ready', { env: appEnv, gh: fake.gh });
    };
    return { ...fake, run };
  };
  const added = (calls: readonly Call[]): boolean => calls.some((call) => call.args[1] === 'item-add' || call.args[1] === 'item-edit');
  const all = [kindValue('Infra'), priorityValue('P1'), effortValue('Low')];

  it.each([
    ['Kind, Priority, Effort', []],
    ['Priority, Effort', [kindValue('Infra')]],
    ['Kind, Effort', [priorityValue('P1')]],
    ['Kind, Priority', [effortValue('Low')]],
    ['Effort', [kindValue('Infra'), priorityValue('P1')]],
    ['Kind', [priorityValue('P1'), effortValue('Low')]],
    ['Priority', [kindValue('Infra'), effortValue('Low')]],
  ])('refuses a Feature, naming the issue and %s, and sets nothing', (missing, values) => {
    const { run, calls } = ready('Feature', values);
    expect(run).toThrow(`#7 is a Feature and cannot be Ready: ${missing} not set.`);
    expect(added(calls)).toBe(false);
  });

  it('sets a Feature that has Kind, Priority and Effort', () => {
    const { run, calls } = ready('Feature', all);
    run();
    expect(calls.at(-1)?.args.slice(0, 2)).toEqual(['project', 'item-edit']);
  });

  it('refuses a Bug without a Priority and sets nothing', () => {
    const { run, calls } = ready('Bug', [kindValue('Infra'), effortValue('Low')]);
    expect(run).toThrow('#7 is a Bug and cannot be Ready: Priority not set.');
    expect(added(calls)).toBe(false);
  });

  it('sets a Bug that has a Priority', () => {
    const { run, calls } = ready('Bug', [priorityValue('P2')]);
    run();
    expect(added(calls)).toBe(true);
  });

  it('sets a Task with no fields', () => {
    const { run, calls } = ready('Task', []);
    run();
    expect(added(calls)).toBe(true);
  });

  it('reads the issue with the environment token and writes the board with the board token', () => {
    const { run, calls } = ready('Task', []);
    run();
    expect(calls.map((call) => [call.args[0], call.env['GH_TOKEN']])).toEqual([
      ['api', 'app'],
      ['project', 'board'],
      ['project', 'board'],
    ]);
    expect(calls[1]?.args[1]).toBe('item-add');
    expect(calls[2]?.args[1]).toBe('item-edit');
  });

  it('refuses an issue with no Issue Type, naming the missing Type, and sets nothing', () => {
    const { run, calls } = ready(null, [kindValue('Infra'), priorityValue('P1'), effortValue('Low')]);
    expect(run).toThrow('#7 cannot be Ready: Issue Type not set.');
    expect(added(calls)).toBe(false);
  });

  it('refuses an Issue Type the tool does not know and sets nothing', () => {
    const { run, calls } = ready('Epic', []);
    expect(run).toThrow('#7 cannot be Ready: Issue Type Epic is not one of Task, Bug, Feature.');
    expect(added(calls)).toBe(false);
  });

  it('does not read the issue for any other Status', () => {
    for (const status of STATUS_NAMES.filter((name) => name !== 'Ready')) {
      const { gh, calls } = fakeGh(['PVTI_item']);
      setStatus(7, status, { env: appEnv, gh });
      expect(calls.map((call) => call.args[0])).toEqual(['project', 'project']);
    }
  });
});
