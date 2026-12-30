import { type AssistantPostReply, type AssistantReply, type DomainError } from '@repo/contracts';

export function refusedReply({ code }: DomainError): AssistantReply {
  return { outcome: code === 'UNAUTHENTICATED' ? 'signed_out' : 'failed' };
}

export function refusedPostReply({ code }: DomainError): AssistantPostReply {
  return { outcome: code === 'UNAUTHENTICATED' ? 'signed_out' : 'failed' };
}

export function leavesAnEntry({ outcome }: AssistantPostReply): boolean {
  return outcome === 'posted' || outcome === 'already_posted';
}
