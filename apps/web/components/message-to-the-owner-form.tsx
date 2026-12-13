'use client';

import { MESSAGE_FIELD } from '@repo/contracts';
import { PANEL } from '@repo/ui';
import { useTranslations } from 'next-intl';
import { useActionState, useState, startTransition, type ReactNode, type SubmitEvent } from 'react';
import { CONTROL, FIELD, FIELD_LABEL, PRIMARY_BUTTON } from './control-classes';
import { UNSENT, characterCount, messageView, type MessageState } from './message-to-the-owner-view';
import { FORM_REFUSAL, MUTED_TEXT } from './text-classes';

export type SendMessageAction = (previous: MessageState, form: FormData) => Promise<MessageState>;

export type MessageToTheOwnerFormProps = {
  readonly action: SendMessageAction;
};

type MessageFieldProps = {
  readonly label: string;
  readonly initialText: string;
};

function MessageField({ label, initialText }: MessageFieldProps): ReactNode {
  const [length, setLength] = useState(initialText.length);
  const count = characterCount(length);

  return (
    <label className={FIELD}>
      <span className={FIELD_LABEL}>{label}</span>
      <textarea
        name={MESSAGE_FIELD}
        rows={8}
        defaultValue={initialText}
        onChange={(event) => {
          setLength(event.currentTarget.value.length);
        }}
        className={`${CONTROL} h-auto resize-y py-2`}
      />
      <span className={`self-end tabular-nums ${count.over ? 'text-warning' : 'text-text-muted'}`}>{count.text}</span>
    </label>
  );
}

export function MessageToTheOwnerForm({ action }: MessageToTheOwnerFormProps): ReactNode {
  const t = useTranslations('contactPage');
  const [state, dispatch, pending] = useActionState(action, UNSENT);
  const view = messageView(state, pending, {
    label: t('label'),
    send: t('send'),
    sending: t('sending'),
    sent: t('sent'),
    empty: t('empty'),
    tooLong: t('tooLong'),
    failed: t('failed'),
  });

  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => {
      dispatch(form);
    });
  };

  return (
    <form onSubmit={submit} className={`${PANEL} flex max-w-2xl flex-col gap-3 wide:gap-4`}>
      <MessageField key={view.fieldKey} label={t('label')} initialText={view.text} />
      <div className="flex flex-col gap-3 wide:flex-row-reverse wide:items-center">
        <button type="submit" disabled={view.buttonDisabled} className={`${PRIMARY_BUTTON} wide:shrink-0`}>
          {view.buttonLabel}
        </button>
        {view.confirmation === undefined ? null : (
          <p role="status" className={`${MUTED_TEXT} min-w-0 flex-1`}>
            {view.confirmation}
          </p>
        )}
        {view.error === undefined ? null : (
          <p role="alert" className={FORM_REFUSAL}>
            {view.error}
          </p>
        )}
      </div>
    </form>
  );
}
