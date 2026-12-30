'use client';

import { type AssistantState } from '@repo/contracts';
import { PANEL } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { CONTACT_PATH } from '../server/return-path';
import { type SectionRead } from '../server/section-read';
import { AssistantConversation, type SendToAssistantAction } from './assistant-conversation';
import { type LoadCardBooksAction } from './card-edit-dialog';
import { GuardedLink } from './guarded-link';
import { KeptRead } from './kept-read';
import { type PostProposedEntryAction } from './proposed-entry-card';
import { LINK } from './text-classes';

function ClosedNotice({ state }: { readonly state: Exclude<AssistantState, 'conversation'> }): ReactNode {
  const t = useTranslations('assistantPage');
  return (
    <div className={`${PANEL} flex max-w-2xl flex-col gap-2 ${typeClasses.body}`}>
      {state === 'unavailable' ? (
        <p>{t('unavailable')}</p>
      ) : (
        <>
          <p>{t('noAccess')}</p>
          <p>
            <GuardedLink href={CONTACT_PATH} className={LINK}>
              {t('contact')}
            </GuardedLink>
          </p>
        </>
      )}
    </div>
  );
}

type KeptAssistantProps = {
  readonly read: SectionRead<AssistantState>;
  readonly send: SendToAssistantAction;
  readonly post: PostProposedEntryAction;
  readonly loadBooks: LoadCardBooksAction;
};

export function KeptAssistant({ read, ...actions }: KeptAssistantProps): ReactNode {
  const t = useTranslations('assistantPage');
  return (
    <KeptRead read={read} name={t('title')}>
      {(state) => (state === 'conversation' ? <AssistantConversation {...actions} /> : <ClosedNotice state={state} />)}
    </KeptRead>
  );
}
