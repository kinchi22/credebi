import { PANEL } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { SkeletonBlock, SkeletonField, SkeletonLine, SkeletonSection } from './skeleton';

export function EntrySearchFormSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('entrySearch.title') })}
      className={`flex flex-wrap items-end gap-3 ${PANEL}`}
    >
      <SkeletonLine className="w-32" />
      <div className="basis-full" />
      <SkeletonField className="w-36" />
      <SkeletonField className="w-36" />
      <SkeletonField className="w-48" />
      <SkeletonField className="w-48" />
      <SkeletonBlock className="h-control w-24" />
    </SkeletonSection>
  );
}
