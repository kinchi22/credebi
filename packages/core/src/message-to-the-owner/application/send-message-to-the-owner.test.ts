import { describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  isErr,
  isOk,
  ok,
  type DomainError,
  type Language,
  type UserId,
} from '@repo/contracts';
import { SIGNED_OUT } from '../../auth/domain/auth-context';
import { type User } from '../../auth/domain/user';
import { type UserRepository } from '../../auth/ports/user-repository';
import { DEFAULT_SETTINGS } from '../../settings/domain/settings';
import { type SettingsRepository } from '../../settings/ports/settings-repository';
import { type Email } from '../domain/email';
import { type Mailer } from '../ports/mailer';
import { createSendMessageToTheOwner } from './send-message-to-the-owner';

const ADA_ID = '01920000-0000-7000-8000-0000000000a1' as UserId;
const ADA = { userId: ADA_ID };

const adaWith = (overrides: Partial<User> = {}): User => ({
  id: ADA_ID,
  email: 'ada@example.com',
  name: 'Ada Lovelace',
  createdAt: new Date('2026-12-01T00:00:00.000Z'),
  ...overrides,
});

const usersOf = (stored: User | undefined): UserRepository => ({
  findById: () => Promise.resolve(ok(stored)),
  findByIdentity: () => Promise.resolve(ok(undefined)),
  add: () => Promise.resolve(ok(undefined)),
  updateProfile: () => Promise.resolve(ok(undefined)),
  remove: () => Promise.resolve(ok(undefined)),
});

const settingsIn = (language: Language): SettingsRepository => ({
  read: () => Promise.resolve(ok({ ...DEFAULT_SETTINGS, language })),
  saveEntryFormMode: () => Promise.resolve(ok(undefined)),
  saveLanguage: () => Promise.resolve(ok(undefined)),
});

const recordingMailer = (): Mailer & { sent: () => Email[] } => {
  const sent: Email[] = [];
  return {
    send: (email) => {
      sent.push(email);
      return Promise.resolve(ok(undefined));
    },
    sent: () => sent,
  };
};

const setup = (
  options: { user?: User | undefined; language?: Language; mailer?: Mailer } = {},
) => {
  const recording = recordingMailer();
  const send = createSendMessageToTheOwner({
    users: usersOf('user' in options ? options.user : adaWith()),
    settings: settingsIn(options.language ?? 'en'),
    mailer: options.mailer ?? recording,
  });
  return { send, recording };
};

describe('createSendMessageToTheOwner', () => {
  it('hands the Mailer an email that replies to the User and names them', async () => {
    const { send, recording } = setup();

    const result = await send(ADA, 'How do I close a month?');

    expect(isOk(result)).toBe(true);
    expect(recording.sent()).toHaveLength(1);
    const [email] = recording.sent();
    expect(email?.replyTo).toBe('ada@example.com');
    expect(email?.subject).toContain('Ada Lovelace');
  });

  it('names the User by email when they have no name', async () => {
    const { send, recording } = setup({ user: adaWith({ name: null }) });

    await send(ADA, 'Hello');

    expect(recording.sent()[0]?.subject).toContain('ada@example.com');
  });

  it('collapses the spaces inside a name and trims it', async () => {
    const { send, recording } = setup({ user: adaWith({ name: '  Ada   \n Lovelace  ' }) });

    await send(ADA, 'Hello');

    expect(recording.sent()[0]?.subject).toBe('Message from Ada Lovelace');
  });

  it('falls back to the email when the name is only spaces', async () => {
    const { send, recording } = setup({ user: adaWith({ name: '   ' }) });

    await send(ADA, 'Hello');

    expect(recording.sent()[0]?.subject).toBe('Message from ada@example.com');
  });

  it('keeps a name made of line breaks out of the subject', async () => {
    const { send, recording } = setup({ user: adaWith({ name: 'Ada\r\nBcc: x@example.com' }) });

    await send(ADA, 'Hello');

    expect(recording.sent()[0]?.subject).not.toMatch(/[\r\n]/);
  });

  it('writes the message, the User id and their Language in the plain text body', async () => {
    const { send, recording } = setup({ language: 'ko' });

    await send(ADA, 'A suggestion');

    const text = recording.sent()[0]?.text ?? '';
    expect(text).toContain('A suggestion');
    expect(text).toContain(ADA_ID);
    expect(text).toContain('ko');
  });

  it('trims the message before sending it', async () => {
    const { send, recording } = setup();

    await send(ADA, '   padded   \n');

    expect(recording.sent()[0]?.text.startsWith('padded\n')).toBe(true);
  });

  it('accepts a message of exactly 5000 characters', async () => {
    const { send, recording } = setup();

    const result = await send(ADA, 'a'.repeat(5000));

    expect(isOk(result)).toBe(true);
    expect(recording.sent()).toHaveLength(1);
  });

  it('counts a character outside the basic plane as one', async () => {
    const { send } = setup();

    const result = await send(ADA, '\u{1F600}'.repeat(5000));

    expect(isOk(result)).toBe(true);
  });

  it('refuses a message over 5000 characters and sends nothing', async () => {
    const { send, recording } = setup();

    const result = await send(ADA, 'a'.repeat(5001));

    expect(isErr(result) && result.error.code).toBe('MESSAGE_TOO_LONG');
    expect(isErr(result) && result.error.message).toContain('5000');
    expect(recording.sent()).toEqual([]);
  });

  it('counts the length once trimmed', async () => {
    const { send } = setup();

    const result = await send(ADA, ` ${'a'.repeat(5000)} `);

    expect(isOk(result)).toBe(true);
  });

  it.each(['', '   ', '\n\t '])('refuses the empty message %j and sends nothing', async (message) => {
    const { send, recording } = setup();

    const result = await send(ADA, message);

    expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
    expect(isErr(result) && result.error.message).toContain('at least one');
    expect(recording.sent()).toEqual([]);
  });

  it('answers UNAUTHENTICATED without a User and sends nothing', async () => {
    const { send, recording } = setup();

    const result = await send(SIGNED_OUT, 'Hello');

    expect(isErr(result) && result.error.code).toBe('UNAUTHENTICATED');
    expect(recording.sent()).toEqual([]);
  });

  it('answers NOT_FOUND when the User no longer exists', async () => {
    const { send, recording } = setup({ user: undefined });

    const result = await send(ADA, 'Hello');

    expect(isErr(result) && result.error.code).toBe('NOT_FOUND');
    expect(isErr(result) && result.error.message).toContain('no such User');
    expect(recording.sent()).toEqual([]);
  });

  it('passes on a failure to read the User and sends nothing', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const recording = recordingMailer();
    const send = createSendMessageToTheOwner({
      users: { ...usersOf(adaWith()), findById: () => Promise.resolve(err(down)) },
      settings: settingsIn('en'),
      mailer: recording,
    });

    const result = await send(ADA, 'Hello');

    expect(isErr(result) && result.error).toEqual(down);
    expect(recording.sent()).toEqual([]);
  });

  it('passes on a failure to read their Language and sends nothing', async () => {
    const down = domainError('DEPENDENCY_UNAVAILABLE', 'The database is down.');
    const recording = recordingMailer();
    const send = createSendMessageToTheOwner({
      users: usersOf(adaWith()),
      settings: { ...settingsIn('en'), read: () => Promise.resolve(err(down)) },
      mailer: recording,
    });

    const result = await send(ADA, 'Hello');

    expect(isErr(result) && result.error).toEqual(down);
    expect(recording.sent()).toEqual([]);
  });

  it('passes on the Mailer failure', async () => {
    const down: DomainError = domainError('DEPENDENCY_UNAVAILABLE', 'The mail service is down.');
    const { send } = setup({ mailer: { send: () => Promise.resolve(err(down)) } });

    const result = await send(ADA, 'Hello');

    expect(isErr(result) && result.error).toEqual(down);
  });
});
