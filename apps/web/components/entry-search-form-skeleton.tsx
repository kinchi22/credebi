import { BoltIcon, PANEL } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { RANGE_FIELDS_LAYOUT, SEARCH_FORM_LAYOUT, SEARCH_TEXT_FIELD, SEARCH_TEXT_GROUP } from './control-classes';
import { SkeletonBlock, SkeletonLine, SkeletonSection } from './skeleton';

const DATE_WIDTH = 'w-full wide:w-32.75';
const ACCOUNT_WIDTH = 'w-51.75 wide:w-46.5';
const TEXT_WIDTH = 'w-51.75 wide:w-full';

type FieldProps = {
  readonly width: string;
  readonly className?: string;
};

function Field({ width, className = '' }: FieldProps): ReactNode {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <div className="flex h-5 items-center">
        <SkeletonLine className="w-12" />
      </div>
      <SkeletonBlock className={`h-control max-w-full ${width}`} />
    </div>
  );
}

function Button({ className, children }: { readonly className: string; readonly children: ReactNode }): ReactNode {
  return (
    <div
      aria-hidden="true"
      className={`flex h-control items-center overflow-hidden rounded-control border border-transparent bg-skeleton px-3 whitespace-nowrap ${typeClasses['body-sm']} ${className}`}
    >
      {children}
    </div>
  );
}

export function EntrySearchFormSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('entrySearch.title') })}
      className={`${SEARCH_FORM_LAYOUT} ${PANEL}`}
    >
      <div className="flex h-5.5 w-full items-center">
        <SkeletonLine className="w-32" />
      </div>
      <div className={RANGE_FIELDS_LAYOUT}>
        <Field width={DATE_WIDTH} />
        <Field width={DATE_WIDTH} />
        <Button className="max-wide:w-10">
          <span className="invisible flex items-center gap-2">
            <BoltIcon />
            {t('datePresets.choosePeriod')}
          </span>
        </Button>
      </div>
      <Field width={ACCOUNT_WIDTH} />
      <div className={SEARCH_TEXT_GROUP}>
        <Field width={TEXT_WIDTH} className={SEARCH_TEXT_FIELD} />
        <Field width={TEXT_WIDTH} className={SEARCH_TEXT_FIELD} />
        <Button className="font-semibold">
          <span className="invisible">{t('entrySearch.submit')}</span>
        </Button>
      </div>
    </SkeletonSection>
  );
}
