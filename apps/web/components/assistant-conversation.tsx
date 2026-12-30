'use client';

import { ASSISTANT_LIMITS, type AssistantConversationInput, type AssistantReply } from '@repo/contracts';
import { PANEL } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type SubmitEvent } from 'react';
import {
  NEW_CONVERSATION,
  afterReply,
  conversationOf,
  fitsTheAction,
  holdsUnposted,
  isAnswered,
  keepingPostings,
  openProposals,
  refusalOf,
  refusedUnsent,
  resumption,
  sending,
  settled,
  type Item,
  type Posting,
  type Refused,
} from './assistant-turns';
import { duringComposition } from './composition';
import { BUTTON, FIELD, FIELD_LABEL, PRIMARY_BUTTON, TEXTAREA_CONTROL } from './control-classes';
import { GeneratedScreen } from './generated-screen';
import { GuardedLink } from './guarded-link';
import { HeldUntilHydrated } from './held-until-hydrated';
import { useLeaveGuard, useUnsavedInput, type UnsavedInput } from './leave-guard';
import { LoadingIndicator } from './loading-indicator';
import { localDayOf } from './local-day';
import { NoAccessNotice } from './no-access-notice';
import { ProposedEntryCard, type PostProposedEntryAction } from './proposed-entry-card';
import { DANGER_TEXT, LINK, MUTED_TEXT } from './text-classes';
import { useOffScreenProposals, type OffScreenProposals } from './use-off-screen-proposals';
import { useScrollToEnd } from './use-scroll-to-end';

const EXAMPLES = ['lunch', 'salary', 'card'] as const;

const UNPOSTED_PROPOSALS: UnsavedInput = { kind: 'proposal', dirty: () => true, holdsTraversals: true };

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
  readonly onSettled: (requestKey: string, posting: Posting) => void;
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
          onSettled(item.entry.requestKey, posting);
        }}
      />
    );
  }
  const look = item.kind === 'said' ? `${PANEL} max-w-[85%] self-end` : '';
  return <p className={`${look} whitespace-pre-wrap wrap-anywhere ${typeClasses.body}`}>{item.text}</p>;
}

const PROBLEM_COPY = {
  failed: 'failed',
  unavailable: 'unavailable',
  signed_out: 'signedOut',
  too_large: 'tooLarge',
  conversation_full: 'conversationFull',
} as const;

function ProblemNotice({ problem }: { readonly problem: Refused }): ReactNode {
  const t = useTranslations('assistantPage');
  const locale = useLocale();
  if (problem.outcome === 'no_access') {
    return <NoAccessNotice />;
  }
  return (
    <p role="alert" className={DANGER_TEXT}>
      {problem.outcome === 'daily_limit'
        ? t('dailyLimit', { limit: ASSISTANT_LIMITS.dailyMessages, ...resumption(problem.resumesAt, new Date(), locale) })
        : problem.outcome === 'message_too_long'
          ? t('messageTooLong', { limit: ASSISTANT_LIMITS.message })
          : t(PROBLEM_COPY[problem.outcome])}
    </p>
  );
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

function useConversation(send: SendToAssistantAction, draft: () => string, giveBack: (text: string) => void) {
  const [conversation, setConversation] = useState(NEW_CONVERSATION);
  const [pending, setPending] = useState(false);

  const answer = async (text: string, input: AssistantConversationInput): Promise<void> => {
    setConversation(sending(conversation, text));
    setPending(true);
    const reply = await send(input).catch((): AssistantReply => ({ outcome: 'failed' }));
    setPending(false);
    const after = afterReply(conversation, text, reply, draft() !== '');
    setConversation((current) => keepingPostings(after.conversation, current.items));
    if (after.returned !== null) {
      giveBack(after.returned);
    }
  };

  const say = (text: string): boolean => {
    const input = conversationOf(sending(conversation, text).items, localDayOf(new Date()));
    const refusal = refusalOf(conversation.items, text) ?? (fitsTheAction(input) ? undefined : 'conversation_full');
    if (refusal !== undefined) {
      setConversation(refusedUnsent(conversation, refusal));
      return false;
    }
    void answer(text, input);
    return true;
  };

  const clear = (): void => {
    setConversation(NEW_CONVERSATION);
  };

  const settle = (requestKey: string, posting: Posting): void => {
    setConversation((current) => ({ ...current, items: settled(current.items, requestKey, posting) }));
  };

  return { ...conversation, pending, say, clear, settle };
}

type AssistantConversationProps = { readonly send: SendToAssistantAction; readonly post: PostProposedEntryAction };

export function AssistantConversation({ send, post }: AssistantConversationProps): ReactNode {
  const t = useTranslations('assistantPage');
  const discardCopy = useTranslations('discardChanges');
  const [message, setMessage] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const { items, problem, retry, pending, say, clear, settle } = useConversation(
    send,
    () => field.current?.value ?? '',
    setMessage,
  );
  const guard = useLeaveGuard();
  const unposted = holdsUnposted(items);
  useUnsavedInput(unposted ? UNPOSTED_PROPOSALS : undefined);
  const region = useRef<HTMLDivElement>(null);
  const disclosureId = useId();
  const onScroll = useScrollToEnd(region, items.length, problem, pending);
  const offScreen = useOffScreenProposals(region, openProposals(items));

  const startOver = (): void => {
    clear();
    field.current?.focus();
  };

  const askToStartOver = (button: HTMLElement): void => {
    if (pending) return;
    if (unposted) {
      guard.ask(() => button, discardCopy('proposal'), startOver);
      return;
    }
    startOver();
  };

  const submit = (): void => {
    if (pending || message.trim() === '') return;
    if (say(message)) setMessage('');
  };

  const sendOnEnter = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== 'Enter' || event.shiftKey || duringComposition(event.nativeEvent, false) !== 'none') return;
    event.preventDefault();
    submit();
  };

  return (
    <div className="flex w-full max-w-2xl flex-1 flex-col gap-3">
      {items.length === 0 ? null : (
        <button
          type="button"
          aria-disabled={pending}
          className={`${BUTTON} shrink-0 self-end`}
          onClick={(event) => {
            askToStartOver(event.currentTarget);
          }}
        >
          {t('newConversation')}
        </button>
      )}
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
                  say(accountName);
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
          {retry === null ? null : (
            <button
              type="button"
              className={`${BUTTON} shrink-0 self-start`}
              onClick={() => {
                field.current?.focus();
                say(retry);
              }}
            >
              {t('tryAgain')}
            </button>
          )}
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
              <GuardedLink href="/privacy" className={LINK}>
                {chunks}
              </GuardedLink>
            ),
          })}
        </p>
      </div>
    </div>
  );
}
