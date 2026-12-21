'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode, type OfferedTitle, type PostedEntry } from '@repo/contracts';
import { EllipsisIcon } from '@repo/ui';
import { useRef, type ReactNode } from 'react';
import { ActionMenu } from './action-menu';
import { ROW_ICON_BUTTON } from './control-classes';
import { DeleteEntry, type DeleteEntryAction } from './delete-entry';
import { EditEntry, type EditEntryAction } from './edit-entry';
import { type OpenableDialog } from './use-modal-dialog';

const WRAPPER = 'contents';
const NO_PLACEMENT = '';
const ANCHOR_EDGE = 'right';

export type EntryActionsProps = {
  readonly entry: PostedEntry;
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
  readonly entryFormMode: EntryFormMode;
  readonly editEntry: EditEntryAction;
  readonly deleteEntry: DeleteEntryAction;
};

export function EntryActions({
  entry,
  chart,
  titles,
  entryFormMode,
  editEntry,
  deleteEntry,
}: EntryActionsProps): ReactNode {
  const t = useTranslations();
  const editing = useRef<OpenableDialog>(null);
  const deleting = useRef<OpenableDialog>(null);

  return (
    <>
      <ActionMenu
        items={[
          { id: 'edit', label: t('editEntry.open') },
          { id: 'delete', label: t('deleteEntry.open') },
        ]}
        start={0}
        onChoose={(id, trigger) => {
          ({ edit: editing, delete: deleting })[id].current?.open(trigger);
        }}
        menuLabel={t('entryList.actions')}
        triggerLabel={t('entryList.actions')}
        triggerClassName={ROW_ICON_BUTTON}
        wrapperClassName={WRAPPER}
        placement={NO_PLACEMENT}
        anchorEdge={ANCHOR_EDGE}
      >
        <EllipsisIcon />
      </ActionMenu>
      <EditEntry
        ref={editing}
        entry={entry}
        chart={chart}
        titles={titles}
        entryFormMode={entryFormMode}
        action={editEntry}
      />
      <DeleteEntry ref={deleting} entry={entry} action={deleteEntry} />
    </>
  );
}
