'use client';

import { CheckIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { type AssistantPostInput, type AssistantPostReply, type ProposedEntry } from '@repo/contracts';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { leavesAnEntry } from '../server/assistant-reply';
import { SIGNED_IN_HOME } from '../server/return-path';
import { formatAmount } from './amount';
import { type Posting } from './assistant-turns';
import { totalOf } from './card-edit';
import { BUTTON, PRIMARY_BUTTON } from './control-classes';
import { GuardedLink } from './guarded-link';
import { NoAccessNotice } from './no-access-notice';
import { SIDE_TONE } from './side-classes';
import { DANGER_TEXT, LINK } from './text-classes';

export type PostProposedEntryAction = (proposed: AssistantPostInput) => Promise<AssistantPostReply>;

type Problem = Exclude<AssistantPostReply['outcome'], 'posted' | 'already_posted'>;

const CARD = 'flex scroll-m-1 rounded-panel focus:outline-2 focus:outline-offset-2 focus:outline-text';

const BOXED = 'flex-col gap-2 border p-3';

const CARD_LOOK: Readonly<Record<Posting, string>> = {
  open: `${BOXED} border-dashed border-border-control`,
  already_posted: `${BOXED} border-dashed border-border-control`,
  posted: `${BOXED} border-solid border-accent-text bg-surface`,
  replaced: 'flex-wrap items-baseline gap-x-3 text-text-muted',
};

const PROBLEM_COPY = {
  refused: 'postRefused',
  failed: 'postFailed',
  signed_out: 'postSignedOut',
  unavailable: 'unavailable',
} as const;

const inputOf = ({ day, title, memo, lines, requestKey }: ProposedEntry): AssistantPostInput => ({
  day,
  title,
  memo,
  lines: lines.map(({ account, side, amount }) => ({ account, side, amount })),
  requestKey,
});

type CardPosting = {
  readonly card: RefObject<HTMLElement | null>;
  readonly problem: Problem | null;
  readonly pending: boolean;
  readonly submit: () => Promise<void>;
};

function usePost(
  entry: ProposedEntry,
  post: PostProposedEntryAction,
  onSettled: (posting: Posting) => void,
): CardPosting {
  const card = useRef<HTMLElement>(null);
  const inFlight = useRef(false);
  const [refusal, setRefusal] = useState<{ readonly entry: ProposedEntry; readonly problem: Problem }>();
  const problem = refusal?.entry === entry ? refusal.problem : null;
  const [pending, setPending] = useState(false);

  const keepFocus = (): void => {
    const focused = document.activeElement;
    if (focused === document.body || card.current?.contains(focused) === true) {
      card.current?.focus({ preventScroll: true });
    }
  };

  const submit = async (): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setRefusal(undefined);
    const reply = await post(inputOf(entry)).catch((): AssistantPostReply => ({ outcome: 'failed' }));
    inFlight.current = false;
    setPending(false);
    if (leavesAnEntry(reply)) {
      keepFocus();
      onSettled(reply.outcome);
    } else {
      setRefusal({ entry, problem: reply.outcome });
    }
  };

  return { card, problem, pending, submit };
}

function PostingLabel({ posting, id }: { readonly posting: Exclude<Posting, 'replaced'>; readonly id: string }): ReactNode {
  const t = useTranslations('assistantPage');
  const look = `font-semibold ${typeClasses['body-sm']}`;
  if (posting === 'posted') {
    return (
      <p id={id} className={`flex items-center gap-1 text-accent-text ${look}`}>
        <CheckIcon />
        {t('posted')}
      </p>
    );
  }
  return (
    <p id={id} className={`text-text-muted ${look}`}>
      {t(posting === 'open' ? 'proposed' : 'alreadyPosted')}
    </p>
  );
}

function PostProblem({ problem }: { readonly problem: Problem }): ReactNode {
  const t = useTranslations('assistantPage');
  if (problem === 'no_access') {
    return <NoAccessNotice />;
  }
  return (
    <p role="alert" className={DANGER_TEXT}>
      {t(PROBLEM_COPY[problem])}
    </p>
  );
}

type FootProps = {
  readonly posting: Posting;
  readonly pending: boolean;
  readonly editWaits: boolean;
  readonly onEdit: (opener: HTMLElement) => void;
  readonly onPost: () => void;
};

function Foot({ posting, pending, editWaits, onEdit, onPost }: FootProps): ReactNode {
  const t = useTranslations('assistantPage');
  if (posting !== 'open') {
    return (
      <p className={`text-right ${typeClasses['body-sm']}`}>
        <GuardedLink href={SIGNED_IN_HOME} className={LINK}>
          {t('viewEntries')}
        </GuardedLink>
      </p>
    );
  }
  return (
    <div className="flex justify-end gap-2">
      <button
        type="button"
        aria-disabled={editWaits}
        onClick={(event) => {
          if (!editWaits) onEdit(event.currentTarget);
        }}
        className={`${BUTTON} aria-disabled:opacity-50`}
      >
        {t('edit')}
      </button>
      <button type="button" data-post aria-disabled={pending} onClick={onPost} className={`${PRIMARY_BUTTON} aria-disabled:opacity-50`}>
        {t('post')}
      </button>
    </div>
  );
}

function ReplacedLine({ entry, titleId, labelId }: { readonly entry: ProposedEntry; readonly titleId: string; readonly labelId: string }): ReactNode {
  const t = useTranslations('assistantPage');
  return (
    <>
      <s className={`flex min-w-0 flex-wrap gap-x-3 ${typeClasses['body-sm']}`}>
        {entry.title === '' ? null : (
          <span id={titleId} className="wrap-anywhere">
            {entry.title}
          </span>
        )}{' '}
        <span className={typeClasses.figure}>{formatAmount(totalOf(entry.lines))}</span>
      </s>{' '}
      <p id={labelId} className={typeClasses['body-sm']}>
        {t('replaced')}
      </p>
    </>
  );
}

function CardBody({ entry }: { readonly entry: ProposedEntry }): ReactNode {
  const t = useTranslations();
  return (
    <ul className={`flex flex-col gap-1 border-y border-border py-2 ${typeClasses['body-sm']}`}>
      {entry.lines.map((line, index) => (
        <li key={index} className="flex items-baseline gap-x-3">
          <span className={`shrink-0 font-medium ${SIDE_TONE[line.side].text}`}>{t(`sides.${line.side}`)}</span>{' '}
          <span className="min-w-0 grow wrap-anywhere">{line.accountName}</span>{' '}
          <span className={`shrink-0 font-medium ${typeClasses.figure}`}>{formatAmount(line.amount)}</span>
        </li>
      ))}
    </ul>
  );
}

function CardHead({ entry, titleId }: { readonly entry: ProposedEntry; readonly titleId: string }): ReactNode {
  return (
    <p className={`flex flex-wrap items-baseline gap-x-3 ${typeClasses['body-sm']}`}>
      <time dateTime={entry.day} className={`${typeClasses.date} text-text-muted`}>
        {entry.day}
      </time>{' '}
      {entry.title === '' ? null : (
        <>
          <span id={titleId} className="font-semibold wrap-anywhere">
            {entry.title}
          </span>{' '}
        </>
      )}
      <span className="min-w-0 wrap-anywhere text-text-muted">{entry.memo}</span>
    </p>
  );
}

export type CardEditing = {
  readonly answering: boolean;
  readonly opening: boolean;
  readonly problem: 'failed' | 'signed_out' | null;
};

const EDIT_PROBLEM_COPY = { failed: 'editFailed', signed_out: 'editSignedOut' } as const;

function EditProblem({ problem }: { readonly problem: CardEditing['problem'] }): ReactNode {
  const t = useTranslations('assistantPage');
  if (problem === null) return null;
  return (
    <p role="alert" className={DANGER_TEXT}>
      {t(EDIT_PROBLEM_COPY[problem])}
    </p>
  );
}

type ProposedEntryCardProps = {
  readonly editing: CardEditing;
  readonly entry: ProposedEntry;
  readonly posting: Posting;
  readonly onEdit: (opener: HTMLElement) => void;
  readonly post: PostProposedEntryAction;
  readonly onSettled: (posting: Posting) => void;
};

export function ProposedEntryCard({ entry, posting, editing, onEdit, post, onSettled }: ProposedEntryCardProps): ReactNode {
  const labelId = useId();
  const titleId = useId();
  const { card, problem, pending, submit } = usePost(entry, post, onSettled);
  const busy = pending || editing.opening;

  return (
    <article
      ref={card}
      tabIndex={-1}
      aria-labelledby={entry.title === '' ? labelId : titleId}
      className={`${CARD} ${CARD_LOOK[posting]}`}
    >
      {posting === 'replaced' ? (
        <ReplacedLine entry={entry} titleId={titleId} labelId={labelId} />
      ) : (
        <>
          <PostingLabel posting={posting} id={labelId} />
          <CardHead entry={entry} titleId={titleId} />
          <CardBody entry={entry} />
          {problem === null ? null : <PostProblem problem={problem} />}
          <EditProblem problem={editing.problem} />
          <Foot
            posting={posting}
            pending={busy}
            editWaits={busy || editing.answering}
            onEdit={onEdit}
            onPost={() => {
              if (!editing.opening) void submit();
            }}
          />
        </>
      )}
    </article>
  );
}
