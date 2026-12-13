import { ok, type DomainError, type Result } from '@repo/contracts';
import { type Email } from '../domain/email';
import { type Mailer } from '../ports/mailer';

export type RecordingMailer = Mailer & {
  readonly sent: () => readonly Email[];
};

export function createRecordingMailer(): RecordingMailer {
  const sent: Email[] = [];
  return {
    send: (email: Email): Promise<Result<void, DomainError>> => {
      sent.push(email);
      return Promise.resolve(ok(undefined));
    },
    sent: () => sent,
  };
}
