import { LAST_CALENDAR_DAY, type ListedEntryTemplateOutput, type RepeatEvery } from '@repo/contracts';
import { yearOf } from '@repo/core/entries';
import { shownOccurrence } from '@repo/core/entry-templates';

export type RecurringRow = {
  readonly template: ListedEntryTemplateOutput;
  readonly every: RepeatEvery;
  readonly day: string | undefined;
  readonly due: boolean;
};

const AFTER_EVERY_DAY = `${LAST_CALENDAR_DAY}+`;

const sortKey = (day: string | undefined): string => day ?? AFTER_EVERY_DAY;

function rowOf(template: ListedEntryTemplateOutput, today: string | undefined): readonly RecurringRow[] {
  if (template.repeat === null) {
    return [];
  }
  const shown = shownOccurrence(template.repeat, template.latestEntryDay);
  const day = shown.ok ? shown.value : undefined;
  const due = sortKey(day) <= (today ?? '');
  return [{ template, every: template.repeat.every, day, due }];
}

export const recurringRows = (
  templates: readonly ListedEntryTemplateOutput[],
  today: string | undefined,
): readonly RecurringRow[] =>
  templates
    .flatMap((template) => rowOf(template, today))
    .sort((first, second) => sortKey(first.day).localeCompare(sortKey(second.day)));

export const rowDayFormat = (day: string, today: string | undefined) =>
  ({
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
    ...(today !== undefined && yearOf(day) === yearOf(today) ? {} : { year: 'numeric' as const }),
  }) as const;
