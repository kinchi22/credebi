'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { SkeletonBlock, SkeletonLine, SkeletonSection } from './skeleton';

export function AssistantSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('assistantPage.title') })}
      className="flex max-w-2xl flex-col gap-2"
    >
      <SkeletonLine className="w-3/4" />
      <SkeletonBlock className="h-24" />
    </SkeletonSection>
  );
}
