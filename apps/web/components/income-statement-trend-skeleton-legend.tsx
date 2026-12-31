'use client';

import { type ReactNode } from 'react';
import { IncomeStatementTrendLegend, SERIES } from './income-statement-trend-series';

const ALL_SERIES = SERIES.map(({ key }) => key);

const ignore = (): void => undefined;

export function IncomeStatementTrendSkeletonLegend(): ReactNode {
  return <IncomeStatementTrendLegend shown={ALL_SERIES} onToggle={ignore} />;
}
