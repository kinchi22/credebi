import { type EntryTemplateOutput, type RepeatEvery } from '@repo/contracts';
import { yearOf } from '@repo/core/entries';
import { occurrenceDay } from '@repo/core/entry-templates';

export type RecurringRow = {
  readonly template: EntryTemplateOutput;
  readonly every: RepeatEvery;
  readonly day: string;
};

export const recurringRows = (templates: readonly EntryTemplateOutput[]): readonly RecurringRow[] =>
  templates
    .flatMap((template) =>
      template.repeat === null
        ? []
        : [{ template, every: template.repeat.every, day: occurrenceDay(template.repeat, 0) }],
    )
    .sort((first, second) => first.day.localeCompare(second.day));

export const rowDayFormat = (day: string, today: string | undefined) =>
  ({
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
    ...(today !== undefined && yearOf(day) === yearOf(today) ? {} : { year: 'numeric' as const }),
  }) as const;
