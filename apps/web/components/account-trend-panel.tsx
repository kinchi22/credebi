'use client';

import { accountTrendSeriesSchema, type SearchCriteriaInput } from '@repo/contracts';
import { ChevronIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { type AccountTrendAnswer } from '../server/account-trend';
import { type Shown } from '../server/report-outcome';
import { ACCOUNT_TREND_HEADINGS, AccountTrendBody, AccountTrendBodySkeleton } from './account-trend-outcome';
import { type TrendSubject } from './account-trend-subject';
import { SectionFailure } from './section-error-boundary';
import { TREND_PANEL } from './text-classes';
import { createTrendChoice } from './account-trend-choice';
import { useAccountTrendFigures } from './use-account-trend-figures';

export type KeepAccountTrend = (shownSeriesIds: readonly string[]) => Promise<boolean>;

export type ReadAccountTrend = (criteria: SearchCriteriaInput) => Promise<AccountTrendAnswer>;

export type AccountTrendPanelProps = {
  readonly subject: TrendSubject;
  readonly answer: Shown<AccountTrendAnswer> | undefined;
  readonly renderId: string;
  readonly criteria: SearchCriteriaInput;
  readonly keep: KeepAccountTrend;
  readonly read: ReadAccountTrend;
};

const trendChoice = createTrendChoice();

export function AccountTrendMark({ renderId }: { readonly renderId: string }): ReactNode {
  useEffect(() => {
    trendChoice.mark(renderId);
  }, [renderId]);
  return null;
}

export function AccountTrendPanel({ subject, answer, renderId, criteria, keep, read }: AccountTrendPanelProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  const bodyId = useId();
  const collapsed = answer === undefined;
  const [expanded, setExpanded] = useState(() => trendChoice.recall(renderId) ?? !collapsed);
  const [followed, setFollowed] = useState(renderId);
  if (followed !== renderId) {
    setFollowed(renderId);
    if (trendChoice.takesUp(renderId, !collapsed)) {
      setExpanded(!collapsed);
    }
  }
  const { figures: shown, retry } = useAccountTrendFigures({ renderId, expanded, answer, criteria, read });

  useEffect(() => {
    trendChoice.arrive(renderId, !collapsed);
  }, [renderId, collapsed]);

  useEffect(() => {
    trendChoice.show(expanded);
  }, [expanded]);

  const toggle = (): void => {
    const next = !expanded;
    setExpanded(next);
    trendChoice.save(next, keep(next ? [accountTrendSeriesSchema.enum.trend] : []));
  };

  if (expanded && shown?.outcome === 'unavailable') {
    return <SectionFailure name={t('accountTrend.title')} retry={retry} />;
  }
  if (expanded && shown?.outcome === 'none') {
    return null;
  }
  return (
    <section aria-labelledby={titleId} className={`${TREND_PANEL} flex flex-col`}>
      <h2 id={titleId} className="text-text-muted">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={toggle}
          className={`${typeClasses.label} -my-2 flex items-center gap-1 py-2 text-left`}
        >
          <span>{t(ACCOUNT_TREND_HEADINGS[subject])}</span>
          <span className={`inline-flex shrink-0 ${expanded ? 'rotate-90' : ''}`}>
            <ChevronIcon />
          </span>
        </button>
      </h2>
      <div id={bodyId} hidden={!expanded}>
        {!expanded ? null : shown === undefined || shown.outcome === 'unavailable' || shown.outcome === 'none' ? (
          <AccountTrendBodySkeleton />
        ) : (
          <div className="flex flex-col gap-2 pt-2">
            <AccountTrendBody answer={shown} />
          </div>
        )}
      </div>
    </section>
  );
}
