import { LOG_LIMIT } from '@repo/core/entries';
import { cache, type ReactNode } from 'react';
import { SIGNED_IN_HOME } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { ENTRIES_PAGE } from '../server/section-read';
import { readSection } from '../server/section-read-request';
import {
  chartOfRequest,
  entryTemplatesOfRequest,
  readOfRequest,
  settingsOfRequest,
  titlesOfRequest,
} from '../server/signed-in-read-request';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { type EntryFormProps } from './entry-form';
import { FORM_BY_MODE } from './entry-form-by-mode';
import { type DeleteEntryTemplateAction } from './delete-entry-template-dialog';
import { type AddEntryTemplateAction, type EditEntryTemplateAction } from './entry-template-dialog';
import { type MoveEntryTemplateAction } from './entry-template-drag';
import { FrequentEntries } from './frequent-entries';
import { KeptEntryLog, type LoadEntryLogAction, type RereadEntryLogAction } from './entry-log';
import { type EntryRowActions } from './entry-list';

const logOfRequest = cache(() => readOfRequest(SIGNED_IN_HOME, (caller) => caller.entries.log()));

export async function EntriesFormSection({
  action,
  addTemplate,
  editTemplate,
  deleteTemplate,
  moveTemplate,
}: Pick<EntryFormProps, 'action'> & {
  readonly addTemplate: AddEntryTemplateAction;
  readonly editTemplate: EditEntryTemplateAction;
  readonly deleteTemplate: DeleteEntryTemplateAction;
  readonly moveTemplate: MoveEntryTemplateAction;
}): Promise<ReactNode> {
  const [settings, chart, titles, templates] = await withSectionFault('entries.form', () =>
    Promise.all([
      settingsOfRequest(SIGNED_IN_HOME),
      chartOfRequest(SIGNED_IN_HOME),
      titlesOfRequest(SIGNED_IN_HOME),
      entryTemplatesOfRequest(SIGNED_IN_HOME),
    ]),
  );
  const EntryForm = FORM_BY_MODE[settings.entryFormMode];
  return (
    <FrequentEntries
      templates={templates}
      chart={chart}
      entryFormMode={settings.entryFormMode}
      addAction={addTemplate}
      editAction={editTemplate}
      deleteAction={deleteTemplate}
      moveAction={moveTemplate}
    >
      <EntryForm action={action} chart={chart} titles={titles} />
    </FrequentEntries>
  );
}

export async function EntriesListSection({
  controls,
  loadMore,
  reread,
  deleteEntries,
}: {
  readonly controls: EntryRowActions;
  readonly loadMore: LoadEntryLogAction;
  readonly reread: RereadEntryLogAction;
  readonly deleteEntries: DeleteEntriesAction;
}): Promise<ReactNode> {
  const read = await readSection(ENTRIES_PAGE, async () => {
    const [settings, chart, titles, log] = await withSectionFault('entries.list', () =>
      Promise.all([
        settingsOfRequest(SIGNED_IN_HOME),
        chartOfRequest(SIGNED_IN_HOME),
        titlesOfRequest(SIGNED_IN_HOME),
        logOfRequest(),
      ]),
    );
    return {
      entries: log.entries,
      end: log.end,
      controls: { ...controls, chart, titles, entryFormMode: settings.entryFormMode },
    };
  });
  return (
    <KeptEntryLog
      read={read}
      limit={LOG_LIMIT}
      loadMore={loadMore}
      reread={reread}
      deleteEntries={deleteEntries}
    />
  );
}
