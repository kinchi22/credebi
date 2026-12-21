'use client';

import { useTranslations } from 'next-intl';
import { type DomainErrorCode, type EntryTemplateOutput } from '@repo/contracts';
import { useId, useImperativeHandle, useTransition, type ReactNode, type Ref } from 'react';
import { ConfirmationPanel } from './confirmation-panel';
import { PendingDialog } from './pending-dialog';
import { useModalDialog, type OpenableDialog } from './use-modal-dialog';

export type EntryTemplateDeletion =
  | { readonly outcome: 'deleted' }
  | { readonly outcome: 'rejected'; readonly code: DomainErrorCode };

export type DeleteEntryTemplateAction = (id: string) => Promise<EntryTemplateDeletion>;

export type DeleteEntryTemplateDialogProps = {
  readonly template: EntryTemplateOutput | undefined;
  readonly action: DeleteEntryTemplateAction;
  readonly ref: Ref<OpenableDialog>;
};

export function DeleteEntryTemplateDialog({
  template,
  action,
  ref,
}: DeleteEntryTemplateDialogProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  const dialog = useModalDialog({ closesWhenWide: false });
  const [pending, startTransition] = useTransition();
  const refusalOf = (code: DomainErrorCode): string => t(`deleteEntryTemplate.refusals.${code}`);

  useImperativeHandle(ref, () => ({
    open: (opener) => {
      dialog.show(opener);
    },
  }));

  return (
    <PendingDialog dialog={dialog} titleId={titleId} pending={pending}>
      {template === undefined ? null : (
        <ConfirmationPanel
          key={template.id}
          titleId={titleId}
          title={t('deleteEntryTemplate.title')}
          cancel={t('deleteEntryTemplate.cancel')}
          confirm={t('deleteEntryTemplate.confirm')}
          confirming={t('deleteEntryTemplate.pending')}
          unavailable={refusalOf('DEPENDENCY_UNAVAILABLE')}
          act={async () => {
            const deletion = await action(template.id);
            return deletion.outcome === 'deleted' ? undefined : refusalOf(deletion.code);
          }}
          onDone={dialog.close}
          pending={pending}
          startTransition={startTransition}
        >
          <p className="font-semibold wrap-anywhere">{template.title}</p>
        </ConfirmationPanel>
      )}
    </PendingDialog>
  );
}
