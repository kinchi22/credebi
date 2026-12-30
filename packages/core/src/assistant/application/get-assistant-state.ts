import { ok, type AssistantState, type DomainError, type Result } from '@repo/contracts';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { type AssistantAccess } from '../ports/assistant-access';

export type GetAssistantStateDependencies = {
  readonly access: AssistantAccess;
  readonly available: boolean;
};

export type GetAssistantState = (auth: AuthContext) => Promise<Result<AssistantState, DomainError>>;

export function createGetAssistantState({ access, available }: GetAssistantStateDependencies): GetAssistantState {
  return async (auth) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }
    if (!available) {
      return ok('unavailable');
    }

    const granted = await access.isGranted(userId.value);
    if (!granted.ok) {
      return granted;
    }
    return ok(granted.value ? 'conversation' : 'no_access');
  };
}
