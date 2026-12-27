import { type EntryTemplateOutput } from '@repo/contracts';
import { occurrenceDay } from '@repo/core/entry-templates';

export type RecurringRow = {
  readonly template: EntryTemplateOutput;
  readonly every: 'month' | 'year';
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
    ...(day.slice(0, 4) === today?.slice(0, 4) ? {} : { year: 'numeric' as const }),
  }) as const;
