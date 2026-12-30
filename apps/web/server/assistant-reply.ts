import { type AssistantPostReply, type DomainError } from '@repo/contracts';

export function refusedReply({ code }: DomainError): { readonly outcome: 'signed_out' | 'failed' } {
  return { outcome: code === 'UNAUTHENTICATED' ? 'signed_out' : 'failed' };
}

type LeftAnEntry = Extract<AssistantPostReply, { outcome: 'posted' | 'already_posted' }>;

export function leavesAnEntry(reply: AssistantPostReply): reply is LeftAnEntry {
  return reply.outcome === 'posted' || reply.outcome === 'already_posted';
}
