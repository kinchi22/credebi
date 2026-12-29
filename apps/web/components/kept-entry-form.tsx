'use client';

import { type ChartOutput, type EntryFormMode, type ListedEntryTemplateOutput, type OfferedTitle } from '@repo/contracts';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type SectionRead } from '../server/section-read';
import { type EntryFormProps } from './entry-form';
import { FORM_BY_MODE } from './entry-form-by-mode';
import { FrequentEntries, type FrequentEntriesProps } from './frequent-entries';
import { KeptRead } from './kept-read';

export type KeptEntryFormProps = Pick<EntryFormProps, 'action' | 'possibleDays'> &
  Pick<FrequentEntriesProps, 'addAction' | 'editAction' | 'deleteAction' | 'moveAction'> & {
    readonly read: SectionRead<{
      readonly templates: readonly ListedEntryTemplateOutput[];
      readonly chart: ChartOutput;
      readonly titles: readonly OfferedTitle[];
      readonly entryFormMode: EntryFormMode;
    }>;
  };

export function KeptEntryForm({ read, action, possibleDays, ...templateActions }: KeptEntryFormProps): ReactNode {
  const t = useTranslations();
  return (
    <KeptRead read={read} name={t('entryForm.title')}>
      {({ templates, chart, titles, entryFormMode }, missedRefreshes) => {
        const EntryForm = FORM_BY_MODE[entryFormMode];
        return (
          <FrequentEntries
            templates={templates}
            missedRefreshes={missedRefreshes}
            chart={chart}
            entryFormMode={entryFormMode}
            {...templateActions}
          >
            <EntryForm action={action} chart={chart} titles={titles} possibleDays={possibleDays} />
          </FrequentEntries>
        );
      }}
    </KeptRead>
  );
}
