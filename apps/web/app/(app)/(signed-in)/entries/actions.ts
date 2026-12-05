'use server';

import {
  deleteEntryInputSchema,
  entryIdSchema,
  entryLogCursorSchema,
  entryLogShownSchema,
  parseEntryForm,
} from '@repo/contracts';
import { revalidatePath } from 'next/cache';
import { type EntryDeletion } from '../../../../components/delete-entry';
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

  try {
    await createCaller(await createContext()).entries.post(input.value);
  } catch (thrown) {
    return { outcome: 'rejected', code: fromTrpcError(thrown).code };
  }

  revalidatePath('/entries');
  return { outcome: 'saved' };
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

  try {
    await createCaller(await createContext()).entries.edit({ ...draft.value, id: entryId.data });
  } catch (thrown) {
    return { outcome: 'rejected', code: fromTrpcError(thrown).code };
  }

  revalidatePath(SIGNED_IN_HOME);
  revalidatePath(ENTRY_SEARCH_PATH);
  return { outcome: 'saved' };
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

export async function loadEntryLog(after: unknown, shown: unknown): Promise<EntryLogLoad> {
  const cursor = entryLogCursorSchema.safeParse(after);
  const count = entryLogShownSchema.safeParse(shown);
  if (!cursor.success || !count.success) {
    return { outcome: 'failed' };
  }

  try {
    const log = await createCaller(await createContext()).entries.log({ after: cursor.data, shown: count.data });
    return { outcome: 'loaded', entries: log.entries, end: log.end };
  } catch {
    return { outcome: 'failed' };
  }
}

export async function rereadEntryLog(through: unknown): Promise<EntryLogLoad> {
  const cursor = entryLogCursorSchema.safeParse(through);
  if (!cursor.success) {
    return { outcome: 'failed' };
  }

  try {
    const log = await createCaller(await createContext()).entries.log({ through: cursor.data });
    return { outcome: 'loaded', entries: log.entries, end: log.end };
  } catch {
    return { outcome: 'failed' };
  }
}
