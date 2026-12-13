import { domainError, err, ok, type DomainError, type Result } from '@repo/contracts';
import { describeError } from '../../logging/domain/describe-error';
import { type Logger } from '../../logging/ports/logger';
import { type Email } from '../domain/email';
import { type Mailer } from '../ports/mailer';

export type ResendMailerOptions = {
  readonly apiKey: string;
  readonly from: string;
  readonly to: string;
  readonly logger: Logger;
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
};

const RESEND_URL = 'https://api.resend.com';
const TIMEOUT_MS = 10_000;
const UNDELIVERED = 'The message could not be delivered.';

export function createResendMailer({
  apiKey,
  from,
  to,
  logger,
  baseUrl = RESEND_URL,
  timeoutMs = TIMEOUT_MS,
}: ResendMailerOptions): Mailer {
  const failed = (error: unknown): Result<void, DomainError> => {
    logger.error(
      { event: 'message_to_the_owner.delivery_failed', error: describeError(error) },
      UNDELIVERED,
    );
    return err(domainError('DEPENDENCY_UNAVAILABLE', UNDELIVERED));
  };

  return {
    send: async (email: Email) => {
      try {
        const response = await fetch(`${baseUrl}/emails`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${apiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            from,
            to: [to],
            reply_to: email.replyTo,
            subject: email.subject,
            text: email.text,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (!response.ok) {
          return failed(
            new Error(`Resend answered ${String(response.status)}: ${await response.text()}`),
          );
        }
        return ok(undefined);
      } catch (error) {
        return failed(error);
      }
    },
  };
}
