import { domainError, err, ok, type DomainError, type Result } from '@repo/contracts';
import { requireUser, type AuthContext } from '../../auth/domain/auth-context';
import { type UserRepository } from '../../auth/ports/user-repository';
import { type SettingsRepository } from '../../settings/ports/settings-repository';
import { emailFrom } from '../domain/email';
import { parseMessage } from '../domain/message';
import { type Mailer } from '../ports/mailer';

export type SendMessageToTheOwnerDependencies = {
  readonly users: UserRepository;
  readonly settings: SettingsRepository;
  readonly mailer: Mailer;
};

export type SendMessageToTheOwner = (
  auth: AuthContext,
  message: string,
) => Promise<Result<void, DomainError>>;

export function createSendMessageToTheOwner({
  users,
  settings,
  mailer,
}: SendMessageToTheOwnerDependencies): SendMessageToTheOwner {
  return async (auth, written) => {
    const userId = requireUser(auth);
    if (!userId.ok) {
      return userId;
    }

    const message = parseMessage(written);
    if (!message.ok) {
      return message;
    }

    const user = await users.findById(userId.value);
    if (!user.ok) {
      return user;
    }
    if (user.value === undefined) {
      return err(domainError('NOT_FOUND', 'There is no such User.'));
    }

    const preferences = await settings.read(userId.value);
    if (!preferences.ok) {
      return preferences;
    }

    const sent = await mailer.send(
      emailFrom(
        {
          id: user.value.id,
          email: user.value.email,
          name: user.value.name,
          language: preferences.value.language,
        },
        message.value,
      ),
    );
    return sent.ok ? ok(undefined) : sent;
  };
}
