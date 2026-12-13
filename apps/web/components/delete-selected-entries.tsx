'use client';

import { useTranslations } from 'next-intl';
import { type DomainErrorCode, type EntryId, type Money } from '@repo/contracts';
import { TrashIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useId, useTransition, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { BUTTON, CONFIRMATION_PANEL, DANGER_BUTTON, ON_DARK_FOCUS } from './control-classes';
import { PendingDialog } from './pending-dialog';
import { useModalDialog } from './use-modal-dialog';

export type EntriesDeletion =
  | { readonly outcome: 'deleted' }
  | {
      readonly outcome: 'refused';
      readonly refused: readonly { readonly id: EntryId; readonly code: DomainErrorCode }[];
    }
  | { readonly outcome: 'rejected'; readonly code: DomainErrorCode };

export type DeleteEntriesAction = (ids: readonly EntryId[]) => Promise<EntriesDeletion>;

export type SelectionDeleted =
  | { readonly outcome: 'deleted' }
  | { readonly outcome: 'refused'; readonly refused: ReadonlySet<EntryId> }
  | { readonly outcome: 'failed' };

export type DeleteSelectedEntriesProps = {
  readonly ids: readonly EntryId[];
  readonly total: Money | undefined;
  readonly action: DeleteEntriesAction;
  readonly onDeleted: (deleted: SelectionDeleted) => void;
};

const TRIGGER = `inline-flex size-9 items-center justify-center rounded-control bg-danger text-surface ${ON_DARK_FOCUS}`;

export function DeleteSelectedEntries({
  ids,
  total,
  action,
  onDeleted,
}: DeleteSelectedEntriesProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  const dialog = useModalDialog({ closesWhenWide: false });
  const [pending, startTransition] = useTransition();
  const count = ids.length;

  const confirm = (): void => {
    startTransition(async () => {
      const result = await action(ids).catch((): EntriesDeletion => ({ outcome: 'rejected', code: 'DEPENDENCY_UNAVAILABLE' }));
      dialog.close();
      if (result.outcome === 'deleted') {
        onDeleted({ outcome: 'deleted' });
      } else if (result.outcome === 'refused') {
        onDeleted({ outcome: 'refused', refused: new Set(result.refused.map(({ id }) => id)) });
      } else {
        onDeleted({ outcome: 'failed' });
      }
    });
  };

  return (
    <div
      role="group"
      aria-label={t('entryList.selection.actions')}
      className="flex items-center border-l border-ground-dark-raised pl-2"
    >
      <button
        type="button"
        aria-label={t('entryList.selection.delete', { count })}
        onClick={(event) => {
          dialog.show(event.currentTarget);
        }}
        className={TRIGGER}
      >
        <TrashIcon />
      </button>
      <PendingDialog dialog={dialog} titleId={titleId} pending={pending}>
        <div className={CONFIRMATION_PANEL}>
          <h2 id={titleId} className={typeClasses.h2}>
            {t('entryList.selection.deleteTitle', { count })}
          </h2>
          {total === undefined ? null : (
            <p className={`border-y border-border py-2 ${typeClasses['body-sm']}`}>
              {t('entryList.selection.deleteTotal')}{' '}
              <span className={`${typeClasses.figure} font-medium`}>{formatAmount(total)}</span>
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              autoFocus
              onClick={() => {
                dialog.close();
              }}
              disabled={pending}
              className={BUTTON}
            >
              {t('entryList.selection.cancel')}
            </button>
            <button type="button" onClick={confirm} disabled={pending} className={DANGER_BUTTON}>
              {pending ? t('entryList.selection.pending') : t('entryList.selection.confirm')}
            </button>
          </div>
        </div>
      </PendingDialog>
    </div>
  );
}
