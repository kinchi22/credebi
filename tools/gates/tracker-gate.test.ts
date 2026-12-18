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
  PRIORITY_NAMES,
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

const OPTION_NAMES: Readonly<Record<string, StatusName>> = {
  f75ad846: 'Backlog',
  '412e474e': 'Ready',
  '47fc9ee4': 'In Progress',
  '02ce40ea': 'In Review',
  '98236657': 'Done',
};

type Board = {
  status: string | undefined;
  reads: number;
  edits: number;
  slept: number;
  onAdd: (board: Board) => void;
  onEdit: (board: Board, status: StatusName) => void;
  onRead: (board: Board) => void;
};

const taskClassification = JSON.stringify({
  data: { repository: { issue: { issueType: { name: 'Task' }, issueFieldValues: { nodes: [] } } } },
});

function fakeBoard(overrides: Partial<Board> = {}) {
  const board: Board = {
    status: undefined,
    reads: 0,
    edits: 0,
    slept: 0,
    onAdd: () => undefined,
    onEdit: (state, status) => {
      state.status = status;
    },
    onRead: () => undefined,
    ...overrides,
  };
  const calls: Call[] = [];
  const gh = (args: readonly string[], env: GhEnv): string => {
    calls.push({ args, env });
    if (args[0] === 'project' && args[1] === 'item-add') {
      board.onAdd(board);
      return 'PVTI_item';
    }
    if (args[0] === 'project' && args[1] === 'item-edit') {
      board.edits += 1;
      const option = args[args.indexOf('--single-select-option-id') + 1] ?? '';
      board.onEdit(board, OPTION_NAMES[option] ?? 'Backlog');
      return '';
    }
    if (queryOf(args).includes('projectItems')) {
      board.reads += 1;
      board.onRead(board);
      return board.status ?? '';
    }
    return taskClassification;
  };
  const sleep = (): void => {
    board.slept += 1;
  };
  return { board, calls, deps: { env: { BOARD_TOKEN: 'board' }, gh, sleep }, gh, sleep };
}

const noSleep = (): void => undefined;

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
      expect(() => { setStatus(7, 'Ready', { env, gh: write.gh, sleep: noSleep }); }).toThrow(missingMessage);
      expect(write.calls).toEqual([]);
    },
  );

  it('surfaces the message a failing gh runner throws', () => {
    const gh = (): string => {
      throw new Error('unknown owner type');
    };
    expect(() => { setStatus(7, 'Ready', { env: { BOARD_TOKEN: 'board' }, gh, sleep: noSleep }); }).toThrow('unknown owner type');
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
  const optionOf = (status: StatusName): string | undefined => {
    const { deps, calls } = fakeBoard({ status: 'Backlog' });
    setStatus(7, status, deps);
    const edit = calls.find((call) => call.args[1] === 'item-edit')?.args ?? [];
    return edit[edit.indexOf('--single-select-option-id') + 1];
  };

  it('adds the issue to the board then edits the item it returned', () => {
    const { deps, calls } = fakeBoard({ status: 'Backlog' });
    setStatus(7, 'Done', deps);
    const add = calls.find((call) => call.args[1] === 'item-add');
    const edit = calls.find((call) => call.args[1] === 'item-edit');
    expect(add?.args).toContain('https://github.com/kinchi22/credebi/issues/7');
    expect(edit?.args[edit.args.indexOf('--id') + 1]).toBe('PVTI_item');
    expect(calls.every((call) => call.env['GH_TOKEN'] === 'board')).toBe(true);
  });

  it('passes a distinct option id for each Status name', () => {
    const options = STATUS_NAMES.map(optionOf);
    expect(options).toHaveLength(5);
    expect(new Set(options).size).toBe(5);
    expect(optionOf('Ready')).toBe('412e474e');
    expect(optionOf('Done')).toBe('98236657');
  });

  it('keeps the Status of a card already on the board, without waiting for the automation', () => {
    const { board, deps } = fakeBoard({ status: 'Backlog' });
    setStatus(7, 'In Progress', deps);
    expect(board.status).toBe('In Progress');
    expect(board.edits).toBe(1);
  });

  it('waits for the automation to give a card with no Status its Backlog, then sets the Status asked for', () => {
    const { board, deps } = fakeBoard({
      onRead: (state) => {
        if (state.reads === 4 && state.status === undefined) state.status = 'Backlog';
      },
    });
    setStatus(7, 'In Progress', deps);
    expect(board.status).toBe('In Progress');
    expect(board.edits).toBe(1);
  });

  it('ends with the Status asked for on an issue the call adds to the board', () => {
    const { board, deps } = fakeBoard({
      onAdd: (state) => {
        state.onRead = (inner) => {
          if (inner.status === undefined) inner.status = 'Backlog';
        };
      },
    });
    setStatus(7, 'In Review', deps);
    expect(board.status).toBe('In Review');
  });

  it('sets the Status anyway when none appears within the wait, and then confirms it', () => {
    const { board, deps } = fakeBoard();
    setStatus(7, 'Ready', deps);
    expect(board.status).toBe('Ready');
    expect(board.edits).toBe(1);
    expect(board.slept).toBeGreaterThan(5);
  });

  it('stops waiting for a Status that never appears after a bounded number of reads', () => {
    const { board, deps } = fakeBoard({ onEdit: () => undefined });
    expect(() => { setStatus(7, 'Ready', deps); }).toThrow();
    expect(board.slept).toBeLessThan(40);
  });

  it('confirms the Status over about five seconds of reads', () => {
    const { board, deps } = fakeBoard({ status: 'Backlog' });
    const sleeps: number[] = [];
    setStatus(7, 'Done', { ...deps, sleep: (ms) => { sleeps.push(ms); } });
    expect(board.status).toBe('Done');
    expect(sleeps.reduce((sum, ms) => sum + ms, 0)).toBe(5000);
    expect(board.reads).toBe(11);
  });

  it('fails naming the issue, the Status asked for and the one found when a read differs', () => {
    const { deps } = fakeBoard({
      status: 'Backlog',
      onEdit: (state) => {
        state.onRead = (inner) => {
          if (inner.reads >= 4) inner.status = 'Backlog';
        };
        state.status = 'In Progress';
      },
    });
    expect(() => { setStatus(7, 'In Progress', deps); }).toThrow(
      '#7 was set to In Progress, but the board shows Backlog.',
    );
  });

  it('fails when the card has left the board', () => {
    const { deps } = fakeBoard({
      status: 'Backlog',
      onEdit: (state) => {
        state.status = undefined;
      },
    });
    expect(() => { setStatus(7, 'Done', deps); }).toThrow('#7 was set to Done, but the board shows not on the board.');
  });

  it('does not set a Status that did not hold a second time', () => {
    const { board, deps } = fakeBoard({
      status: 'Backlog',
      onEdit: (state) => {
        state.status = 'Backlog';
      },
    });
    expect(() => { setStatus(7, 'In Progress', deps); }).toThrow();
    expect(board.edits).toBe(1);
  });
});

const appEnv = { GH_TOKEN: 'app', BOARD_TOKEN: 'board', HOME: '/home' };

const queryOf = (args: readonly string[] | undefined): string =>
  (args ?? []).find((arg) => arg.startsWith('query=')) ?? '';

const answer = (type: string | null, values: readonly (object | null)[]): string =>
  JSON.stringify({ data: { repository: { issue: { issueType: type === null ? null : { name: type }, issueFieldValues: { nodes: values } } } } });

const kindValue = (name: string): object => ({ name, field: { id: 'IFSS_kgDOAwkTYg' } });
const priorityValue = (name: string): object => ({ name, field: { id: 'IFSS_kgDOAwkRRQ' } });

describe('reading Type and Kind', () => {
  it('returns both when set, with the environment authentication untouched', () => {
    const { gh, calls } = fakeGh([answer('Feature', [kindValue('Infra')])]);
    expect(readClassification(7, { env: appEnv, gh })).toEqual({ type: 'Feature', kind: 'Infra', priority: undefined });
    expect(calls[0]?.env).toEqual(appEnv);
    expect(calls[0]?.args).toContain('number=7');
  });

  it('reports each as undefined when unset', () => {
    const { gh } = fakeGh([answer(null, [])]);
    expect(readClassification(7, { env: appEnv, gh })).toEqual({ type: undefined, kind: undefined, priority: undefined });
  });

  it('reports a Type without a Kind', () => {
    const { gh } = fakeGh([answer('Task', [])]);
    expect(readClassification(7, { env: appEnv, gh })).toEqual({ type: 'Task', kind: undefined, priority: undefined });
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

describe('reading Priority', () => {
  it('returns it by its own field id', () => {
    const { gh } = fakeGh([answer('Feature', [kindValue('Infra'), priorityValue('P1')])]);
    expect(readClassification(7, { env: appEnv, gh })).toEqual({
      type: 'Feature',
      kind: 'Infra',
      priority: 'P1',
    });
  });

  it('does not take the Priority for the Kind or the reverse', () => {
    const { gh } = fakeGh([answer('Bug', [priorityValue('P0')])]);
    const read = readClassification(7, { env: appEnv, gh });
    expect(read.priority).toBe('P0');
    expect(read.kind).toBeUndefined();
  });
});

describe('formatting a classification', () => {
  it('prints each value', () => {
    expect(
      formatClassification({ type: 'Feature', kind: 'Infra', priority: 'P2' }),
    ).toBe('Type: Feature\nKind: Infra\nPriority: P2');
  });

  it('says so when one is unset', () => {
    expect(
      formatClassification({ type: undefined, kind: undefined, priority: undefined }),
    ).toBe('Type: not set\nKind: not set\nPriority: not set');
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

describe('setting Ready', () => {
  const ready = (type: string | null, values: readonly (object | null)[]) => {
    const fake = fakeBoard({ status: 'Backlog' });
    const gh = (args: readonly string[], env: GhEnv): string => {
      if (args[0] === 'api' && queryOf(args).includes('issueType')) {
        fake.calls.push({ args, env });
        return answer(type, values);
      }
      return fake.gh(args, env);
    };
    const run = (): void => {
      setStatus(7, 'Ready', { env: appEnv, gh, sleep: noSleep });
    };
    return { ...fake, run };
  };
  const added = (calls: readonly Call[]): boolean => calls.some((call) => call.args[1] === 'item-add' || call.args[1] === 'item-edit');
  const all = [kindValue('Infra'), priorityValue('P1')];

  it.each([
    ['Kind, Priority', []],
    ['Priority', [kindValue('Infra')]],
    ['Kind', [priorityValue('P1')]],
  ])('refuses a Feature, naming the issue and %s, and sets nothing', (missing, values) => {
    const { run, calls } = ready('Feature', values);
    expect(run).toThrow(`#7 is a Feature and cannot be Ready: ${missing} not set.`);
    expect(added(calls)).toBe(false);
  });

  it('sets a Feature that has Kind and Priority', () => {
    const { run, board } = ready('Feature', all);
    run();
    expect(board.status).toBe('Ready');
  });

  it('refuses a Bug without a Priority and sets nothing', () => {
    const { run, calls } = ready('Bug', [kindValue('Infra')]);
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
    const writes = calls.filter((call) => call.args[0] === 'project');
    expect(calls[0]?.env['GH_TOKEN']).toBe('app');
    expect(writes.map((call) => [call.args[1], call.env['GH_TOKEN']])).toEqual([
      ['item-add', 'board'],
      ['item-edit', 'board'],
    ]);
  });

  it('refuses an issue with no Issue Type, naming the missing Type, and sets nothing', () => {
    const { run, calls } = ready(null, [kindValue('Infra'), priorityValue('P1')]);
    expect(run).toThrow('#7 cannot be Ready: Issue Type not set.');
    expect(added(calls)).toBe(false);
  });

  it('refuses an issue type the tool does not know and sets nothing', () => {
    const { run, calls } = ready('Epic', []);
    expect(run).toThrow('#7 cannot be Ready: Issue Type Epic is not one of Task, Bug, Feature.');
    expect(added(calls)).toBe(false);
  });

  it('does not read the issue for any other Status', () => {
    for (const status of STATUS_NAMES.filter((name) => name !== 'Ready')) {
      const { deps, calls } = fakeBoard({ status: 'Backlog' });
      setStatus(7, status, { ...deps, env: appEnv });
      expect(calls.some((call) => queryOf(call.args).includes('issueType'))).toBe(false);
    }
  });
});
