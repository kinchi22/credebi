'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode, type OfferedTitle, type PostedEntry } from '@repo/contracts';
import { EllipsisIcon } from '@repo/ui';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ActionMenu } from './action-menu';
import { ROW_ICON_BUTTON } from './control-classes';
import { DeleteEntry, type DeleteEntryAction } from './delete-entry';
import { EditEntry, type EditEntryAction } from './edit-entry';
import { SaveAsEntryTemplate } from './save-as-entry-template';
import { type AddEntryTemplateAction } from './entry-template-dialog';
import { type OpenableDialog } from './use-modal-dialog';

const WRAPPER = 'contents';

export type EntryActionsProps = {
  readonly entry: PostedEntry;
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
  readonly entryFormMode: EntryFormMode;
  readonly editEntry: EditEntryAction;
  readonly deleteEntry: DeleteEntryAction;
  readonly addEntryTemplate: AddEntryTemplateAction;
};

export function EntryActions({
  entry,
  chart,
  titles,
  entryFormMode,
  editEntry,
  deleteEntry,
  addEntryTemplate,
}: EntryActionsProps): ReactNode {
  const t = useTranslations();
  const editing = useRef<OpenableDialog>(null);
  const deleting = useRef<OpenableDialog>(null);
  const savingAsTemplate = useRef<OpenableDialog>(null);
  const [saved, setSaved] = useState(false);
  const announceSaved = useCallback(() => {
    setSaved(true);
  }, []);

  return (
    <>
      <ActionMenu
        items={[
          { id: 'edit', label: t('editEntry.open') },
          { id: 'saveAsTemplate', label: t('entryTemplates.saveAs') },
          { id: 'delete', label: t('deleteEntry.open') },
        ]}
        start={0}
        onChoose={(id, trigger) => {
          ({ edit: editing, saveAsTemplate: savingAsTemplate, delete: deleting })[id].current?.open(trigger);
        }}
        menuLabel={t('entryList.actions')}
        triggerLabel={t('entryList.actions')}
        triggerClassName={ROW_ICON_BUTTON}
        wrapperClassName={WRAPPER}
        placement={{ edge: 'right' }}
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
      <SaveAsEntryTemplate
        ref={savingAsTemplate}
        entry={entry}
        chart={chart}
        entryFormMode={entryFormMode}
        action={addEntryTemplate}
        onSaved={announceSaved}
      />
      {saved ? (
        <p role="status" className="sr-only">
          {t('entryTemplates.saved')}
        </p>
      ) : null}
      <DeleteEntry ref={deleting} entry={entry} action={deleteEntry} />
    </>
  );
}
