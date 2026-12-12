'use client';

import { MESSAGE_FIELD } from '@repo/contracts';
import { useTranslations } from 'next-intl';
import { useActionState, startTransition, type ReactNode, type SubmitEvent } from 'react';
import { CONTROL, FIELD, FIELD_LABEL, PRIMARY_BUTTON } from './control-classes';
import { UNSENT, messageView, type MessageState } from './message-to-the-owner-view';
import { FORM_REFUSAL, MUTED_TEXT } from './text-classes';

export type SendMessageAction = (previous: MessageState, form: FormData) => Promise<MessageState>;

export type MessageToTheOwnerFormProps = {
  readonly action: SendMessageAction;
};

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
    <form onSubmit={submit} className="flex max-w-2xl flex-col gap-3">
      <label className={FIELD}>
        <span className={FIELD_LABEL}>{t('label')}</span>
        <textarea
          key={view.fieldKey}
          name={MESSAGE_FIELD}
          rows={10}
          defaultValue={view.text}
          className={`${CONTROL} h-auto py-2`}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={view.buttonDisabled} className={PRIMARY_BUTTON}>
          {view.buttonLabel}
        </button>
        {view.confirmation === undefined ? null : (
          <p role="status" className={MUTED_TEXT}>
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
