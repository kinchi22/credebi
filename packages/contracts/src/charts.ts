import { z } from 'zod';

export const ASSETS_AND_LIABILITIES_TREND_CHART = 'assets-and-liabilities-trend';

export const INCOME_STATEMENT_TREND_CHART = 'income-statement-trend';

export const ACCOUNT_TREND_CHART = 'account-trend';

export const chartIdSchema = z.enum([
  ASSETS_AND_LIABILITIES_TREND_CHART,
  INCOME_STATEMENT_TREND_CHART,
  ACCOUNT_TREND_CHART,
]);
export type ChartId = z.infer<typeof chartIdSchema>;

export const trendLineSchema = z.enum(['net-worth', 'total-assets', 'total-liabilities']);
export type TrendLine = z.infer<typeof trendLineSchema>;

export const incomeTrendSeriesSchema = z.enum(['revenue', 'expense', 'net-income']);
export type IncomeTrendSeries = z.infer<typeof incomeTrendSeriesSchema>;

export const accountTrendSeriesSchema = z.enum(['trend']);
export type AccountTrendSeries = z.infer<typeof accountTrendSeriesSchema>;

export const chartViewSchema = z.object({
  shownSeriesIds: z.array(z.string()),
});

export type ChartViewOutput = z.infer<typeof chartViewSchema>;

export const chartViewInputSchema = z.object({
  chartId: chartIdSchema,
});

export type ChartViewInput = z.infer<typeof chartViewInputSchema>;

export const changeChartViewInputSchema = z.object({
  chartId: chartIdSchema,
  shownSeriesIds: z.array(z.string()),
});

export type ChangeChartViewInput = z.infer<typeof changeChartViewInputSchema>;

export function toChartView(view: { readonly shownSeriesIds: readonly string[] }): ChartViewOutput {
  return { shownSeriesIds: [...view.shownSeriesIds] };
}
