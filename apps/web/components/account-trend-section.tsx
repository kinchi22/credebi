import { ACCOUNT_TREND_CHART, accountTrendSeriesSchema, parseSearchQuery, type SearchQuery } from '@repo/contracts';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { hasCollapsedTrend, shownAccountTrend } from '../server/account-trend';
import { parsedOrEmpty } from '../server/report-outcome';
import { ENTRY_SEARCH_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { readSection } from '../server/section-read-request';
import { chartOfRequest, readOfRequest, searchOfRequest } from '../server/signed-in-read-request';
import { AccountTrendPanel, type KeepAccountTrend, type ReadAccountTrend } from './account-trend-panel';
import { MissedSection } from './kept-read';

export type AccountTrendSectionProps = {
  readonly query: SearchQuery;
  readonly keep: KeepAccountTrend;
  readonly read: ReadAccountTrend;
};

export async function AccountTrendSection({ query, keep, read: readTrend }: AccountTrendSectionProps): Promise<ReactNode> {
  const path = pathWithQuery(ENTRY_SEARCH_PATH, query);
  const read = await readSection(ENTRY_SEARCH_PATH, async () => {
    const { shownSeriesIds } = await readOfRequest(path, (caller) =>
      caller.charts.view({ chartId: ACCOUNT_TREND_CHART }),
    );
    if (shownSeriesIds.includes(accountTrendSeriesSchema.enum.trend)) {
      const answer = await withSectionFault('entry-search.account-trend', () =>
        shownAccountTrend((criteria) => readOfRequest(path, (caller) => caller.entries.accountTrend(criteria)), query),
      );
      return answer.outcome === 'none' ? undefined : { collapsed: false, answer };
    }
    const [chart, results] = await Promise.all([chartOfRequest(path), searchOfRequest(path, query)]);
    return hasCollapsedTrend(chart, results, query) ? { collapsed: true, answer: undefined } : undefined;
  });
  if (read.outcome === 'missed') {
    const t = await getTranslations();
    return <MissedSection name={t('accountTrend.title')} />;
  }
  if (read.data === undefined) {
    return null;
  }
  const { collapsed, answer } = read.data;
  return (
    <AccountTrendPanel
      collapsed={collapsed}
      answer={answer}
      criteria={parsedOrEmpty(parseSearchQuery(query))}
      keep={keep}
      read={readTrend}
    />
  );
}
