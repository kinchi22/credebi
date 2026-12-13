import { MESSAGE_MAX_LENGTH } from '@repo/contracts';

export type CharacterCount = {
  readonly text: string;
  readonly over: boolean;
};

export function characterCount(length: number): CharacterCount {
  return { text: `${String(length)} / ${String(MESSAGE_MAX_LENGTH)}`, over: length > MESSAGE_MAX_LENGTH };
}

export type MessageState = {
  readonly outcome: 'idle' | 'sent' | 'empty' | 'too-long' | 'failed';
  readonly text: string;
  readonly sends: number;
};

export const UNSENT: MessageState = { outcome: 'idle', text: '', sends: 0 };

export type MessageCopy = {
  readonly label: string;
  readonly send: string;
  readonly sending: string;
  readonly sent: string;
  readonly empty: string;
  readonly tooLong: string;
  readonly failed: string;
};

export type MessageView = {
  readonly fieldKey: number;
  readonly text: string;
  readonly buttonLabel: string;
  readonly buttonDisabled: boolean;
  readonly confirmation: string | undefined;
  readonly error: string | undefined;
};

export function messageView(state: MessageState, pending: boolean, copy: MessageCopy): MessageView {
  const errors: Partial<Record<MessageState['outcome'], string>> = {
    empty: copy.empty,
    'too-long': copy.tooLong,
    failed: copy.failed,
  };

  return {
    fieldKey: state.sends,
    text: state.text,
    buttonLabel: pending ? copy.sending : copy.send,
    buttonDisabled: pending,
    confirmation: state.outcome === 'sent' ? copy.sent : undefined,
    error: errors[state.outcome],
  };
}
