'use server';

import {
  deleteEntriesInputSchema,
  deleteEntryTemplateInputSchema,
  deleteEntryInputSchema,
  editEntriesInputSchema,
  ENTRY_FORM_FIELDS,
  entryIdSchema,
  entryTemplateIdSchema,
  entryLogCursorSchema,
  entryLogShownSchema,
  moveEntryTemplateInputSchema,
  parseEntryForm,
  parseEntryTemplateForm,
} from '@repo/contracts';
import { revalidatePath } from 'next/cache';
import { type EntriesEdit } from '../../../../components/edit-selected-entries';
import { type EntryDeletion } from '../../../../components/delete-entry';
import { type EntriesDeletion } from '../../../../components/delete-selected-entries';
import { type EntryTemplateDeletion } from '../../../../components/delete-entry-template-dialog';
import { type MoveChange } from '../../../../components/held-move';
import { type EntryLogLoad } from '../../../../components/entry-log';
import { type EntryFormState } from '../../../../components/entry-form';
import { createContext } from '../../../../server/context';
import { fromTrpcError } from '../../../../server/domain-error';
import { ENTRY_SEARCH_PATH, SIGNED_IN_HOME } from '../../../../server/return-path';
import { createCaller } from '../../../../server/root-router';

export async function postEntry(
  _previous: EntryFormState,
  form: FormData,
): Promise<EntryFormState> {
  const input = parseEntryForm(form);
  if (!input.ok) {
    return { outcome: 'rejected', code: input.error.code };
  }

  let added;
  try {
    added = await createCaller(await createContext()).entries.post({
      ...input.value,
      confirmedRepeat: form.get(ENTRY_FORM_FIELDS.confirmedRepeat) === 'true',
    });
  } catch (thrown) {
    return { outcome: 'rejected', code: fromTrpcError(thrown).code };
  }

  revalidatePath('/entries');
  return added.outcome === 'repeated' ? { outcome: 'repeated', saved: added.entry } : { outcome: 'saved' };
}

export async function addEntryTemplate(
  _previous: EntryFormState,
  form: FormData,
): Promise<EntryFormState> {
  const input = parseEntryTemplateForm(form);
  if (!input.ok) {
    return { outcome: 'rejected', code: input.error.code };
  }

  try {
    await createCaller(await createContext()).entryTemplates.add(input.value);
  } catch (thrown) {
    return { outcome: 'rejected', code: fromTrpcError(thrown).code };
  }

  revalidatePath('/entries');
  return { outcome: 'saved' };
}

export async function editEntryTemplate(
  id: string,
  _previous: EntryFormState,
  form: FormData,
): Promise<EntryFormState> {
  const templateId = entryTemplateIdSchema.safeParse(id);
  const draft = parseEntryTemplateForm(form);
  if (!templateId.success || !draft.ok) {
    return { outcome: 'rejected', code: 'INVALID_INPUT' };
  }

  try {
    await createCaller(await createContext()).entryTemplates.edit({ ...draft.value, id: templateId.data });
  } catch (thrown) {
    return { outcome: 'rejected', code: fromTrpcError(thrown).code };
  }

  revalidatePath('/entries');
  return { outcome: 'saved' };
}

export async function moveEntryTemplate(move: unknown): Promise<MoveChange> {
  const input = moveEntryTemplateInputSchema.safeParse(move);
  if (!input.success) {
    return { outcome: 'rejected', code: 'INVALID_INPUT' };
  }

  try {
    await createCaller(await createContext()).entryTemplates.move(input.data);
  } catch (thrown) {
    return { outcome: 'rejected', code: fromTrpcError(thrown).code };
  }

  revalidatePath('/entries');
  return { outcome: 'saved' };
}

export async function deleteEntryTemplate(id: string): Promise<EntryTemplateDeletion> {
  const input = deleteEntryTemplateInputSchema.safeParse({ id });
  if (!input.success) {
    return { outcome: 'rejected', code: 'INVALID_INPUT' };
  }

  try {
    await createCaller(await createContext()).entryTemplates.delete(input.data);
  } catch (thrown) {
    return { outcome: 'rejected', code: fromTrpcError(thrown).code };
  }

  revalidatePath('/entries');
  return { outcome: 'deleted' };
}

export async function editEntry(
  id: string,
  _previous: EntryFormState,
  form: FormData,
): Promise<EntryFormState> {
  const entryId = entryIdSchema.safeParse(id);
  const draft = parseEntryForm(form);
  if (!entryId.success || !draft.ok) {
    return { outcome: 'rejected', code: 'INVALID_INPUT' };
  }

  let replacement;
  try {
    ({ id: replacement } = await createCaller(await createContext()).entries.edit({ ...draft.value, id: entryId.data }));
  } catch (thrown) {
    return { outcome: 'rejected', code: fromTrpcError(thrown).code };
  }

  revalidatePath(SIGNED_IN_HOME);
  revalidatePath(ENTRY_SEARCH_PATH);
  return { outcome: 'saved', entryId: replacement };
}

export async function deleteEntry(id: string): Promise<EntryDeletion> {
  const input = deleteEntryInputSchema.safeParse({ id });
  if (!input.success) {
    return { outcome: 'rejected', code: 'INVALID_INPUT' };
  }

  try {
    await createCaller(await createContext()).entries.delete(input.data);
  } catch (thrown) {
    return { outcome: 'rejected', code: fromTrpcError(thrown).code };
  }

  revalidatePath(SIGNED_IN_HOME);
  revalidatePath(ENTRY_SEARCH_PATH);
  return { outcome: 'deleted' };
}

export async function deleteEntries(ids: unknown): Promise<EntriesDeletion> {
  const input = deleteEntriesInputSchema.safeParse({ ids });
  if (!input.success) {
    return { outcome: 'rejected', code: 'INVALID_INPUT' };
  }

  let refused;
  try {
    ({ refused } = await createCaller(await createContext()).entries.deleteMany(input.data));
  } catch (thrown) {
    return { outcome: 'rejected', code: fromTrpcError(thrown).code };
  }

  revalidatePath(SIGNED_IN_HOME);
  revalidatePath(ENTRY_SEARCH_PATH);
  return refused.length === 0 ? { outcome: 'deleted' } : { outcome: 'refused', refused };
}

export async function editEntries(ids: unknown, change: unknown): Promise<EntriesEdit> {
  const input = editEntriesInputSchema.safeParse({ ids, change });
  if (!input.success) {
    return { outcome: 'rejected', code: 'INVALID_INPUT' };
  }

  let changed;
  let refused;
  try {
    ({ changed, refused } = await createCaller(await createContext()).entries.editMany(input.data));
  } catch (thrown) {
    return { outcome: 'rejected', code: fromTrpcError(thrown).code };
  }

  revalidatePath(SIGNED_IN_HOME);
  revalidatePath(ENTRY_SEARCH_PATH);
  return refused.length === 0 ? { outcome: 'edited', changed } : { outcome: 'refused', refused };
}

async function readEntryLog(
  input: Parameters<ReturnType<typeof createCaller>['entries']['log']>[0],
): Promise<EntryLogLoad> {
  try {
    const log = await createCaller(await createContext()).entries.log(input);
    return { outcome: 'loaded', entries: log.entries, end: log.end };
  } catch {
    return { outcome: 'failed' };
  }
}

export async function loadEntryLog(after: unknown, shown: unknown): Promise<EntryLogLoad> {
  const cursor = entryLogCursorSchema.safeParse(after);
  const count = entryLogShownSchema.safeParse(shown);
  if (!cursor.success || !count.success) {
    return { outcome: 'failed' };
  }
  return readEntryLog({ after: cursor.data, shown: count.data });
}

export async function rereadEntryLog(through: unknown): Promise<EntryLogLoad> {
  const cursor = entryLogCursorSchema.safeParse(through);
  if (!cursor.success) {
    return { outcome: 'failed' };
  }
  return readEntryLog({ through: cursor.data });
}
