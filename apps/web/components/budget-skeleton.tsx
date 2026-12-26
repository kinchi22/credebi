import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { type ShownRange } from '../server/month-range';
import { PLAN_COLUMNS } from './budget-row-classes';
import { SkeletonBlock, SkeletonLine, SkeletonRowsPanel, SkeletonSection } from './skeleton';

export const ONE_MONTH_VIEW = 'oneMonth';
export const PLAN_VIEW = 'plan';
const SEVERAL_MONTHS_VIEW = 'severalMonths';

const SKELETON_HEADING = <SkeletonLine className="w-1/3" />;

export type BudgetSkeletonProps = {
  readonly title: string;
  readonly view: typeof ONE_MONTH_VIEW | typeof SEVERAL_MONTHS_VIEW | typeof PLAN_VIEW;
};

export function viewOfRange({ from, to }: ShownRange): typeof ONE_MONTH_VIEW | typeof SEVERAL_MONTHS_VIEW {
  return from !== undefined && from === to ? ONE_MONTH_VIEW : SEVERAL_MONTHS_VIEW;
}

const BUTTONS: Readonly<Record<BudgetSkeletonProps['view'], readonly string[]>> = {
  oneMonth: ['w-28'],
  plan: ['w-40', 'w-20', 'w-16'],
  severalMonths: [],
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
      {BUTTONS[view].length === 0 ? null : (
        <div className="flex justify-end gap-3">
          {BUTTONS[view].map((width) => (
            <SkeletonBlock key={width} className={`h-control ${width}`} />
          ))}
        </div>
      )}
      <SkeletonRowsPanel heading={SKELETON_HEADING} />
      {view === PLAN_VIEW ? <div className={PLAN_COLUMNS}>{sections}</div> : sections}
    </SkeletonSection>
  );
}
