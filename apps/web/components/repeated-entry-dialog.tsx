'use client';

import { useTranslations } from 'next-intl';
import { typeClasses } from '@repo/ui/type-classes';
import { useEffect, useId, type ReactNode } from 'react';
import { BUTTON, CONFIRMATION_PANEL, PRIMARY_BUTTON } from './control-classes';
import { type EntryFormState } from './entry-form-answer';
import { EntrySummary } from './entry-summary';
import { PendingDialog } from './pending-dialog';
import { useModalDialog } from './use-modal-dialog';

export type RepeatedEntryDialogProps = {
  readonly answer: EntryFormState;
  readonly pending: boolean;
  readonly opener: () => HTMLElement | null;
  readonly onAddAgain: () => void;
};

export function RepeatedEntryDialog({ answer, pending, opener, onAddAgain }: RepeatedEntryDialogProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  const messageId = useId();
  const dialog = useModalDialog({ closesWhenWide: false });

  useEffect(() => {
    if (answer.outcome === 'repeated') {
      dialog.show(opener());
    } else {
      dialog.close();
    }
  }, [answer]);

  return (
    <PendingDialog dialog={dialog} titleId={titleId} descriptionId={messageId} pending={pending}>
      {answer.outcome === 'repeated' ? (
        <div className={CONFIRMATION_PANEL}>
          <h2 id={titleId} className={typeClasses.h2}>
            {t('repeatedEntry.title')}
          </h2>
          <EntrySummary entry={answer.saved} />
          <p id={messageId} className={typeClasses['body-sm']}>
            {t('repeatedEntry.message')}
          </p>
          <div className="flex justify-end gap-3">
            <button type="button" autoFocus onClick={dialog.close} disabled={pending} className={BUTTON}>
              {t('repeatedEntry.cancel')}
            </button>
            <button type="button" onClick={onAddAgain} disabled={pending} className={PRIMARY_BUTTON}>
              {t('repeatedEntry.confirm')}
            </button>
          </div>
        </div>
      ) : null}
    </PendingDialog>
  );
}
