import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense, type ReactNode } from 'react';
import { EntriesFormSection, EntriesListSection } from '../../../../components/entries-sections';
import { EntriesFormSkeleton, EntriesListSkeleton } from '../../../../components/entries-skeletons';
import { LoadingSection } from '../../../../components/loading-section';
import { SectionErrorBoundary } from '../../../../components/section-error-boundary';
import { PAGE_HEADING } from '../../../../components/text-classes';
import {
  addEntryTemplate,
  deleteEntries,
  editEntries,
  deleteEntry,
  deleteEntryTemplate,
  moveEntryTemplate,
  editEntry,
  editEntryTemplate,
  loadEntryLog,
  postEntry,
  rereadEntryLog,
} from './actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('entriesPage.title') };
}

export default async function EntriesPage(): Promise<ReactNode> {
  const t = await getTranslations();

  return (
    <>
      <h1 className={PAGE_HEADING}>{t('entriesPage.title')}</h1>
      <Suspense
        fallback={
          <>
            <EntriesFormSkeleton />
            <EntriesListSkeleton />
          </>
        }
      >
        <SectionErrorBoundary name={t('entryForm.title')}>
          <EntriesFormSection
            action={postEntry}
            addTemplate={addEntryTemplate}
            editTemplate={editEntryTemplate}
            deleteTemplate={deleteEntryTemplate}
            moveTemplate={moveEntryTemplate}
          />
        </SectionErrorBoundary>
        <LoadingSection name={t('entryList.title')} skeleton={<EntriesListSkeleton />}>
          <EntriesListSection
            controls={{ editEntry, deleteEntry, addEntryTemplate }}
            loadMore={loadEntryLog} reread={rereadEntryLog}
            deleteEntries={deleteEntries}
            editEntries={editEntries}
          />
        </LoadingSection>
      </Suspense>
    </>
  );
}
