import { describe, expect, it } from 'vitest';
import { domainError } from '@repo/contracts';
import { refusedReply } from './assistant-reply';

describe('what a User is told when a message is refused', () => {
  it('is to sign in again when the session has ended', () => {
    expect(refusedReply(domainError('UNAUTHENTICATED', 'no'))).toEqual({ outcome: 'signed_out' });
  });

  it.each(['DEPENDENCY_UNAVAILABLE', 'NOT_FOUND', 'INVALID_INPUT'] as const)('is that it failed for %s', (code) => {
    expect(refusedReply(domainError(code, 'no'))).toEqual({ outcome: 'failed' });
  });
});
