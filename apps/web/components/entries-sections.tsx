import { type EntryFormMode } from '@repo/contracts';
import { LOG_LIMIT } from '@repo/core/entries';
import { cache, type ReactNode } from 'react';
import { SIGNED_IN_HOME } from '../server/return-path';
import { withSectionFault } from '../server/section-fault-request';
import {
  chartOfRequest,
  readOfRequest,
  settingsOfRequest,
  titlesOfRequest,
} from '../server/signed-in-read-request';
import { type DeleteEntriesAction } from './delete-selected-entries';
import { type EntryFormProps } from './entry-form';
import { EntryLog, type LoadEntryLogAction, type RereadEntryLogAction } from './entry-log';
import { type EntryControls } from './entry-list';
import { MultiLineEntryForm } from './multi-line-entry-form';
import { TwoLineEntryForm } from './two-line-entry-form';

const FORM_BY_MODE: Readonly<Record<EntryFormMode, (props: EntryFormProps) => ReactNode>> = {
  'two-line': TwoLineEntryForm,
  'multi-line': MultiLineEntryForm,
};

const logOfRequest = cache(() => readOfRequest(SIGNED_IN_HOME, (caller) => caller.entries.log()));

export async function EntriesFormSection({ action }: Pick<EntryFormProps, 'action'>): Promise<ReactNode> {
  const [settings, chart, titles] = await withSectionFault('entries.form', () =>
    Promise.all([
      settingsOfRequest(SIGNED_IN_HOME),
      chartOfRequest(SIGNED_IN_HOME),
      titlesOfRequest(SIGNED_IN_HOME),
    ]),
  );
  const EntryForm = FORM_BY_MODE[settings.entryFormMode];
  return <EntryForm action={action} chart={chart} titles={titles} />;
}

export async function EntriesListSection({
  controls,
  loadMore,
  reread,
  deleteEntries,
}: {
  readonly controls: Pick<EntryControls, 'editEntry' | 'deleteEntry'>;
  readonly loadMore: LoadEntryLogAction;
  readonly reread: RereadEntryLogAction;
  readonly deleteEntries: DeleteEntriesAction;
}): Promise<ReactNode> {
  const [settings, chart, titles, log] = await withSectionFault('entries.list', () =>
    Promise.all([
      settingsOfRequest(SIGNED_IN_HOME),
      chartOfRequest(SIGNED_IN_HOME),
      titlesOfRequest(SIGNED_IN_HOME),
      logOfRequest(),
    ]),
  );
  return (
    <EntryLog
      entries={log.entries}
      end={log.end}
      limit={LOG_LIMIT}
      controls={{ ...controls, chart, titles, entryFormMode: settings.entryFormMode }}
      loadMore={loadMore}
      reread={reread}
      deleteEntries={deleteEntries}
    />
  );
}
