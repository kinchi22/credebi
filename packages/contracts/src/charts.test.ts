import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_TREND_CHART,
  accountTrendSeriesSchema,
  ASSETS_AND_LIABILITIES_TREND_CHART,
  changeChartViewInputSchema,
  chartIdSchema,
  chartViewInputSchema,
  chartViewSchema,
  INCOME_STATEMENT_TREND_CHART,
  incomeTrendSeriesSchema,
  toChartView,
  trendLineSchema,
} from './charts';

describe('chartIdSchema', () => {
  it('names the two trends and the Account trend', () => {
    expect(chartIdSchema.options).toEqual(['assets-and-liabilities-trend', 'income-statement-trend', 'account-trend']);
    expect(ACCOUNT_TREND_CHART).toBe('account-trend');
    expect(ASSETS_AND_LIABILITIES_TREND_CHART).toBe('assets-and-liabilities-trend');
    expect(INCOME_STATEMENT_TREND_CHART).toBe('income-statement-trend');
  });

  it('rejects a chart the app does not draw', () => {
    expect(chartIdSchema.safeParse('pie').success).toBe(false);
  });
});

describe('trendLineSchema', () => {
  it("holds the trend's three lines, Net worth first", () => {
    expect(trendLineSchema.options).toEqual(['net-worth', 'total-assets', 'total-liabilities']);
  });
});

describe('incomeTrendSeriesSchema', () => {
  it("holds the Income statement trend's three series, revenue first", () => {
    expect(incomeTrendSeriesSchema.options).toEqual(['revenue', 'expense', 'net-income']);
  });
});

describe('accountTrendSeriesSchema', () => {
  it("holds the Account trend's one series", () => {
    expect(accountTrendSeriesSchema.options).toEqual(['trend']);
  });
});

describe('chartViewInputSchema', () => {
  it('takes the chart whose Chart view is read', () => {
    expect(chartViewInputSchema.parse({ chartId: 'assets-and-liabilities-trend' })).toEqual({
      chartId: 'assets-and-liabilities-trend',
    });
  });

  it('refuses no chart, or one the app does not draw', () => {
    expect(chartViewInputSchema.safeParse({}).success).toBe(false);
    expect(chartViewInputSchema.safeParse({ chartId: 'pie' }).success).toBe(false);
  });
});

describe('changeChartViewInputSchema', () => {
  it('takes the chart and the series to show, none included', () => {
    expect(
      changeChartViewInputSchema.parse({
        chartId: 'assets-and-liabilities-trend',
        shownSeriesIds: ['net-worth'],
      }),
    ).toEqual({ chartId: 'assets-and-liabilities-trend', shownSeriesIds: ['net-worth'] });
    expect(
      changeChartViewInputSchema.parse({ chartId: 'assets-and-liabilities-trend', shownSeriesIds: [] }),
    ).toEqual({ chartId: 'assets-and-liabilities-trend', shownSeriesIds: [] });
  });

  it('refuses a change with no series list, a series that is not text, or no chart', () => {
    expect(changeChartViewInputSchema.safeParse({ chartId: 'assets-and-liabilities-trend' }).success).toBe(
      false,
    );
    expect(
      changeChartViewInputSchema.safeParse({ chartId: 'assets-and-liabilities-trend', shownSeriesIds: [1] })
        .success,
    ).toBe(false);
    expect(changeChartViewInputSchema.safeParse({ shownSeriesIds: [] }).success).toBe(false);
  });
});

describe('chartViewSchema', () => {
  it('refuses a Chart view with no shown series list', () => {
    expect(chartViewSchema.safeParse({}).success).toBe(false);
  });
});

describe('toChartView', () => {
  it('carries the shown series alone, in a shape the schema accepts', () => {
    const view = toChartView({ shownSeriesIds: ['total-assets'], extra: 'dropped' } as {
      readonly shownSeriesIds: readonly string[];
    });

    expect(view).toStrictEqual({ shownSeriesIds: ['total-assets'] });
    expect(chartViewSchema.parse(view)).toEqual(view);
  });
});
