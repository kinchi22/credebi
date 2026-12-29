import { PANEL } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { ASSISTANT_PATH, CONTACT_PATH } from '../server/return-path';
import { readOfRequest } from '../server/signed-in-read-request';
import { AssistantConversation, type SendToAssistantAction } from './assistant-conversation';
import { LINK } from './text-classes';

export async function AssistantSection({ send }: { readonly send: SendToAssistantAction }): Promise<ReactNode> {
  const state = await readOfRequest(ASSISTANT_PATH, (caller) => caller.assistant.state());
  if (state === 'conversation') {
    return <AssistantConversation send={send} />;
  }
  const t = await getTranslations('assistantPage');
  return (
    <div className={`${PANEL} flex max-w-2xl flex-col gap-2 ${typeClasses.body}`}>
      {state === 'unavailable' ? (
        <p>{t('unavailable')}</p>
      ) : (
        <>
          <p>{t('noAccess')}</p>
          <p>
            <Link href={CONTACT_PATH} className={LINK}>
              {t('contact')}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
