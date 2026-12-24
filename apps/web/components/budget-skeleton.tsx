import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { PLAN_COLUMNS } from './budget-row-classes';
import { SkeletonBlock, SkeletonLine, SkeletonRowsPanel, SkeletonSection } from './skeleton';

export const REPORT_VIEW = 'report';
export const PLAN_VIEW = 'plan';

const SKELETON_HEADING = <SkeletonLine className="w-1/3" />;

export type BudgetSkeletonProps = {
  readonly title: string;
  readonly view: typeof REPORT_VIEW | typeof PLAN_VIEW;
};

const BUTTONS: Readonly<Record<BudgetSkeletonProps['view'], readonly string[]>> = {
  report: ['w-28'],
  plan: ['w-40', 'w-20', 'w-16'],
};

export function BudgetSkeleton({ title, view }: BudgetSkeletonProps): ReactNode {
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
        {BUTTONS[view].map((width) => (
          <SkeletonBlock key={width} className={`h-control ${width}`} />
        ))}
      </div>
      <SkeletonRowsPanel heading={SKELETON_HEADING} />
      {view === PLAN_VIEW ? <div className={PLAN_COLUMNS}>{sections}</div> : sections}
    </SkeletonSection>
  );
}
