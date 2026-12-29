import {
  ASSISTANT_LIMITS,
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
  type UserId,
} from '@repo/contracts';
import { type Account } from '../../accounts/domain/account';
import { type AccountRepository } from '../../accounts/ports/account-repository';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { offeredSince } from '../../entries/domain/offered-titles';
import { type EntryRepository } from '../../entries/ports/entry-repository';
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

function replyOf(text: string, proposals: readonly ProposedEntry[]): AssistantReply {
  const empty = text === '' && proposals.length === 0;
  const tooMuch = text.length > ASSISTANT_LIMITS.text || proposals.length > ASSISTANT_LIMITS.cards;
  return empty || tooMuch ? FAILED : { outcome: 'answered', text, proposals: [...proposals] };
}

const entriesOf = ({ content }: ModelAnswer): readonly ModelEntry[] =>
  content.flatMap((block) => (block.type === 'tool_use' ? block.input.entries : []));

export function createSendAssistantMessage({
  access,
  available,
  accounts,
  entries,
  model,
  newEntryId,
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

  const checked = (
    answer: ModelAnswer,
    { accountOf, chart }: Asked,
  ): Result<readonly ProposedEntry[], DomainError> => {
    const proposals: ProposedEntry[] = [];
    for (const entry of entriesOf(answer)) {
      const stamped = now();
      const proposed = proposedEntryOf(entry, accountOf, chart, {
        id: newEntryId(),
        createdAt: stamped,
        enteredAt: stamped,
      });
      if (!proposed.ok) {
        return proposed;
      }
      proposals.push(proposed.value);
    }
    return ok(proposals);
  };

  const answered = async (question: Asked): Promise<AssistantReply> => {
    const refused: RefusedAnswer[] = [];
    while (refused.length < MODEL_CALL_LIMIT) {
      const raw = await model.answer(question.request, refused);
      if (!raw.ok) {
        return FAILED;
      }
      const answer = modelAnswerSchema.safeParse(raw.value);
      if (!answer.success) {
        return FAILED;
      }
      const proposals = checked(answer.data, question);
      if (proposals.ok) {
        return replyOf(textOf(answer.data), proposals.value);
      }
      refused.push({ answer: answer.data, reason: proposals.error.message });
    }
    return FAILED;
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
