import type { GhEnv } from '../gh.ts';
import type { StatusDeps, StatusName } from '../tracker.ts';

export type Call = { readonly args: readonly string[]; readonly env: GhEnv };

const OPTION_NAMES: Readonly<Record<string, StatusName>> = {
  f75ad846: 'Backlog',
  '412e474e': 'Ready',
  '47fc9ee4': 'In Progress',
  '02ce40ea': 'In Review',
  '98236657': 'Done',
};

export const queryOf = (args: readonly string[] | undefined): string =>
  (args ?? []).find((arg) => arg.startsWith('query=')) ?? '';

export type Board = {
  status: string | undefined;
  onBoard: boolean;
  backlogLandsAfterSleeps: number | undefined;
  reads: number;
  edits: number;
  slept: number;
  sleptOnBoard: number;
  sleptAtEdit: number | undefined;
  statusAtEdit: string | undefined;
  onEdit: (board: Board, status: StatusName) => void;
  onRead: (board: Board) => void;
};

const taskClassification = JSON.stringify({
  data: { repository: { issue: { issueType: { name: 'Task' }, issueFieldValues: { nodes: [] } } } },
});

export type FakeBoard = {
  readonly board: Board;
  readonly calls: Call[];
  readonly deps: StatusDeps;
  readonly gh: (args: readonly string[], env: GhEnv) => string;
  readonly sleep: () => void;
};

export function fakeBoard(overrides: Partial<Board> = {}): FakeBoard {
  const board: Board = {
    status: undefined,
    onBoard: overrides.status !== undefined,
    backlogLandsAfterSleeps: undefined,
    reads: 0,
    edits: 0,
    slept: 0,
    sleptOnBoard: 0,
    sleptAtEdit: undefined,
    statusAtEdit: undefined,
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
      board.onBoard = true;
      return 'PVTI_item';
    }
    if (args[0] === 'project' && args[1] === 'item-edit') {
      board.edits += 1;
      board.sleptAtEdit = board.sleptOnBoard;
      board.statusAtEdit = board.status;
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
    if (!board.onBoard) return;
    board.sleptOnBoard += 1;
    if (board.backlogLandsAfterSleeps !== undefined && board.sleptOnBoard === board.backlogLandsAfterSleeps) {
      board.status = 'Backlog';
    }
  };
  return { board, calls, deps: { env: { BOARD_TOKEN: 'board' }, gh, sleep }, gh, sleep };
}
