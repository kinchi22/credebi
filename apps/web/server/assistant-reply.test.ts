import { describe, expect, it } from 'vitest';
import { domainError } from '@repo/contracts';
import { leavesAnEntry, refusedPostReply, refusedReply } from './assistant-reply';

describe('what a User is told when a message is refused', () => {
  it('is to sign in again when the session has ended', () => {
    expect(refusedReply(domainError('UNAUTHENTICATED', 'no'))).toEqual({ outcome: 'signed_out' });
  });

  it.each(['DEPENDENCY_UNAVAILABLE', 'NOT_FOUND', 'INVALID_INPUT'] as const)('is that it failed for %s', (code) => {
    expect(refusedReply(domainError(code, 'no'))).toEqual({ outcome: 'failed' });
  });
});

describe('what a User is told when a post from a card does not go through', () => {
  it('is to sign in again when the session has ended', () => {
    expect(refusedPostReply(domainError('UNAUTHENTICATED', 'no'))).toEqual({ outcome: 'signed_out' });
  });

  it('is that it failed when the books cannot be reached', () => {
    expect(refusedPostReply(domainError('DEPENDENCY_UNAVAILABLE', 'no'))).toEqual({ outcome: 'failed' });
  });
});

describe('whether a post from a card leaves an Entry in the books', () => {
  it.each(['posted', 'already_posted'] as const)('it does when %s', (outcome) => {
    expect(leavesAnEntry({ outcome })).toBe(true);
  });

  it.each(['refused', 'failed', 'no_access', 'unavailable', 'signed_out'] as const)('it does not when %s', (outcome) => {
    expect(leavesAnEntry({ outcome })).toBe(false);
  });
});
