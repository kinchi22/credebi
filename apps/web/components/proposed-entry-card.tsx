'use client';

import { typeClasses } from '@repo/ui/type-classes';
import { type ProposedEntry } from '@repo/contracts';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { BUTTON, PRIMARY_BUTTON } from './control-classes';
import { SIDE_TONE } from './side-classes';

const CARD =
  'flex scroll-m-1 flex-col gap-2 rounded-panel border border-dashed border-border-control p-3 focus:outline-2 focus:outline-offset-2 focus:outline-text';

export function ProposedEntryCard({ entry }: { readonly entry: ProposedEntry }): ReactNode {
  const t = useTranslations();
  const labelId = useId();
  const titleId = useId();

  return (
    <article tabIndex={-1} aria-labelledby={entry.title === '' ? labelId : titleId} className={CARD}>
      <p id={labelId} className={`font-semibold text-text-muted ${typeClasses['body-sm']}`}>
        {t('assistantPage.proposed')}
      </p>
      <p className={`flex flex-wrap items-baseline gap-x-3 ${typeClasses['body-sm']}`}>
        <time dateTime={entry.day} className={`${typeClasses.date} text-text-muted`}>
          {entry.day}
        </time>{' '}
        {entry.title === '' ? null : (
          <>
            <span id={titleId} className="font-semibold wrap-anywhere">
              {entry.title}
            </span>{' '}
          </>
        )}
        <span className="min-w-0 wrap-anywhere text-text-muted">{entry.memo}</span>
      </p>
      <ul className={`flex flex-col gap-1 border-y border-border py-2 ${typeClasses['body-sm']}`}>
        {entry.lines.map((line, index) => (
          <li key={index} className="flex items-baseline gap-x-3">
            <span className={`shrink-0 font-medium ${SIDE_TONE[line.side].text}`}>{t(`sides.${line.side}`)}</span>{' '}
            <span className="min-w-0 grow wrap-anywhere">{line.accountName}</span>{' '}
            <span className={`shrink-0 font-medium ${typeClasses.figure}`}>{formatAmount(line.amount)}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-end gap-2">
        <button type="button" disabled className={BUTTON}>
          {t('assistantPage.edit')}
        </button>
        <button type="button" disabled data-post className={PRIMARY_BUTTON}>
          {t('assistantPage.post')}
        </button>
      </div>
    </article>
  );
}
