import { type Chart } from '@repo/core/accounts';
import { type EntryId } from '@repo/contracts';
import { type Entry, type Reversal } from '@repo/core/entries';
import { type EntryTemplate } from '@repo/core/entry-templates';
import { type MonthBudgets } from './budgets';

export type EntryCorrection = {
  readonly reversal: EntryId;
  readonly replacement: EntryId;
};

export type LogicalBooks = {
  readonly startsOn: string;
  readonly starting: Chart;
  readonly added: Chart;
  readonly entries: readonly (Entry | Reversal)[];
  readonly templates: readonly EntryTemplate[];
  readonly budgets: readonly MonthBudgets[];
};
