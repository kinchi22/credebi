'use server';

import {
  assistantConversationSchema,
  assistantPostSchema,
  type AssistantPostReply,
  type AssistantReply,
} from '@repo/contracts';
import { revalidatePath } from 'next/cache';
import { type LoadCardBooksAction } from '../../../../components/card-edit-dialog';
import { leavesAnEntry, refusedReply } from '../../../../server/assistant-reply';
import { createContext } from '../../../../server/context';
import { fromTrpcError } from '../../../../server/domain-error';
import { ENTRY_SEARCH_PATH, SIGNED_IN_HOME } from '../../../../server/return-path';
import { createCaller } from '../../../../server/root-router';

export async function sendToAssistant(conversation: unknown): Promise<AssistantReply> {
  const input = assistantConversationSchema.safeParse(conversation);
  if (!input.success) {
    return { outcome: 'too_large' };
  }

  try {
    return await createCaller(await createContext()).assistant.send(input.data);
  } catch (thrown) {
    return refusedReply(fromTrpcError(thrown));
  }
}

export async function loadCardBooks(): ReturnType<LoadCardBooksAction> {
  try {
    const caller = createCaller(await createContext());
    const [settings, chart, titles] = await Promise.all([
      caller.settings.read(),
      caller.accounts.chart(),
      caller.entries.titles(),
    ]);
    return { outcome: 'read', books: { chart, titles, entryFormMode: settings.entryFormMode } };
  } catch (thrown) {
    return refusedReply(fromTrpcError(thrown));
  }
}

export async function postProposedEntry(proposed: unknown): Promise<AssistantPostReply> {
  const input = assistantPostSchema.safeParse(proposed);
  if (!input.success) {
    return { outcome: 'refused' };
  }

  let reply;
  try {
    reply = await createCaller(await createContext()).assistant.post(input.data);
  } catch (thrown) {
    return refusedReply(fromTrpcError(thrown));
  }

  if (leavesAnEntry(reply)) {
    revalidatePath(SIGNED_IN_HOME);
    revalidatePath(ENTRY_SEARCH_PATH);
  }
  return reply;
}
