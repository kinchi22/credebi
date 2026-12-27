'use client';

import { type ChartOutput, type EntryFormMode, type EntryTemplateOutput, type OfferedTitle } from '@repo/contracts';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type SectionRead } from '../server/section-read';
import { type EntryFormProps } from './entry-form';
import { FORM_BY_MODE } from './entry-form-by-mode';
import { FrequentEntries, type FrequentEntriesProps } from './frequent-entries';
import { KeptRead } from './kept-read';
import { PrototypeSwitcher, usePrototypeSeed, VariantCSection } from './prototype-recurring';

function PrototypeSeed({ titles }: { readonly titles: readonly OfferedTitle[] }): ReactNode {
  usePrototypeSeed(titles);
  return null;
}

export type KeptEntryFormProps = Pick<EntryFormProps, 'action'> &
  Pick<FrequentEntriesProps, 'addAction' | 'editAction' | 'deleteAction' | 'moveAction'> & {
    readonly read: SectionRead<{
      readonly templates: readonly EntryTemplateOutput[];
      readonly chart: ChartOutput;
      readonly titles: readonly OfferedTitle[];
      readonly entryFormMode: EntryFormMode;
    }>;
  };

export function KeptEntryForm({ read, action, ...templateActions }: KeptEntryFormProps): ReactNode {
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
            <PrototypeSeed titles={titles} />
            <VariantCSection />
            <EntryForm action={action} chart={chart} titles={titles} />
            <PrototypeSwitcher />
          </FrequentEntries>
        );
      }}
    </KeptRead>
  );
}
