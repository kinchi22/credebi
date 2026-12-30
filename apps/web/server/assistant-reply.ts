import { type AssistantReply, type DomainError } from '@repo/contracts';

export function refusedReply({ code }: DomainError): AssistantReply {
  return { outcome: code === 'UNAUTHENTICATED' ? 'signed_out' : 'failed' };
}
