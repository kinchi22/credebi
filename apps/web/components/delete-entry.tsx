'use client';

import { useTranslations } from 'next-intl';
import { type DomainErrorCode, type PostedEntry } from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { useId, useImperativeHandle, useState, useTransition, type ReactNode, type Ref } from 'react';
import {
  BUTTON,
  CONFIRMATION_PANEL,
  DANGER_BUTTON,
} from './control-classes';
import { EntrySummary } from './entry-summary';
import { useListReadAgain } from './use-list-read-again';
import { useModalDialog, type OpenableDialog } from './use-modal-dialog';
import { PendingDialog } from './pending-dialog';
import { DANGER_TEXT } from './text-classes';

export type EntryDeletion =
  | { readonly outcome: 'deleted' }
  | { readonly outcome: 'rejected'; readonly code: DomainErrorCode };

export type DeleteEntryAction = (id: string) => Promise<EntryDeletion>;

export type DeleteEntryProps = {
  readonly entry: PostedEntry;
  readonly action: DeleteEntryAction;
  readonly ref: Ref<OpenableDialog>;
};

export function DeleteEntry({ entry, action, ref }: DeleteEntryProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  const dialog = useModalDialog({ closesWhenWide: false });
  const [refusal, setRefusal] = useState<DomainErrorCode>();
  const [, startTransition] = useTransition();
  const [pending, setPending] = useState(false);
  const listReadAgain = useListReadAgain();

  useImperativeHandle(ref, () => ({
    open: (opener) => {
      setRefusal(undefined);
      dialog.show(opener);
    },
  }));

  const cancel = (): void => {
    if (!pending) {
      dialog.close();
    }
  };

  const confirm = (): void => {
    const readAgain = listReadAgain();
    setPending(true);
    startTransition(async () => {
      const deletion = await action(entry.id);
      if (deletion.outcome === 'deleted') {
        void readAgain.then(() => {
          setPending(false);
          dialog.close();
        });
        return;
      }
      startTransition(() => {
        setPending(false);
        setRefusal(deletion.code);
      });
    });
  };

  return (
    <>
      <PendingDialog dialog={dialog} titleId={titleId} pending={pending}>
        <div className={CONFIRMATION_PANEL}>
          <h2 id={titleId} className={typeClasses.h2}>
            {t('deleteEntry.title')}
          </h2>
          <EntrySummary entry={entry} />
          {refusal === undefined ? null : (
            <p role="alert" className={DANGER_TEXT}>
              {t(`deleteEntry.refusals.${refusal}`)}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button type="button" autoFocus onClick={cancel} disabled={pending} className={BUTTON}>
              {t('deleteEntry.cancel')}
            </button>
            <button type="button" onClick={confirm} disabled={pending} className={DANGER_BUTTON}>
              {pending ? t('deleteEntry.pending') : t('deleteEntry.confirm')}
            </button>
          </div>
        </div>
      </PendingDialog>
    </>
  );
}
