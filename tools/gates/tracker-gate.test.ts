import { describe, expect, it } from 'vitest';
import type { GhEnv } from '../gh.ts';
import {
  ISSUE_TYPE_NAMES,
  KIND_NAMES,
  readClassification,
  readStatus,
  setType,
  setKind,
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
  const optionOf = (status: StatusName): string | undefined => {
    const { gh, calls } = fakeGh(['PVTI_item']);
    setStatus(7, status, { env: { BOARD_TOKEN: 'board' }, gh });
    const edit = calls[1]?.args ?? [];
    return edit[edit.indexOf('--single-select-option-id') + 1];
  };

  it('adds the issue to the board then edits the item it returned', () => {
    const { gh, calls } = fakeGh(['PVTI_item']);
    setStatus(7, 'Ready', { env: { BOARD_TOKEN: 'board' }, gh });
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

describe('reading Type and Kind', () => {
  it('returns both when set, with the environment authentication untouched', () => {
    const { gh, calls } = fakeGh(['{"type":"Feature","kind":"Infra"}']);
    expect(readClassification(7, { env: appEnv, gh })).toEqual({ type: 'Feature', kind: 'Infra' });
    expect(calls[0]?.env).toEqual(appEnv);
    expect(calls[0]?.args).toContain('number=7');
  });

  it('reports each as undefined when unset', () => {
    const { gh } = fakeGh(['{"type":null,"kind":null}']);
    expect(readClassification(7, { env: appEnv, gh })).toEqual({ type: undefined, kind: undefined });
  });

  it('reports a Type without a Kind', () => {
    const { gh } = fakeGh(['{"type":"Task","kind":null}']);
    expect(readClassification(7, { env: appEnv, gh })).toEqual({ type: 'Task', kind: undefined });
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

  it('passes a distinct type id for each name', () => {
    const ids = ISSUE_TYPE_NAMES.map(typeIdOf);
    expect(new Set(ids).size).toBe(3);
    expect(ids.every((id) => id?.startsWith('IT_'))).toBe(true);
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

  it('passes a distinct option id for each Kind', () => {
    const options = KIND_NAMES.map(optionOf);
    expect(KIND_NAMES).toEqual(['Agent', 'Capability', 'Improvement', 'Infra', 'Polish']);
    expect(new Set(options).size).toBe(5);
  });

  it.each(['infra', 'Bogus', 'P0'])('refuses %j before calling gh', (value) => {
    const { gh, calls } = fakeGh();
    expect(() => { setKind(7, value, { env: appEnv, gh }); }).toThrow(/Agent, Capability, Improvement, Infra, Polish/);
    expect(calls).toEqual([]);
  });
});
