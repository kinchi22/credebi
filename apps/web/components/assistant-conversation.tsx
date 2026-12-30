'use client';

import { ASSISTANT_LIMITS, type AssistantConversationInput, type AssistantReply } from '@repo/contracts';
import { PANEL } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type SubmitEvent } from 'react';
import { CONTACT_PATH } from '../server/return-path';
import {
  conversationOf,
  fitsTheAction,
  holdsUnposted,
  lastSaid,
  refusalOf,
  saidItem,
  withAnswer,
  type Item,
} from './assistant-turns';
import { duringComposition } from './composition';
import { BUTTON, FIELD, FIELD_LABEL, PRIMARY_BUTTON, TEXTAREA_CONTROL } from './control-classes';
import { GuardedLink } from './guarded-link';
import { HeldUntilHydrated } from './held-until-hydrated';
import { useLeaveGuard, useUnsavedInput, type UnsavedInput } from './leave-guard';
import { LoadingIndicator } from './loading-indicator';
import { localDayOf } from './local-day';
import { ProposedEntryCard } from './proposed-entry-card';
import { DANGER_TEXT, LINK, MUTED_TEXT } from './text-classes';
import { useOffScreenProposals, type OffScreenProposals } from './use-off-screen-proposals';
import { useScrollToEnd } from './use-scroll-to-end';

const EXAMPLES = ['lunch', 'salary', 'card'] as const;

type Refused = Exclude<AssistantReply, { readonly outcome: 'answered' }>;

const UNPOSTED_PROPOSALS: UnsavedInput = { kind: 'proposal', dirty: () => true, holdsTraversals: true };

const REFUSALS_OF_THE_MESSAGE: readonly Refused['outcome'][] = ['message_too_long', 'conversation_full', 'daily_limit'];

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

function ConversationItem({ item }: { readonly item: Item }): ReactNode {
  if (item.kind === 'proposed') {
    return <ProposedEntryCard entry={item.entry} />;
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

const timeOfDay = (instant: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(instant));

function ProblemNotice({ problem }: { readonly problem: Refused }): ReactNode {
  const t = useTranslations('assistantPage');
  const locale = useLocale();
  if (problem.outcome === 'no_access') {
    return (
      <div role="alert" className={`flex flex-col items-start gap-1 ${typeClasses['body-sm']}`}>
        <p>{t('noAccess')}</p>
        <GuardedLink href={CONTACT_PATH} className={LINK}>
          {t('contact')}
        </GuardedLink>
      </div>
    );
  }
  return (
    <p role="alert" className={DANGER_TEXT}>
      {problem.outcome === 'daily_limit'
        ? t('dailyLimit', { limit: ASSISTANT_LIMITS.dailyMessages, time: timeOfDay(problem.resumesAt, locale) })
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

function useConversation(send: SendToAssistantAction, giveBack: (text: string) => void) {
  const [items, setItems] = useState<readonly Item[]>([]);
  const [problem, setProblem] = useState<Refused | null>(null);
  const [pending, setPending] = useState(false);

  const say = async (text: string): Promise<void> => {
    const asked = saidItem(items, text);
    const conversation = conversationOf(asked, localDayOf(new Date()));
    const refusal = refusalOf(items, text) ?? (fitsTheAction(conversation) ? undefined : 'conversation_full');
    if (refusal !== undefined) {
      setProblem({ outcome: refusal });
      giveBack(text);
      return;
    }
    setItems(asked);
    setProblem(null);
    setPending(true);
    const reply = await send(conversation).catch((): AssistantReply => ({ outcome: 'failed' }));
    setPending(false);
    if (reply.outcome === 'answered') {
      setItems(withAnswer(asked, reply));
      return;
    }
    setProblem(reply);
    if (REFUSALS_OF_THE_MESSAGE.includes(reply.outcome) && asked.length > items.length) {
      setItems(items);
      giveBack(text);
    }
  };

  const clear = (): void => {
    setItems([]);
    setProblem(null);
  };

  return { items, problem, pending, say, clear };
}

export function AssistantConversation({ send }: { readonly send: SendToAssistantAction }): ReactNode {
  const t = useTranslations('assistantPage');
  const discardCopy = useTranslations('discardChanges');
  const [message, setMessage] = useState('');
  const { items, problem, pending, say, clear } = useConversation(send, (text) => {
    setMessage((typed) => (typed === '' ? text : typed));
  });
  const guard = useLeaveGuard();
  const unposted = holdsUnposted(items);
  useUnsavedInput(unposted ? UNPOSTED_PROPOSALS : undefined);
  const field = useRef<HTMLTextAreaElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const disclosureId = useId();
  const onScroll = useScrollToEnd(region, items, problem, pending);
  const offScreen = useOffScreenProposals(region, items.filter((item) => item.kind === 'proposed').length);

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

  const retried = problem?.outcome === 'failed' ? lastSaid(items) : undefined;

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
      {items.length === 0 ? null : (
        <button
          type="button"
          aria-disabled={pending}
          className={`${BUTTON} shrink-0 self-end aria-disabled:opacity-50`}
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
              <ConversationItem key={item.key} item={item} />
            ))}
          </div>
          {pending ? (
            <div className="relative h-12 shrink-0">
              <LoadingIndicator />
            </div>
          ) : null}
          {problem === null ? null : <ProblemNotice problem={problem} />}
          {retried === undefined ? null : (
            <button
              type="button"
              className={`${BUTTON} shrink-0 self-start`}
              onClick={() => {
                field.current?.focus();
                void say(retried);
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
