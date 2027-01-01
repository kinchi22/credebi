import { type SearchQuery } from '@repo/contracts';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { answerAccountTrend } from '../server/account-trend';
import { shownOrThrow } from '../server/report-outcome';
import { ENTRY_SEARCH_PATH, pathWithQuery } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { readSection } from '../server/section-read-request';
import { readOfRequest } from '../server/signed-in-read-request';
import { KeptAccountTrend } from './kept-account-trend';

export async function AccountTrendSection({ query }: { readonly query: SearchQuery }): Promise<ReactNode> {
  const path = pathWithQuery(ENTRY_SEARCH_PATH, query);
  const read = await readSection(ENTRY_SEARCH_PATH, async () => {
    const answer = await withSectionFault('entry-search.account-trend', () =>
      answerAccountTrend((criteria) => readOfRequest(path, (caller) => caller.entries.accountTrend(criteria)), query),
    );
    return shownOrThrow(answer, 'The account trend could not be loaded.');
  });
  const t = await getTranslations();
  return <KeptAccountTrend read={read} name={t('accountTrend.title')} />;
}
