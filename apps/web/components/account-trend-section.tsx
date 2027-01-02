import { parseSearchQuery, type SearchQuery } from '@repo/contracts';
import { randomUUID } from 'node:crypto';
import { getTranslations } from 'next-intl/server';
import { Suspense, type ReactNode } from 'react';
import { collapsedTrendKind, shownAccountTrend } from '../server/account-trend';
import { parsedOrEmpty } from '../server/report-outcome';
import { ENTRY_SEARCH_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { readSection } from '../server/section-read-request';
import {
  accountTrendExpandedOfRequest,
  chartOfRequest,
  readOfRequest,
  searchOfRequest,
} from '../server/signed-in-read-request';
import { AccountTrendHeadingSkeleton, AccountTrendSkeleton } from './account-trend-outcome';
import { AccountTrendPanel, type KeepAccountTrend, type ReadAccountTrend } from './account-trend-panel';
import { trendSubject } from './account-trend-subject';
import { MissedSection } from './kept-read';
import { LoadingSection } from './loading-section';

export type AccountTrendSectionProps = {
  readonly query: SearchQuery;
  readonly keep: KeepAccountTrend;
  readonly read: ReadAccountTrend;
};

export function AccountTrendSlot(props: AccountTrendSectionProps): ReactNode {
  return (
    <Suspense fallback={<AccountTrendHeadingSkeleton />}>
      <ChosenAccountTrend {...props} />
    </Suspense>
  );
}

async function ChosenAccountTrend(props: AccountTrendSectionProps): Promise<ReactNode> {
  const path = pathWithQuery(ENTRY_SEARCH_PATH, props.query);
  const expanded = await accountTrendExpandedOfRequest(path).catch(() => true);
  const t = await getTranslations();
  return (
    <LoadingSection
      name={t('accountTrend.title')}
      skeleton={expanded ? <AccountTrendSkeleton /> : <AccountTrendHeadingSkeleton />}
    >
      <AccountTrendSection {...props} />
    </LoadingSection>
  );
}

async function AccountTrendSection({ query, keep, read: readTrend }: AccountTrendSectionProps): Promise<ReactNode> {
  const path = pathWithQuery(ENTRY_SEARCH_PATH, query);
  const read = await readSection(ENTRY_SEARCH_PATH, async () => {
    if (await accountTrendExpandedOfRequest(path)) {
      const answer = await withSectionFault('entry-search.account-trend', () =>
        shownAccountTrend((criteria) => readOfRequest(path, (caller) => caller.entries.accountTrend(criteria)), query),
      );
      if (answer.outcome === 'none') {
        return undefined;
      }
      return { kind: answer.outcome === 'answered' ? answer.trend : answer.kind, answer };
    }
    const [chart, results] = await Promise.all([chartOfRequest(path), searchOfRequest(path, query)]);
    const kind = collapsedTrendKind(chart, results, query);
    return kind === undefined ? undefined : { kind, answer: undefined };
  });
  if (read.outcome === 'missed') {
    const t = await getTranslations();
    return <MissedSection name={t('accountTrend.title')} />;
  }
  if (read.data === undefined) {
    return null;
  }
  return (
    <AccountTrendPanel
      subject={trendSubject(read.data.kind)}
      answer={read.data.answer}
      render={randomUUID()}
      criteria={parsedOrEmpty(parseSearchQuery(query))}
      keep={keep}
      read={readTrend}
    />
  );
}
