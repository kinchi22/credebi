'use client';

import { useTranslations } from 'next-intl';
import { useId, useTransition, type ReactNode } from 'react';
import { ConfirmationPanel } from './confirmation-panel';
import { DANGER_OUTLINE_BUTTON, LEGEND, SETTINGS_ROW } from './control-classes';
import { PendingDialog } from './pending-dialog';
import { MUTED_TEXT } from './text-classes';
import { useModalDialog } from './use-modal-dialog';

export type UserDeletion = { readonly outcome: 'rejected' };

export type DeleteUserAction = () => Promise<UserDeletion>;

export type DeletionSectionProps = {
  readonly email: string;
  readonly action: DeleteUserAction;
};

export function DeletionSection({ email, action }: DeletionSectionProps): ReactNode {
  const t = useTranslations();
  const sectionTitleId = useId();
  const dialogTitleId = useId();
  const dialog = useModalDialog({ closesWhenWide: false });
  const [pending, startTransition] = useTransition();
  const notDeleted = t('deletionSection.notDeleted');

  return (
    <section aria-labelledby={sectionTitleId} className={SETTINGS_ROW}>
      <div className="flex flex-col gap-1">
        <h3 id={sectionTitleId} className={LEGEND}>
          {t('deletionSection.title')}
        </h3>
        <p className={MUTED_TEXT}>{t('deletionSection.description')}</p>
      </div>
      <button
        type="button"
        onClick={(event) => {
          dialog.show(event.currentTarget);
        }}
        className={DANGER_OUTLINE_BUTTON}
      >
        {t('deletionSection.open')}
      </button>
      <PendingDialog dialog={dialog} titleId={dialogTitleId} pending={pending}>
        <ConfirmationPanel
          titleId={dialogTitleId}
          title={t('deletionSection.dialogTitle')}
          cancel={t('deletionSection.cancel')}
          confirm={t('deletionSection.confirm')}
          confirming={t('deletionSection.pending')}
          unavailable={notDeleted}
          act={async () => {
            await action();
            return notDeleted;
          }}
          onDone={dialog.close}
          pending={pending}
          startTransition={startTransition}
        >
          <p className="font-semibold wrap-anywhere">{email}</p>
          <p className="text-text-muted">{t('deletionSection.consequence')}</p>
        </ConfirmationPanel>
      </PendingDialog>
    </section>
  );
}
