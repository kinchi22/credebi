'use server';

import { MESSAGE_FIELD, messageToTheOwnerInputSchema, type DomainErrorCode } from '@repo/contracts';
import { type MessageState } from '../../../../components/message-to-the-owner-view';
import { createContext } from '../../../../server/context';
import { fromTrpcError } from '../../../../server/domain-error';
import { createCaller } from '../../../../server/root-router';

const REFUSED: Partial<Record<DomainErrorCode, MessageState['outcome']>> = {
  INVALID_INPUT: 'empty',
  MESSAGE_TOO_LONG: 'too-long',
};

export async function sendMessage(previous: MessageState, form: FormData): Promise<MessageState> {
  const { sends } = previous;
  const input = messageToTheOwnerInputSchema.safeParse({ message: form.get(MESSAGE_FIELD) });
  if (!input.success) {
    return { outcome: 'empty', text: '', sends };
  }

  try {
    await createCaller(await createContext()).messageToTheOwner.send(input.data);
  } catch (thrown) {
    const outcome = REFUSED[fromTrpcError(thrown).code] ?? 'failed';
    return { outcome, text: input.data.message, sends };
  }

  return { outcome: 'sent', text: '', sends: sends + 1 };
}
