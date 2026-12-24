import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { SkeletonLine, SkeletonRowsPanel, SkeletonSection } from './skeleton';

const SKELETON_HEADING = <SkeletonLine className="w-1/3" />;

export function BudgetSkeleton({ title }: { readonly title: string }): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection message={t('sectionState.loading', { section: title })} className="flex flex-col gap-4">
      <SkeletonRowsPanel heading={SKELETON_HEADING} />
      <SkeletonRowsPanel heading={SKELETON_HEADING} />
      <SkeletonRowsPanel heading={SKELETON_HEADING} />
    </SkeletonSection>
  );
}
