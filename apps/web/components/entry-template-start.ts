import { type ChartOutput, type EntryTemplateOutput } from '@repo/contracts';
import { prefilledLines, type PrefilledLine } from './title-prefill';

export type StartingTemplate = {
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly PrefilledLine[];
};

export function startingTemplate(template: EntryTemplateOutput, chart: ChartOutput): StartingTemplate {
  return {
    title: template.title,
    memo: template.memo,
    lines: prefilledLines(
      chart,
      template.lines.flatMap((line) =>
        line.account === null
          ? []
          : [{ side: line.side, account: line.account, amount: line.amount === null ? '' : String(line.amount) }],
      ),
    ),
  };
}

export const twoLineAmount = (lines: readonly PrefilledLine[]): string =>
  lines.find((line) => line.amount !== '')?.amount ?? '';
