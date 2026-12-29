import { describe, expect, it } from 'vitest';
import { domainError, err, ok, type UserId } from '@repo/contracts';
import { SIGNED_OUT, type AuthContext } from '../../auth/domain/auth-context';
import { type AssistantAccess } from '../ports/assistant-access';
import { createGetAssistantState } from './get-assistant-state';

const ADA = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE = '01920000-0000-7000-8000-0000000000a2' as UserId;

const SIGNED_IN_ADA: AuthContext = { userId: ADA };

function accessFor(granted: Set<UserId>): AssistantAccess {
  return { isGranted: (userId) => Promise.resolve(ok(granted.has(userId))) };
}

const failingAccess: AssistantAccess = {
  isGranted: () => Promise.resolve(err(domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.'))),
};

describe('createGetAssistantState', () => {
  it('opens the conversation to a User with access', async () => {
    const getState = createGetAssistantState({ access: accessFor(new Set([ADA])), available: true });

    expect(await getState(SIGNED_IN_ADA)).toEqual(ok('conversation'));
  });

  it('answers no access to a User who has none, whoever else has it', async () => {
    const getState = createGetAssistantState({ access: accessFor(new Set([GRACE])), available: true });

    expect(await getState(SIGNED_IN_ADA)).toEqual(ok('no_access'));
  });

  it('follows access as it is granted and taken away, on the next request', async () => {
    const granted = new Set<UserId>();
    const getState = createGetAssistantState({ access: accessFor(granted), available: true });

    granted.add(ADA);
    expect(await getState(SIGNED_IN_ADA)).toEqual(ok('conversation'));

    granted.delete(ADA);
    expect(await getState(SIGNED_IN_ADA)).toEqual(ok('no_access'));
  });

  it('answers unavailable to every User when the Assistant is off, even one with access', async () => {
    const getState = createGetAssistantState({ access: accessFor(new Set([ADA])), available: false });

    expect(await getState(SIGNED_IN_ADA)).toEqual(ok('unavailable'));
  });

  it('answers unavailable without reading access, so a failing read cannot fail it', async () => {
    const getState = createGetAssistantState({ access: failingAccess, available: false });

    expect(await getState(SIGNED_IN_ADA)).toEqual(ok('unavailable'));
  });

  it('passes on the failure when access cannot be read', async () => {
    const getState = createGetAssistantState({ access: failingAccess, available: true });

    expect(await getState(SIGNED_IN_ADA)).toEqual(
      err(domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.')),
    );
  });

  it.each([true, false])('refuses a signed-out request when available is %s', async (available) => {
    const getState = createGetAssistantState({ access: accessFor(new Set([ADA])), available });

    const result = await getState(SIGNED_OUT);

    expect(result.ok ? result.value : result.error.code).toBe('UNAUTHENTICATED');
  });
});
