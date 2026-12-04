import { type Chart } from '@repo/core/accounts';
import { type Entry } from '@repo/core/entries';

export type LogicalBooks = {
  readonly startsOn: string;
  readonly starting: Chart;
  readonly added: Chart;
  readonly entries: readonly Entry[];
};
