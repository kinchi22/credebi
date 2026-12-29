'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type ReactNode } from 'react';
import { FIELD, FIELD_LABEL, BUTTON, TEXTAREA_CONTROL } from './control-classes';
import { HeldUntilHydrated } from './held-until-hydrated';
import { LINK, MUTED_TEXT } from './text-classes';

const EXAMPLES = ['lunch', 'salary', 'card'] as const;

export function AssistantConversation(): ReactNode {
  const t = useTranslations('assistantPage');
  const [message, setMessage] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const disclosureId = useId();

  return (
    <div className="flex w-full max-w-2xl flex-1 flex-col gap-4">
      <div className="flex flex-col items-start gap-2">
        <p className={MUTED_TEXT}>{t('introduction')}</p>
        <ul aria-label={t('examplesLabel')} className="flex flex-col items-start gap-2">
          {EXAMPLES.map((example) => (
            <li key={example}>
              <button
                type="button"
                className={BUTTON}
                onClick={() => {
                  setMessage(t(`examples.${example}`));
                  field.current?.focus();
                }}
              >
                {t(`examples.${example}`)}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div role="log" aria-label={t('conversationLabel')} className="flex flex-1 flex-col gap-3" />
      <div className="flex flex-col gap-1">
        <div className="relative">
          <HeldUntilHydrated>
            <label className={FIELD}>
              <span className={FIELD_LABEL}>{t('messageLabel')}</span>
              <textarea
                ref={field}
                rows={2}
                value={message}
                aria-describedby={disclosureId}
                onChange={(event) => {
                  setMessage(event.currentTarget.value);
                }}
                className={`${TEXTAREA_CONTROL} resize-none`}
              />
            </label>
          </HeldUntilHydrated>
        </div>
        <p id={disclosureId} className={MUTED_TEXT}>
          {t.rich('disclosure', {
            privacy: (chunks) => (
              <Link href="/privacy" className={LINK}>
                {chunks}
              </Link>
            ),
          })}
        </p>
      </div>
    </div>
  );
}
