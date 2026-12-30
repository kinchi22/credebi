import { type ReactNode } from 'react';
import { ASSISTANT_PATH } from '../server/return-path';
import { readSection } from '../server/section-read-request';
import { readOfRequest } from '../server/signed-in-read-request';
import { type SendToAssistantAction } from './assistant-conversation';
import { type LoadCardBooksAction } from './card-edit-dialog';
import { KeptAssistant } from './kept-assistant';
import { type PostProposedEntryAction } from './proposed-entry-card';

type AssistantSectionProps = {
  readonly send: SendToAssistantAction;
  readonly post: PostProposedEntryAction;
  readonly loadBooks: LoadCardBooksAction;
};

export async function AssistantSection(actions: AssistantSectionProps): Promise<ReactNode> {
  const read = await readSection(ASSISTANT_PATH, () => readOfRequest(ASSISTANT_PATH, (caller) => caller.assistant.state()));
  return <KeptAssistant read={read} {...actions} />;
}
