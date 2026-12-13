import {
  domainError,
  err,
  ok,
  MESSAGE_MAX_LENGTH,
  type DomainError,
  type Result,
} from '@repo/contracts';
import { textLength } from '../../entries/domain/entry';

export function parseMessage(written: string): Result<string, DomainError> {
  const message = written.trim();
  if (message === '') {
    return err(domainError('INVALID_INPUT', 'A message needs at least one character once trimmed.'));
  }
  if (textLength(message) > MESSAGE_MAX_LENGTH) {
    return err(
      domainError(
        'MESSAGE_TOO_LONG',
        `A message can be at most ${String(MESSAGE_MAX_LENGTH)} characters once trimmed.`,
      ),
    );
  }
  return ok(message);
}
