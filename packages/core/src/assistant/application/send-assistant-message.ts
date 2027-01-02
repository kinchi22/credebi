import {
  ASSISTANT_CATALOG_ID,
  ASSISTANT_LIMITS,
  domainError,
  err,
  modelAnswerSchema,
  ok,
  type AssistantConversationInput,
  type AssistantReply,
  type DomainError,
  type EntryId,
  type ModelAnswer,
  type ModelEntry,
  type ProposedEntry,
  type Result,
  type ScreenComponent,
  type Surface,
  type UserId,
} from '@repo/contracts';
import { type Account } from '../../accounts/domain/account';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { offeredSince } from '../../entries/domain/offered-titles';
import { type EntryRepository } from '../../entries/ports/entry-repository';
import { generatedScreenOf } from '../domain/generated-screen';
import { modelRequestOf, type AliasedRequest, type RefusedAnswer, type RefusedTry } from '../domain/model-request';
import { checkReplacements, proposedEntryOf } from '../domain/proposed-entry';
import { type AssistantModel } from '../ports/assistant-model';
import { type AssistantUsage } from '../ports/assistant-usage';
import { createGetAssistantState, type GetAssistantStateDependencies } from './get-assistant-state';

const MODEL_CALL_LIMIT = 4;

const MESSAGE_TIME_LIMIT_MS = 60_000;

const MINUTE_MS = 60_000;

const DAY_MS = 24 * 60 * MINUTE_MS;

export type SendAssistantMessageDependencies = GetAssistantStateDependencies & {
  readonly accounts: Pick<AccountRepository, 'readChart'>;
  readonly entries: Pick<EntryRepository, 'titledEntries'>;
  readonly model: AssistantModel;
  readonly usage: AssistantUsage;
  readonly newEntryId: () => EntryId;
  readonly newSurfaceId: () => string;
  readonly now: () => Date;
  readonly onRefused?: (tried: RefusedTry) => void;
};

export type SendAssistantMessage = (
  auth: AuthContext,
  conversation: AssistantConversationInput,
) => Promise<Result<AssistantReply, DomainError>>;

type Asked = AliasedRequest & { readonly chart: readonly Account[] };

const FAILED: AssistantReply = { outcome: 'failed' };

const textOf = ({ content }: ModelAnswer): string =>
  content
    .flatMap((block) => (block.type === 'text' ? [block.text] : []))
    .join('\n')
    .trim();

const entriesOf = ({ content }: ModelAnswer): readonly ModelEntry[] =>
  content.flatMap((block) => (block.type === 'tool_use' && block.name === 'propose_entries' ? block.input.entries : []));

export const screensOf = ({ content }: ModelAnswer): readonly (readonly unknown[])[] =>
  content.flatMap((block) => (block.type === 'tool_use' && block.name === 'show_screen' ? [block.input.components] : []));

type Checked = {
  readonly proposals: readonly ProposedEntry[];
  readonly screen: readonly ScreenComponent[] | null;
};

export function screenOf(
  answer: ModelAnswer,
  { accountOf, chart }: Pick<Asked, 'accountOf' | 'chart'>,
): Result<Checked['screen'], DomainError> {
  const [components, ...others] = screensOf(answer);
  if (others.length > 0) {
    return err(domainError('INVALID_INPUT', 'Show one screen at a time.'));
  }
  return components === undefined ? ok(null) : generatedScreenOf(components, accountOf, chart);
}

const unreadable = (issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[]): string =>
  issues.map(({ path, message }) => `${path.map(String).join('.')}: ${message}`).join('; ');

const tooLarge = (reason: string) => err(domainError('LIMIT_REACHED', reason));

function checkSize(text: string, entries: readonly ModelEntry[]): Result<void, DomainError> {
  if (text.length > ASSISTANT_LIMITS.text) {
    return tooLarge(`An answer holds at most ${String(ASSISTANT_LIMITS.text)} characters.`);
  }
  if (entries.length > ASSISTANT_LIMITS.entries) {
    return tooLarge(
      `At most ${String(ASSISTANT_LIMITS.entries)} entries are proposed at once. Propose fewer and tell the User to ask for the rest in another message.`,
    );
  }
  return entries.some((entry) => entry.lines.length > ASSISTANT_LIMITS.lines)
    ? tooLarge(
        `A proposed entry holds at most ${String(ASSISTANT_LIMITS.lines)} lines. Do not propose it, and tell the User to record it in Entries.`,
      )
    : ok(undefined);
}

const surfaceOf = (components: Checked['screen'], newSurfaceId: () => string): Surface | null =>
  components === null
    ? null
    : {
        version: '1.0',
        createSurface: { surfaceId: newSurfaceId(), catalogId: ASSISTANT_CATALOG_ID, components: [...components] },
      };

function replyOf(text: string, { proposals, screen }: Checked, newSurfaceId: () => string): AssistantReply {
  if (text === '' && proposals.length === 0 && screen === null) {
    return FAILED;
  }
  return {
    outcome: 'answered',
    text,
    proposals: [...proposals],
    screen: surfaceOf(screen, newSurfaceId),
  };
}

const givenUp = (refusal: DomainError['code'] | undefined): AssistantReply =>
  refusal === 'LIMIT_REACHED' ? { outcome: 'too_large' } : FAILED;

function overLimit({ turns }: AssistantConversationInput): AssistantReply | undefined {
  const said = turns.flatMap((turn) => (turn.kind === 'said' ? [turn.text] : []));
  if (said.some((text) => text.length > ASSISTANT_LIMITS.message)) {
    return { outcome: 'message_too_long' };
  }
  return said.length > ASSISTANT_LIMITS.messages ? { outcome: 'conversation_full' } : undefined;
}

const nextWholeMinute = (time: number): string =>
  new Date(Math.ceil(time / MINUTE_MS) * MINUTE_MS).toISOString();

async function withinTimeLimit<T>(work: (signal: AbortSignal) => Promise<T>, late: T): Promise<T> {
  const deadline = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<T>((resolve) => {
    timer = setTimeout(() => {
      deadline.abort();
      resolve(late);
    }, MESSAGE_TIME_LIMIT_MS);
  });
  try {
    return await Promise.race([work(deadline.signal), expired]);
  } finally {
    clearTimeout(timer);
  }
}

export function createSendAssistantMessage({
  access,
  available,
  accounts,
  entries,
  model,
  usage,
  newEntryId,
  newSurfaceId,
  now,
  onRefused = () => undefined,
}: SendAssistantMessageDependencies): SendAssistantMessage {
  const getState = createGetAssistantState({ access, available });

  const asked = async (
    userId: UserId,
    conversation: AssistantConversationInput,
  ): Promise<Result<Asked, DomainError>> => {
    const chart = await accounts.readChart(userId);
    if (!chart.ok) {
      return chart;
    }
    const titled = await entries.titledEntries(userId, offeredSince(now()));
    if (!titled.ok) {
      return titled;
    }
    return ok({
      ...modelRequestOf(conversation, chart.value.accounts, titled.value),
      chart: chart.value.accounts,
    });
  };

  const checked = (answer: ModelAnswer, question: Asked): Result<Checked, DomainError> => {
    const { chart } = question;
    const entries = entriesOf(answer);
    const sized = checkSize(textOf(answer), entries);
    if (!sized.ok) {
      return sized;
    }
    const replacing = checkReplacements(entries);
    if (!replacing.ok) {
      return replacing;
    }
    const proposals: ProposedEntry[] = [];
    for (const entry of entries) {
      const stamped = now();
      const proposed = proposedEntryOf(entry, question, chart, {
        id: newEntryId(),
        createdAt: stamped,
        enteredAt: stamped,
      });
      if (!proposed.ok) {
        return proposed;
      }
      proposals.push(proposed.value);
    }
    const screen = screenOf(answer, question);
    return screen.ok ? ok({ proposals, screen: screen.value }) : screen;
  };

  const answered = async (question: Asked, signal: AbortSignal): Promise<AssistantReply> => {
    const refused: RefusedAnswer[] = [];
    let refusal: DomainError['code'] | undefined;
    while (refused.length < MODEL_CALL_LIMIT && !signal.aborted) {
      const raw = await model.answer(question.request, refused, signal);
      if (!raw.ok) {
        return FAILED;
      }
      const answer = modelAnswerSchema.safeParse(raw.value);
      if (!answer.success) {
        onRefused({ answer: raw.value, reason: unreadable(answer.error.issues) });
        return FAILED;
      }
      const accepted = checked(answer.data, question);
      if (accepted.ok) {
        return replyOf(textOf(answer.data), accepted.value, newSurfaceId);
      }
      refusal = accepted.error.code;
      refused.push({ answer: answer.data, reason: accepted.error.message });
      onRefused({ answer: answer.data, reason: accepted.error.message });
    }
    return givenUp(refusal);
  };

  const answeredIfCounted = async (
    userId: UserId,
    question: Asked,
    signal: AbortSignal,
  ): Promise<Result<AssistantReply, DomainError>> => {
    if (signal.aborted) {
      return ok(FAILED);
    }
    const sentAt = now();
    const counted = await usage.countMessage(userId, {
      sentAt,
      since: new Date(sentAt.getTime() - DAY_MS),
      limit: ASSISTANT_LIMITS.dailyMessages,
    });
    if (!counted.ok) {
      return counted;
    }
    switch (counted.value.kind) {
      case 'no_access':
        return ok({ outcome: 'no_access' });
      case 'full':
        return ok({
          outcome: 'daily_limit',
          resumesAt: nextWholeMinute(counted.value.blockingSentAt.getTime() + DAY_MS),
        });
      case 'counted':
        return ok(await answered(question, signal));
    }
  };

  const replied = async (
    auth: AuthContext,
    userId: UserId,
    conversation: AssistantConversationInput,
    signal: AbortSignal,
  ): Promise<Result<AssistantReply, DomainError>> => {
    const state = await getState(auth);
    if (!state.ok) {
      return state;
    }
    if (state.value !== 'conversation') {
      return ok({ outcome: state.value });
    }
    const over = overLimit(conversation);
    if (over !== undefined) {
      return ok(over);
    }
    const question = await asked(userId, conversation);
    return question.ok ? answeredIfCounted(userId, question.value, signal) : question;
  };

  return async (auth, conversation) => {
    const userId = requireUser(auth);
    return userId.ok
      ? withinTimeLimit((signal) => replied(auth, userId.value, conversation, signal), ok(FAILED))
      : userId;
  };
}
