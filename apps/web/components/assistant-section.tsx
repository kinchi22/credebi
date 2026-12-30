import { PANEL } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { ASSISTANT_PATH, CONTACT_PATH } from '../server/return-path';
import { chartOfRequest, readOfRequest, settingsOfRequest, titlesOfRequest } from '../server/signed-in-read-request';
import { AssistantConversation, type SendToAssistantAction } from './assistant-conversation';
import { type PostProposedEntryAction } from './proposed-entry-card';
import { LINK } from './text-classes';

type AssistantSectionProps = { readonly send: SendToAssistantAction; readonly post: PostProposedEntryAction };

export async function AssistantSection({ send, post }: AssistantSectionProps): Promise<ReactNode> {
  const state = await readOfRequest(ASSISTANT_PATH, (caller) => caller.assistant.state());
  if (state === 'conversation') {
    const [settings, chart, titles] = await Promise.all([
      settingsOfRequest(ASSISTANT_PATH),
      chartOfRequest(ASSISTANT_PATH),
      titlesOfRequest(ASSISTANT_PATH),
    ]);
    const books = { chart, titles, entryFormMode: settings.entryFormMode };
    return <AssistantConversation books={books} send={send} post={post} />;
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
