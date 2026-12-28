import { describe, expect, it } from 'vitest';
import { type EntryTemplateId, type ListedEntryTemplateOutput, type RepeatRule } from '@repo/contracts';
import { recurringRows, rowDayFormat } from './recurring-rows';

const template = (
  title: string,
  repeat: RepeatRule | null,
  latestEntryDay: string | null = null,
): ListedEntryTemplateOutput => ({
  id: title as EntryTemplateId,
  title,
  memo: '',
  lines: [],
  repeat,
  latestEntryDay,
});

const monthly = (firstDay: string): RepeatRule => ({ every: 'month', firstDay, monthEnd: false, weekend: 'stay' });

describe('recurringRows', () => {
  const summary = (rows: ReturnType<typeof recurringRows>) =>
    rows.map(({ template: { title }, every, day, due }) => [title, every, day, due]);

  it('lists the templates that repeat alone, earliest day shown first', () => {
    const rows = recurringRows(
      [
        template('later', monthly('2026-12-15')),
        template('often', null),
        template('moved on', monthly('2026-11-05'), '2026-11-20'),
        template('sooner', { ...monthly('2026-12-12'), weekend: 'after' }),
      ],
      undefined,
    );

    expect(summary(rows)).toEqual([
      ['moved on', 'month', '2026-12-05', false],
      ['sooner', 'month', '2026-12-14', false],
      ['later', 'month', '2026-12-15', false],
    ]);
  });

  it('keeps the User\'s order between those of one day', () => {
    const rows = recurringRows([template('b', monthly('2026-12-15')), template('a', monthly('2026-12-15'))], undefined);

    expect(rows.map(({ template: { title } }) => title)).toEqual(['b', 'a']);
  });

  it('marks due a day that is today or past, and none until today is known', () => {
    const templates = [
      template('past', monthly('2026-12-09')),
      template('today', monthly('2026-12-10')),
      template('ahead', monthly('2026-12-11')),
    ];

    expect(recurringRows(templates, '2026-12-10').map(({ due }) => due)).toEqual([true, true, false]);
    expect(recurringRows(templates, undefined).map(({ due }) => due)).toEqual([false, false, false]);
  });

  it('keeps one with no Occurrence left, last, with no day and never due', () => {
    const rows = recurringRows(
      [template('spent', monthly('2026-01-05'), '9999-12-05'), template('ahead', monthly('2027-01-05'))],
      '2026-12-10',
    );

    expect(summary(rows)).toEqual([
      ['ahead', 'month', '2027-01-05', false],
      ['spent', 'month', undefined, false],
    ]);
  });
});

describe('rowDayFormat', () => {
  const shown = (day: string, today: string | undefined): string =>
    new Intl.DateTimeFormat('en', rowDayFormat(day, today)).format(new Date(day));

  it('shows the month and day, with the year only when it is not the current one', () => {
    expect(shown('2026-12-05', '2026-12-10')).toBe('Dec 5');
    expect(shown('2027-03-02', '2026-12-10')).toBe('Mar 2, 2027');
    expect(shown('2026-12-05', undefined)).toBe('Dec 5, 2026');
  });
});
