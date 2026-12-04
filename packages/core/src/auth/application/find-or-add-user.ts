import {
  ok,
  type AccountGroupId,
  type AccountId,
  type DomainError,
  type Language,
  type Result,
  type UserId,
} from '@repo/contracts';
import {
  dayOf,
  parseDay,
  startingChart,
  type StartingChartCopy,
} from '../../accounts/domain/account';
import { DEFAULT_SETTINGS } from '../../settings/domain/settings';
import { type SettingsRepository } from '../../settings/ports/settings-repository';
import { type SignInClaims } from '../domain/user';
import { type UserRepository } from '../ports/user-repository';

export type FindOrAddUserDependencies = {
  readonly users: UserRepository;
  readonly settings: Pick<SettingsRepository, 'read'>;
  readonly startingChartCopy: (language: Language) => StartingChartCopy;
  readonly newUserId: () => UserId;
  readonly newAccountId: () => AccountId;
  readonly newAccountGroupId: () => AccountGroupId;
  readonly now: () => Date;
};

export type UserRequest = {
  readonly language: Language;
  readonly accountsStartOn?: string | undefined;
};

export type FoundUser = {
  readonly userId: UserId;
  readonly language: Language;
  readonly created: boolean;
};

export type FindOrAddUser = (
  claims: SignInClaims,
  request: UserRequest,
) => Promise<Result<FoundUser, DomainError>>;

export function createFindOrAddUser(dependencies: FindOrAddUserDependencies): FindOrAddUser {
  const { users, newUserId, newAccountId, newAccountGroupId, startingChartCopy, now } = dependencies;

  const withStoredLanguage = async (userId: UserId): Promise<Result<FoundUser, DomainError>> => {
    const read = await dependencies.settings.read(userId);
    return read.ok ? ok({ userId, language: read.value.language, created: false }) : read;
  };

  return async ({ identity, profile }, { language, accountsStartOn }) => {
    const startsOn = accountsStartOn === undefined ? undefined : parseDay(accountsStartOn);
    if (startsOn !== undefined && !startsOn.ok) {
      return startsOn;
    }
    const found = await users.findByIdentity(identity);
    if (!found.ok) {
      return found;
    }
    if (found.value !== undefined) {
      const userId = found.value.id;
      const updated =
        identity.provider === 'test' ? ok(undefined) : await users.updateProfile(userId, profile);
      return updated.ok ? withStoredLanguage(userId) : updated;
    }

    const user = { id: newUserId(), ...profile, createdAt: now() };
    const chart = startingChart(
      startsOn === undefined ? dayOf(user.createdAt) : startsOn.value,
      startingChartCopy(language),
      { newAccountId, newAccountGroupId },
    );
    const added = await users.add(user, identity, chart, { ...DEFAULT_SETTINGS, language });
    if (added.ok) {
      return ok({ userId: user.id, language, created: true });
    }
    const raced = await users.findByIdentity(identity);
    if (!raced.ok) {
      return raced;
    }
    return raced.value === undefined ? added : withStoredLanguage(raced.value.id);
  };
}
