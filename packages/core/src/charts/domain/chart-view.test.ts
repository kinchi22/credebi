import { describe, expect, it } from 'vitest';
import { isErr, ok } from '@repo/contracts';
import { defaultChartView, makeChartView } from './chart-view';

const TREND = 'assets-and-liabilities-trend';

const INCOME_TREND = 'income-statement-trend';

describe('defaultChartView', () => {
  it("shows every line of the trend to a User who never chose, Net worth first", () => {
    expect(defaultChartView(TREND)).toEqual({
      shownSeriesIds: ['net-worth', 'total-assets', 'total-liabilities'],
    });
  });
});

describe('the Chart view of the Income statement trend', () => {
  it('shows all three series to a User who never chose', () => {
    expect(defaultChartView(INCOME_TREND)).toEqual({ shownSeriesIds: ['revenue', 'expense', 'net-income'] });
  });

  it('keeps the chosen series in the order the chart draws them', () => {
    expect(makeChartView(INCOME_TREND, ['net-income', 'revenue'])).toEqual(
      ok({ shownSeriesIds: ['revenue', 'net-income'] }),
    );
  });

  it('refuses a series of the Assets and liabilities trend', () => {
    const made = makeChartView(INCOME_TREND, ['revenue', 'net-worth']);

    expect(isErr(made) && made.error.code).toBe('INVALID_INPUT');
  });
});

describe('the Chart view of the Account trend', () => {
  it('shows its one series to a User who never chose', () => {
    expect(defaultChartView('account-trend')).toEqual({ shownSeriesIds: ['trend'] });
  });

  it('keeps the series shown or not, and refuses any other', () => {
    expect(makeChartView('account-trend', [])).toEqual(ok({ shownSeriesIds: [] }));
    expect(makeChartView('account-trend', ['trend'])).toEqual(ok({ shownSeriesIds: ['trend'] }));
    expect(isErr(makeChartView('account-trend', ['revenue']))).toBe(true);
  });
});

describe('makeChartView', () => {
  it('keeps the chosen series', () => {
    expect(makeChartView(TREND, ['net-worth', 'total-assets'])).toEqual(
      ok({ shownSeriesIds: ['net-worth', 'total-assets'] }),
    );
  });

  it("orders the chosen series as the chart draws them, whatever order they were given in", () => {
    expect(makeChartView(TREND, ['total-liabilities', 'net-worth'])).toEqual(
      ok({ shownSeriesIds: ['net-worth', 'total-liabilities'] }),
    );
  });

  it('keeps a view that shows no series at all', () => {
    expect(makeChartView(TREND, [])).toEqual(ok({ shownSeriesIds: [] }));
  });

  it('refuses a series the chart does not draw', () => {
    const made = makeChartView(TREND, ['net-worth', 'equity']);

    expect(isErr(made) && made.error.code).toBe('INVALID_INPUT');
  });

  it('refuses a series named twice', () => {
    const made = makeChartView(TREND, ['net-worth', 'net-worth']);

    expect(isErr(made) && made.error.code).toBe('INVALID_INPUT');
  });
});
