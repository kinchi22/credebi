'use client';

import { ASSISTANT_LIMITS, type AssistantConversationInput, type AssistantReply, type ProposedEntry } from '@repo/contracts';
import { ArrowUpIcon, ComposeIcon, PANEL } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type SubmitEvent } from 'react';
import { flushSync } from 'react-dom';
import still from '../app/images/credi-welcome-static.png';
import animation from '../app/images/credi-welcome.webp';
import {
  NEW_CONVERSATION,
  afterReply,
  cardEditingOf,
  edited,
  holdsUnposted,
  isAnswered,
  keepingCards,
  openProposals,
  resumption,
  settled,
  submissionOf,
  withoutOne,
  type CardEditing,
  type EditProblem,
  type Item,
  type Posting,
  type Refused,
} from './assistant-turns';
import { TitleAction } from './assistant-frame';
import { CardEditDialog, type CardBooks, type LoadCardBooksAction } from './card-edit-dialog';
import { duringComposition } from './composition';
import { BUTTON, CHOICE_BUTTON, COMPOSER, COMPOSER_FIELD, PRIMARY_ICON_BUTTON, TEXT_BUTTON } from './control-classes';
import { CrediAtWork, FetchedCrediPicture } from './credi-at-work';
import { GeneratedScreen } from './generated-screen';
import { GuardedLink } from './guarded-link';
import { HeldUntilHydrated } from './held-until-hydrated';
import { Illustration } from './illustration';
import { useLeaveGuard, useUnsavedInput, type UnsavedInput } from './leave-guard';
import { localDayOf } from './local-day';
import { NoAccessNotice } from './no-access-notice';
import { ProposedEntryCard, type PostProposedEntryAction } from './proposed-entry-card';
import { DANGER_TEXT, LINK, MUTED_TEXT } from './text-classes';
import { useOffScreenProposals, type OffScreenProposals } from './use-off-screen-proposals';
import { type OpenableDialog } from './use-modal-dialog';
import { useScrollToEnd } from './use-scroll-to-end';

const EXAMPLES = ['lunch', 'salary', 'card'] as const;

const UNPOSTED_PROPOSALS: UnsavedInput = { kind: 'proposal', dirty: () => true, holdsTraversals: true };

export type SendToAssistantAction = (conversation: AssistantConversationInput) => Promise<AssistantReply>;

function Welcome({ onChoose }: { readonly onChoose: (sentence: string) => void }): ReactNode {
  const t = useTranslations('assistantPage');
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center-safe gap-4 text-center">
      <Illustration still={still} animation={animation} className="h-57 min-h-0 w-60 max-w-full object-contain" />
      <p className={MUTED_TEXT}>{t('introduction')}</p>
      <ul aria-label={t('examplesLabel')} className="flex flex-wrap justify-center gap-2">
        {EXAMPLES.map((example) => (
          <li key={example}>
            <button
              type="button"
              className={CHOICE_BUTTON}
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
  readonly editing: CardEditing;
  readonly onEdit: (card: { readonly key: number; readonly requestKey: string }, opener: HTMLElement) => void;
  readonly post: PostProposedEntryAction;
  readonly onSettled: (card: { readonly key: number; readonly requestKey: string }, posting: Posting) => void;
  readonly answered: boolean;
  readonly onChoose: (accountName: string) => void;
};

function ConversationItem({ item, editing, onEdit, post, onSettled, answered, onChoose }: ConversationItemProps): ReactNode {
  if (item.kind === 'shown') {
    return <GeneratedScreen components={item.components} answered={answered} onChoose={onChoose} />;
  }
  if (item.kind === 'proposed') {
    return (
      <ProposedEntryCard
        entry={item.entry}
        posting={item.posting}
        editing={editing}
        onEdit={(opener) => {
          onEdit({ key: item.key, requestKey: item.entry.requestKey }, opener);
        }}
        post={post}
        onSettled={(posting) => {
          onSettled({ key: item.key, requestKey: item.entry.requestKey }, posting);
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

function Disclosure({ summaryId }: { readonly summaryId: string }): ReactNode {
  const t = useTranslations('assistantPage');
  const [open, setOpen] = useState(false);
  const wholeId = useId();
  return (
    <div className="flex flex-col gap-1">
      <p className={MUTED_TEXT}>
        <span id={summaryId}>{t('disclosureSummary')}</span>{' '}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={wholeId}
          className={LINK}
          onClick={() => {
            setOpen((current) => !current);
          }}
        >
          {t('learnMore')}
        </button>
      </p>
      <p id={wholeId} hidden={!open} className={MUTED_TEXT}>
        {t.rich('disclosure', {
          privacy: (chunks) => (
            <GuardedLink href="/privacy" className={LINK}>
              {chunks}
            </GuardedLink>
          ),
        })}
      </p>
    </div>
  );
}

function useAwaitedPosts(post: PostProposedEntryAction) {
  const [posting, setPosting] = useState<readonly string[]>([]);

  const awaited: PostProposedEntryAction = async (proposed) => {
    setPosting((current) => [...current, proposed.requestKey]);
    try {
      return await post(proposed);
    } finally {
      setPosting((current) => withoutOne(current, proposed.requestKey));
    }
  };

  return { posting, post: awaited };
}

function useCardEditor(loadBooks: LoadCardBooksAction) {
  const [editor, setEditor] = useState<{ readonly key: number; readonly books: CardBooks }>();
  const [openingKey, setOpeningKey] = useState<number>();
  const [problem, setProblem] = useState<EditProblem>();
  const dialog = useRef<OpenableDialog>(null);

  const open = async ({ key, requestKey }: { readonly key: number; readonly requestKey: string }, opener: HTMLElement): Promise<void> => {
    setOpeningKey(key);
    setProblem(undefined);
    const reply = await loadBooks().catch(() => ({ outcome: 'failed' as const }));
    setOpeningKey(undefined);
    if (reply.outcome !== 'read') {
      setProblem({ key, requestKey, outcome: reply.outcome });
      return;
    }
    flushSync(() => {
      setEditor({ key, books: reply.books });
    });
    dialog.current?.open(opener);
  };

  const editingOf = (
    item: Item,
    awaited: { readonly answering: boolean; readonly posting: readonly string[] },
  ): CardEditing => cardEditingOf(item, { ...awaited, opening: openingKey !== undefined, problem });

  return { editor, dialog, open, opening: openingKey !== undefined, editingOf };
}

function useConversation(send: SendToAssistantAction, draft: () => string, giveBack: (text: string) => void) {
  const [conversation, setConversation] = useState(NEW_CONVERSATION);
  const [pending, setPending] = useState(false);

  const answer = async (text: string, input: AssistantConversationInput): Promise<void> => {
    setPending(true);
    const reply = await send(input).catch((): AssistantReply => ({ outcome: 'failed' }));
    setPending(false);
    const after = afterReply(conversation, text, reply, draft() !== '');
    setConversation((current) => keepingCards(after.conversation, current.items));
    if (after.returned !== null) {
      giveBack(after.returned);
    }
  };

  const say = (text: string): boolean => {
    const { input, update } = submissionOf(conversation, text, localDayOf(new Date()));
    setConversation(update);
    if (input === null) return false;
    void answer(text, input);
    return true;
  };

  const clear = (): void => {
    setConversation(NEW_CONVERSATION);
  };

  const settle = (card: { readonly key: number; readonly requestKey: string }, posting: Posting): void => {
    setConversation((current) => ({ ...current, items: settled(current.items, card, posting) }));
  };

  const edit = (key: number, entry: ProposedEntry): void => {
    setConversation((current) => ({ ...current, items: edited(current.items, key, entry) }));
  };

  return { ...conversation, pending, say, clear, settle, edit };
}

type AssistantConversationProps = {
  readonly loadBooks: LoadCardBooksAction;
  readonly send: SendToAssistantAction;
  readonly post: PostProposedEntryAction;
};

export function AssistantConversation({ loadBooks, send, post }: AssistantConversationProps): ReactNode {
  const t = useTranslations('assistantPage');
  const discardCopy = useTranslations('discardChanges');
  const [message, setMessage] = useState('');
  const [fieldFocused, setFieldFocused] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const { items, problem, retry, pending, say, clear, settle, edit } = useConversation(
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
  const { editor, dialog: editorDialog, open: openEditor, opening, editingOf } = useCardEditor(loadBooks);
  const editing = items.find((item) => item.key === editor?.key);
  const waiting = pending || opening;
  const blank = message.trim() === '';
  const speak = (text: string): boolean => !opening && say(text);
  const awaitedPosts = useAwaitedPosts(post);

  const startOver = (): void => {
    clear();
    field.current?.focus();
  };

  const askToStartOver = (button: HTMLElement): void => {
    if (waiting) return;
    if (unposted) {
      guard.ask(() => button, discardCopy('proposal'), startOver);
      return;
    }
    startOver();
  };

  const submit = (): void => {
    if (waiting || blank) return;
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
        <TitleAction>
          <button
            type="button"
            aria-disabled={waiting}
            className={`${TEXT_BUTTON} whitespace-nowrap aria-disabled:opacity-50`}
            onClick={(event) => {
              askToStartOver(event.currentTarget);
            }}
          >
            <ComposeIcon />
            {t('newConversation')}
          </button>
        </TitleAction>
      )}
      <div className="relative min-h-16 flex-1">
        <div ref={region} onScroll={onScroll} className="absolute -inset-1 flex flex-col gap-3 overflow-y-auto p-1">
          {items.length === 0 ? (
            <Welcome
              onChoose={(sentence) => {
                setMessage(sentence);
                field.current?.focus();
              }}
            />
          ) : null}
          <div role="log" aria-label={t('conversationLabel')} className="flex flex-col gap-3 empty:-mt-3">
            {items.map((item) => (
              <ConversationItem
                key={item.key}
                item={item}
                editing={editingOf(item, { answering: pending, posting: awaitedPosts.posting })}
                onEdit={(card, opener) => {
                  void openEditor(card, opener);
                }}
                post={awaitedPosts.post}
                onSettled={settle}
                answered={opening || isAnswered(items, item.key)}
                onChoose={(accountName) => {
                  speak(accountName);
                }}
              />
            ))}
          </div>
          {pending ? <CrediAtWork /> : null}
          {problem === null ? null : <ProblemNotice problem={problem} />}
          {retry === null ? null : (
            <button
              type="button"
              aria-disabled={opening}
              className={`${BUTTON} shrink-0 self-start`}
              onClick={() => {
                field.current?.focus();
                speak(retry);
              }}
            >
              {t('tryAgain')}
            </button>
          )}
        </div>
      </div>
      {editor !== undefined && editing?.kind === 'proposed' ? (
        <CardEditDialog
          ref={editorDialog}
          card={editing.entry}
          {...editor.books}
          onSave={(saved) => {
            edit(editing.key, saved);
          }}
        />
      ) : null}
      <OffScreenStrip {...offScreen} />
      {fieldFocused ? <FetchedCrediPicture /> : null}
      <div className="flex flex-col gap-1">
        <div className="relative">
          <HeldUntilHydrated>
            <form
              onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
                event.preventDefault();
                submit();
              }}
              className={COMPOSER}
            >
              <label className="min-w-0 flex-1">
                <span className="sr-only">{t('messageLabel')}</span>
                <textarea
                  ref={field}
                  rows={1}
                  value={message}
                  placeholder={t('placeholder')}
                  aria-describedby={disclosureId}
                  onChange={(event) => {
                    setMessage(event.currentTarget.value);
                  }}
                  onKeyDown={sendOnEnter}
                  onFocus={() => {
                    setFieldFocused(true);
                  }}
                  className={COMPOSER_FIELD}
                />
              </label>
              <button
                type="submit"
                aria-label={t('send')}
                aria-disabled={waiting || blank}
                className={PRIMARY_ICON_BUTTON}
              >
                <ArrowUpIcon />
              </button>
            </form>
          </HeldUntilHydrated>
        </div>
        <Disclosure summaryId={disclosureId} />
      </div>
    </div>
  );
}
