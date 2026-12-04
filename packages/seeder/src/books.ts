import { type Chart } from '@repo/core/accounts';
import { type EntryId } from '@repo/contracts';
import { type Entry, type Reversal } from '@repo/core/entries';

export type EntryCorrection = {
  readonly reversal: EntryId;
  readonly replacement: EntryId;
};

export type LogicalBooks = {
  readonly startsOn: string;
  readonly starting: Chart;
  readonly added: Chart;
  readonly entries: readonly (Entry | Reversal)[];
};
