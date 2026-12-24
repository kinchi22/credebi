import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { PLAN_COLUMNS } from './budget-row-classes';
import { SkeletonBlock, SkeletonLine, SkeletonRowsPanel, SkeletonSection } from './skeleton';

export const PLAN_BUTTONS = 'plan';
export const SAVE_BUTTONS = 'save';

const SKELETON_HEADING = <SkeletonLine className="w-1/3" />;

export type BudgetSkeletonProps = {
  readonly title: string;
  readonly buttons: 'plan' | 'save';
};

const BUTTONS: Readonly<Record<BudgetSkeletonProps['buttons'], readonly string[]>> = {
  plan: ['w-28'],
  save: ['w-40', 'w-20', 'w-16'],
};

export function BudgetSkeleton({ title, buttons }: BudgetSkeletonProps): ReactNode {
  const t = useTranslations();
  const sections = (
    <>
      <SkeletonRowsPanel heading={SKELETON_HEADING} />
      <SkeletonRowsPanel heading={SKELETON_HEADING} />
    </>
  );
  return (
    <SkeletonSection message={t('sectionState.loading', { section: title })} className="flex flex-col gap-4">
      <div className="flex justify-end gap-3">
        {BUTTONS[buttons].map((width) => (
          <SkeletonBlock key={width} className={`h-control ${width}`} />
        ))}
      </div>
      <SkeletonRowsPanel heading={SKELETON_HEADING} />
      {buttons === SAVE_BUTTONS ? <div className={PLAN_COLUMNS}>{sections}</div> : sections}
    </SkeletonSection>
  );
}
