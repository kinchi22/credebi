'use client';

import { type AssistantConversationInput, type AssistantReply } from '@repo/contracts';
import { PANEL } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type SubmitEvent } from 'react';
import { conversationOf, isAnswered, openProposals, saidItem, settled, withAnswer, type Item, type Posting } from './assistant-turns';
import { duringComposition } from './composition';
import { BUTTON, FIELD, FIELD_LABEL, PRIMARY_BUTTON, TEXTAREA_CONTROL } from './control-classes';
import { GeneratedScreen } from './generated-screen';
import { HeldUntilHydrated } from './held-until-hydrated';
import { LoadingIndicator } from './loading-indicator';
import { localDayOf } from './local-day';
import { NoAccessNotice } from './no-access-notice';
import { ProposedEntryCard, type PostProposedEntryAction } from './proposed-entry-card';
import { DANGER_TEXT, LINK, MUTED_TEXT } from './text-classes';
import { useOffScreenProposals, type OffScreenProposals } from './use-off-screen-proposals';
import { useScrollToEnd } from './use-scroll-to-end';

const EXAMPLES = ['lunch', 'salary', 'card'] as const;

type Problem = Exclude<AssistantReply['outcome'], 'answered'>;

export type SendToAssistantAction = (conversation: AssistantConversationInput) => Promise<AssistantReply>;

function Examples({ onChoose }: { readonly onChoose: (sentence: string) => void }): ReactNode {
  const t = useTranslations('assistantPage');
  return (
    <div className="flex flex-col items-start gap-2">
      <p className={MUTED_TEXT}>{t('introduction')}</p>
      <ul aria-label={t('examplesLabel')} className="flex flex-col items-start gap-2">
        {EXAMPLES.map((example) => (
          <li key={example}>
            <button
              type="button"
              className={BUTTON}
              onClick={() => {
                onChoose(t(`examples.${example}`));
              }}
            >
              {t(`examples.${example}`)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

type ConversationItemProps = {
  readonly item: Item;
  readonly post: PostProposedEntryAction;
  readonly onSettled: (key: number, posting: Posting) => void;
  readonly answered: boolean;
  readonly onChoose: (accountName: string) => void;
};

function ConversationItem({ item, post, onSettled, answered, onChoose }: ConversationItemProps): ReactNode {
  if (item.kind === 'shown') {
    return <GeneratedScreen components={item.components} answered={answered} onChoose={onChoose} />;
  }
  if (item.kind === 'proposed') {
    return (
      <ProposedEntryCard
        entry={item.entry}
        posting={item.posting}
        post={post}
        onSettled={(posting) => {
          onSettled(item.key, posting);
        }}
      />
    );
  }
  const look = item.kind === 'said' ? `${PANEL} max-w-[85%] self-end` : '';
  return <p className={`${look} whitespace-pre-wrap wrap-anywhere ${typeClasses.body}`}>{item.text}</p>;
}

const PROBLEM_COPY = { failed: 'failed', unavailable: 'unavailable', signed_out: 'signedOut', too_large: 'tooLarge' } as const;

function ProblemNotice({ problem }: { readonly problem: Problem }): ReactNode {
  const t = useTranslations('assistantPage');
  if (problem !== 'no_access') {
    return (
      <p role="alert" className={DANGER_TEXT}>
        {t(PROBLEM_COPY[problem])}
      </p>
    );
  }
  return <NoAccessNotice />;
}

function OffScreenStrip({ count, showFirst }: OffScreenProposals): ReactNode {
  const t = useTranslations('assistantPage');
  if (count === 0) return null;
  return (
    <div role="group" aria-label={t('stripLabel')} className={`${PANEL} flex items-center justify-between gap-3`}>
      <p className={typeClasses['body-sm']}>{t('strip', { count })}</p>
      <button type="button" className={`${BUTTON} shrink-0`} onClick={showFirst}>
        {t('show')}
      </button>
    </div>
  );
}

function useConversation(send: SendToAssistantAction) {
  const [items, setItems] = useState<readonly Item[]>([]);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [pending, setPending] = useState(false);

  const say = async (text: string): Promise<void> => {
    const asked = saidItem(items, text);
    setItems(asked);
    setProblem(null);
    setPending(true);
    const reply = await send(conversationOf(asked, localDayOf(new Date()))).catch(
      (): AssistantReply => ({ outcome: 'failed' }),
    );
    setPending(false);
    if (reply.outcome === 'answered') {
      setItems((current) => withAnswer(current, reply));
    } else {
      setProblem(reply.outcome);
    }
  };

  const settle = (key: number, posting: Posting): void => {
    setItems((current) => settled(current, key, posting));
  };

  return { items, problem, pending, say, settle };
}

type AssistantConversationProps = { readonly send: SendToAssistantAction; readonly post: PostProposedEntryAction };

export function AssistantConversation({ send, post }: AssistantConversationProps): ReactNode {
  const t = useTranslations('assistantPage');
  const { items, problem, pending, say, settle } = useConversation(send);
  const [message, setMessage] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const disclosureId = useId();
  const onScroll = useScrollToEnd(region, items.length, problem, pending);
  const offScreen = useOffScreenProposals(region, openProposals(items));

  const submit = (): void => {
    if (pending || message.trim() === '') return;
    setMessage('');
    void say(message);
  };

  const sendOnEnter = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== 'Enter' || event.shiftKey || duringComposition(event.nativeEvent, false) !== 'none') return;
    event.preventDefault();
    submit();
  };

  return (
    <div className="flex w-full max-w-2xl flex-1 flex-col gap-3">
      <div className="relative min-h-40 flex-1">
        <div ref={region} onScroll={onScroll} className="absolute -inset-1 flex flex-col gap-3 overflow-y-auto p-1">
          {items.length === 0 ? (
            <Examples
              onChoose={(sentence) => {
                setMessage(sentence);
                field.current?.focus();
              }}
            />
          ) : null}
          <div role="log" aria-label={t('conversationLabel')} className="flex flex-col gap-3">
            {items.map((item) => (
              <ConversationItem
                key={item.key}
                item={item}
                post={post}
                onSettled={settle}
                answered={isAnswered(items, item.key)}
                onChoose={(accountName) => {
                  void say(accountName);
                }}
              />
            ))}
          </div>
          {pending ? (
            <div className="relative h-12 shrink-0">
              <LoadingIndicator />
            </div>
          ) : null}
          {problem === null ? null : <ProblemNotice problem={problem} />}
        </div>
      </div>
      <OffScreenStrip {...offScreen} />
      <div className="flex flex-col gap-1">
        <div className="relative">
          <HeldUntilHydrated>
            <form
              onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
                event.preventDefault();
                submit();
              }}
              className="flex items-end gap-2"
            >
              <label className={`${FIELD} min-w-0 flex-1`}>
                <span className={FIELD_LABEL}>{t('messageLabel')}</span>
                <textarea
                  ref={field}
                  rows={2}
                  value={message}
                  aria-describedby={disclosureId}
                  onChange={(event) => {
                    setMessage(event.currentTarget.value);
                  }}
                  onKeyDown={sendOnEnter}
                  className={`${TEXTAREA_CONTROL} resize-none`}
                />
              </label>
              <button type="submit" aria-disabled={pending} className={`${PRIMARY_BUTTON} shrink-0 aria-disabled:opacity-50`}>
                {t('send')}
              </button>
            </form>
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
