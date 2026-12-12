import { type DomainError, type Result } from '@repo/contracts';
import { type Email } from '../domain/email';

export type Mailer = {
  readonly send: (email: Email) => Promise<Result<void, DomainError>>;
};
