import { describe, expect, it } from 'vitest';
import { type EntryTemplateId, type EntryTemplateOutput, type RepeatRule } from '@repo/contracts';
import { recurringRows, rowDayFormat } from './recurring-rows';

const template = (title: string, repeat: RepeatRule | null): EntryTemplateOutput => ({
  id: title as EntryTemplateId,
  title,
  memo: '',
  lines: [],
  repeat,
});

const monthly = (firstDay: string): RepeatRule => ({ every: 'month', firstDay, monthEnd: false, weekend: 'stay' });

describe('recurringRows', () => {
  it('lists the templates that repeat alone, earliest first Occurrence first', () => {
    const rows = recurringRows([
      template('later', monthly('2026-12-15')),
      template('often', null),
      template('sooner', { ...monthly('2026-12-12'), weekend: 'after' }),
    ]);

    expect(rows.map(({ template: { title }, every, day }) => [title, every, day])).toEqual([
      ['sooner', 'month', '2026-12-14'],
      ['later', 'month', '2026-12-15'],
    ]);
  });

  it('keeps the User\'s order between those of one day', () => {
    const rows = recurringRows([template('b', monthly('2026-12-15')), template('a', monthly('2026-12-15'))]);

    expect(rows.map(({ template: { title } }) => title)).toEqual(['b', 'a']);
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
