'use client';

import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { useContext, type ReactNode } from 'react';
import { BUTTON } from './control-classes';
import { FrequentEntriesContext } from './frequent-entries-context';

const OPENED = 'list';

const DUE_COUNT = `ml-1.5 inline-flex min-w-5 items-center justify-center rounded-control bg-accent px-1.5 text-text ${typeClasses['figure-sm']}`;

export function FrequentEntriesButton(): ReactNode {
  const t = useTranslations('entryTemplates');
  const control = useContext(FrequentEntriesContext);
  if (control === undefined) {
    return null;
  }
  const { surface, dueCount, onOpen } = control;
  const { bindRoot, bindTrigger, rootProps, controls, expanded } = surface;

  return (
    <div ref={bindRoot} {...rootProps} className="relative flex shrink-0">
      <button
        ref={bindTrigger}
        type="button"
        aria-expanded={expanded}
        aria-controls={controls}
        aria-label={dueCount === 0 ? undefined : t('openDue', { count: String(dueCount) })}
        onClick={(event) => {
          if (!expanded) onOpen();
          surface.open(event.currentTarget, OPENED);
        }}
        className={BUTTON}
      >
        {t('open')}
        {dueCount === 0 ? null : <span className={DUE_COUNT}> {dueCount}</span>}
      </button>
    </div>
  );
}
