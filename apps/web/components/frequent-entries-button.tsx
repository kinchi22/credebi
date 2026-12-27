'use client';

import { useTranslations } from 'next-intl';
import { useContext, type ReactNode } from 'react';
import { BUTTON } from './control-classes';
import { FrequentEntriesContext } from './frequent-entries-context';

import { PrototypeButtonLabel } from './prototype-recurring';

const OPENED = 'list';

export function FrequentEntriesButton(): ReactNode {
  const t = useTranslations('entryTemplates');
  const surface = useContext(FrequentEntriesContext);
  if (surface === undefined) {
    return null;
  }
  const { bindRoot, bindTrigger, rootProps, controls, expanded } = surface;

  return (
    <div ref={bindRoot} {...rootProps} className="relative flex shrink-0">
      <button
        ref={bindTrigger}
        type="button"
        aria-expanded={expanded}
        aria-controls={controls}
        onClick={(event) => {
          surface.open(event.currentTarget, OPENED);
        }}
        className={BUTTON}
      >
        <PrototypeButtonLabel plain={t('open')} />
      </button>
    </div>
  );
}
