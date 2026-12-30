'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode, type OfferedTitle, type PostedEntry } from '@repo/contracts';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { DeleteEntry, type DeleteEntryAction } from './delete-entry';
import { EditEntry, type EditEntryAction } from './edit-entry';
import { EntryTemplateDialog, type AddEntryTemplateAction } from './entry-template-dialog';
import { RowActionMenu } from './row-action-menu';
import { type OpenableDialog } from './use-modal-dialog';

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
  const [announcement, setAnnouncement] = useState<string>();
  const savedText = t('entryTemplates.saved');
  const announceSaved = useCallback(() => {
    setAnnouncement(savedText);
  }, [savedText]);

  return (
    <>
      <RowActionMenu
        items={[
          { id: 'edit', label: t('editEntry.open') },
          { id: 'saveAsTemplate', label: t('entryTemplates.saveAs') },
          { id: 'delete', label: t('deleteEntry.open') },
        ]}
        onChoose={(id, trigger) => {
          if (id === 'saveAsTemplate') {
            setAnnouncement('');
          }
          ({ edit: editing, saveAsTemplate: savingAsTemplate, delete: deleting })[id].current?.open(trigger);
        }}
      />
      <EditEntry
        ref={editing}
        entry={entry}
        chart={chart}
        titles={titles}
        entryFormMode={entryFormMode}
        action={editEntry.bind(null, entry.id)}
      />
      <EntryTemplateDialog
        ref={savingAsTemplate}
        entry={entry}
        chart={chart}
        entryFormMode={entryFormMode}
        action={addEntryTemplate}
        onSaved={announceSaved}
      />
      {announcement === undefined ? null : (
        <p role="status" className="sr-only">
          {announcement}
        </p>
      )}
      <DeleteEntry ref={deleting} entry={entry} action={deleteEntry} />
    </>
  );
}
