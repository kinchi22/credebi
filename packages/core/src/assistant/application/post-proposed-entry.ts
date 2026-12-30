import {
  ok,
  type AssistantPostInput,
  type AssistantPostReply,
  type DomainError,
  type Result,
} from '@repo/contracts';
import { type AuthContext } from '../../auth/domain/auth-context';
import { type PostEntry } from '../../entries/application/post-entry';
import { createGetAssistantState, type GetAssistantStateDependencies } from './get-assistant-state';

export type PostProposedEntryDependencies = GetAssistantStateDependencies & {
  readonly postEntry: PostEntry;
};

export type PostProposedEntry = (
  auth: AuthContext,
  proposed: AssistantPostInput,
) => Promise<Result<AssistantPostReply, DomainError>>;

export function createPostProposedEntry({
  access,
  available,
  postEntry,
}: PostProposedEntryDependencies): PostProposedEntry {
  const getState = createGetAssistantState({ access, available });

  return async (auth, { day, title, memo, lines, requestKey }) => {
    const state = await getState(auth);
    if (!state.ok) {
      return state;
    }
    if (state.value !== 'conversation') {
      return ok({ outcome: state.value });
    }
    const posted = await postEntry(auth, { entryDate: day, title, memo, lines }, { requestKey });
    if (posted.ok) {
      return ok({ outcome: 'posted' });
    }
    if (posted.error.code === 'DEPENDENCY_UNAVAILABLE') {
      return posted;
    }
    return ok({ outcome: posted.error.code === 'CONFLICT' ? 'already_posted' : 'refused' });
  };
}
