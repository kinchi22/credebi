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
import { modelRequestOf, type AliasedRequest, type RefusedAnswer } from '../domain/model-request';
import { proposedEntryOf } from '../domain/proposed-entry';
import { type AssistantModel } from '../ports/assistant-model';
import { createGetAssistantState, type GetAssistantStateDependencies } from './get-assistant-state';

const MODEL_CALL_LIMIT = 4;

export type SendAssistantMessageDependencies = GetAssistantStateDependencies & {
  readonly accounts: AccountRepository;
  readonly entries: EntryRepository;
  readonly model: AssistantModel;
  readonly newEntryId: () => EntryId;
  readonly newSurfaceId: () => string;
  readonly now: () => Date;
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

const screensOf = ({ content }: ModelAnswer): readonly (readonly unknown[])[] =>
  content.flatMap((block) => (block.type === 'tool_use' && block.name === 'show_screen' ? [block.input.components] : []));

type Checked = {
  readonly proposals: readonly ProposedEntry[];
  readonly screen: readonly ScreenComponent[] | null;
};

function screenOf(answer: ModelAnswer, { accountOf, chart }: Asked): Result<Checked['screen'], DomainError> {
  const [components, ...others] = screensOf(answer);
  if (others.length > 0) {
    return err(domainError('INVALID_INPUT', 'Show one screen at a time.'));
  }
  return components === undefined ? ok(null) : generatedScreenOf(components, accountOf, chart);
}

function checkReplacements(entries: readonly ModelEntry[]): Result<void, DomainError> {
  const named = entries.flatMap(({ replaces }) => replaces ?? []);
  return new Set(named).size === named.length
    ? ok(undefined)
    : err(domainError('INVALID_INPUT', 'Only one new entry takes the place of a Proposed entry.'));
}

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

export function createSendAssistantMessage({
  access,
  available,
  accounts,
  entries,
  model,
  newEntryId,
  newSurfaceId,
  now,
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

  const answered = async (question: Asked): Promise<AssistantReply> => {
    const refused: RefusedAnswer[] = [];
    let refusal: DomainError['code'] | undefined;
    while (refused.length < MODEL_CALL_LIMIT) {
      const raw = await model.answer(question.request, refused);
      if (!raw.ok) {
        return FAILED;
      }
      const answer = modelAnswerSchema.safeParse(raw.value);
      if (!answer.success) {
        return FAILED;
      }
      const accepted = checked(answer.data, question);
      if (accepted.ok) {
        return replyOf(textOf(answer.data), accepted.value, newSurfaceId);
      }
      refusal = accepted.error.code;
      refused.push({ answer: answer.data, reason: accepted.error.message });
    }
    return givenUp(refusal);
  };

  return async (auth, conversation) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    const state = await getState(auth);
    if (!state.ok) {
      return state;
    }
    if (state.value !== 'conversation') {
      return ok({ outcome: state.value });
    }
    const question = await asked(userId.value, conversation);
    return question.ok ? ok(await answered(question.value)) : question;
  };
}
