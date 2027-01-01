import { type SearchQuery } from '@repo/contracts';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { shownAccountTrend } from '../server/account-trend';
import { ENTRY_SEARCH_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { readSection } from '../server/section-read-request';
import { readOfRequest } from '../server/signed-in-read-request';
import { AccountTrendOutcome } from './account-trend-outcome';
import { MissedSection } from './kept-read';

export async function AccountTrendSection({ query }: { readonly query: SearchQuery }): Promise<ReactNode> {
  const path = pathWithQuery(ENTRY_SEARCH_PATH, query);
  const read = await readSection(ENTRY_SEARCH_PATH, () =>
    withSectionFault('entry-search.account-trend', () =>
      shownAccountTrend((criteria) => readOfRequest(path, (caller) => caller.entries.accountTrend(criteria)), query),
    ),
  );
  if (read.outcome === 'missed') {
    const t = await getTranslations();
    return <MissedSection name={t('accountTrend.title')} />;
  }
  return <AccountTrendOutcome answer={read.data} />;
}
