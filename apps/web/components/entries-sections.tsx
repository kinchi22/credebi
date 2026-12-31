import { LOG_LIMIT } from '@repo/core/entries';
import { cache, type ReactNode } from 'react';
import { SIGNED_IN_HOME } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import { readSection } from '../server/section-read-request';
import {
  chartOfRequest,
  entryTemplatesOfRequest,
  readOfRequest,
  settingsOfRequest,
  titlesOfRequest,
} from '../server/signed-in-read-request';
import { type EditEntriesAction } from './edit-selected-entries';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { type EntryFormProps } from './entry-form';
import { type DeleteEntryTemplateAction } from './delete-entry-template-dialog';
import { type AddEntryTemplateAction, type EditEntryTemplateAction } from './entry-template-dialog';
import { type MoveEntryTemplateAction } from './entry-template-drag';
import { KeptEntryForm } from './kept-entry-form';
import { KeptEntryLog, type LoadEntryLogAction, type RereadEntryLogAction } from './entry-log';
import { type EntryRowActions } from './entry-list';
import { daysOnEarthAt } from './local-day';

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
  const read = await readSection(SIGNED_IN_HOME, async () => {
    const [settings, chart, titles, templates] = await withSectionFault('entries.form', () =>
      Promise.all([
        settingsOfRequest(SIGNED_IN_HOME),
        chartOfRequest(SIGNED_IN_HOME),
        titlesOfRequest(SIGNED_IN_HOME),
        entryTemplatesOfRequest(SIGNED_IN_HOME),
      ]),
    );
    return { templates, chart, titles, entryFormMode: settings.entryFormMode };
  });
  return (
    <KeptEntryForm
      read={read}
      action={action}
      possibleDays={daysOnEarthAt(new Date())}
      addAction={addTemplate}
      editAction={editTemplate}
      deleteAction={deleteTemplate}
      moveAction={moveTemplate}
    />
  );
}

export async function EntriesListSection({
  controls,
  loadMore,
  reread,
  deleteEntries,
  editEntries,
}: {
  readonly controls: EntryRowActions;
  readonly loadMore: LoadEntryLogAction;
  readonly reread: RereadEntryLogAction;
  readonly deleteEntries: DeleteEntriesAction;
  readonly editEntries: EditEntriesAction;
}): Promise<ReactNode> {
  const read = await readSection(SIGNED_IN_HOME, async () => {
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
      editEntries={editEntries}
    />
  );
}
