import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { AssistantFrame } from '../../../../components/assistant-frame';
import { AssistantSection } from '../../../../components/assistant-section';
import { AssistantSkeleton } from '../../../../components/assistant-skeleton';
import { LoadingSection } from '../../../../components/loading-section';
import { loadCardBooks, postProposedEntry, sendToAssistant } from './actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('assistantPage.title') };
}

export default async function AssistantPage(): Promise<ReactNode> {
  const t = await getTranslations('assistantPage');

  return (
    <AssistantFrame title={t('title')}>
      <LoadingSection name={t('title')} skeleton={<AssistantSkeleton />}>
        <AssistantSection send={sendToAssistant} post={postProposedEntry} loadBooks={loadCardBooks} />
      </LoadingSection>
    </AssistantFrame>
  );
}
