'use server';

import { assistantConversationSchema, type AssistantReply } from '@repo/contracts';
import { refusedReply } from '../../../../server/assistant-reply';
import { createContext } from '../../../../server/context';
import { fromTrpcError } from '../../../../server/domain-error';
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
