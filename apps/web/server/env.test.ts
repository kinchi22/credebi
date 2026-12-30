import { describe, expect, it } from 'vitest';
import { parseAlertsWebhook, parseEnv, parseEventsWebhook, parseOperationalEnv } from './env';

const VALID = 'postgres://app:hunter2@db.internal:5432/ledger';

const DELIBERATELY_DEAD = 'postgres://ci:ci@127.0.0.1:5433/ci';

const GOOGLE = {
  GOOGLE_CLIENT_ID: '1234-abc.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'GOCSPX-hunter3',
} as const;

const parsed = (databaseUrl: string): unknown => ({
  databaseUrl,
  google: { clientId: GOOGLE.GOOGLE_CLIENT_ID, clientSecret: GOOGLE.GOOGLE_CLIENT_SECRET },
  resend: null,
  assistantAvailable: true,
  assistantScripted: true,
  assistantKey: null,
  testSignIn: false,
  sectionFaults: false,
  deployment: { id: null, commit: null, url: null },
  alertsWebhook: null,
  eventsWebhook: null,
});

describe('parseEnv', () => {
  it('returns the connection string exactly as it was given', () => {
    expect(parseEnv({ DATABASE_URL: VALID, ...GOOGLE })).toEqual(parsed(VALID));
  });

  it('accepts both spellings of the scheme, because both reach the same driver', () => {
    const postgresql = 'postgresql://app@db.internal:5432/ledger';

    expect(parseEnv({ DATABASE_URL: postgresql, ...GOOGLE })).toEqual(parsed(postgresql));
  });

  it('accepts a syntactically valid URL that points at nothing', () => {
    expect(parseEnv({ DATABASE_URL: DELIBERATELY_DEAD, ...GOOGLE })).toEqual(
      parsed(DELIBERATELY_DEAD),
    );
  });

  it('ignores every other variable, so the shape is what this app reads and nothing else', () => {
    expect(
      parseEnv({
        DATABASE_URL: VALID,
        ...GOOGLE,
        RESEND_API_KEY: 're_secret',
        CONTACT_EMAIL: 'owner@example.com',
        CONTACT_FROM_EMAIL: 'contact@credebi.example',
        ANTHROPIC_API_KEY: 'sk-ant-secret',
        PATH: '/usr/bin',
        VERCEL_ENV: 'production',
      }),
    ).toEqual({
      ...(parsed(VALID) as object),
      assistantScripted: false,
      assistantKey: 'sk-ant-secret',
      resend: {
        apiKey: 're_secret',
        contactEmail: 'owner@example.com',
        contactFromEmail: 'contact@credebi.example',
      },
    });
  });

  const NOT_SET = /^DATABASE_URL is not set\./;
  const MALFORMED = /^DATABASE_URL is not a postgres/;

  const REJECTED: ReadonlyArray<
    readonly [string, Record<string, string | undefined>, RegExp]
  > = [
    ['the variable is absent', { ...GOOGLE }, NOT_SET],
    ['the variable is present and undefined', { DATABASE_URL: undefined, ...GOOGLE }, NOT_SET],
    ['the value is empty', { DATABASE_URL: '', ...GOOGLE }, MALFORMED],
    ['the value is whitespace', { DATABASE_URL: '   ', ...GOOGLE }, MALFORMED],
    ['the value is not a URL', { DATABASE_URL: 'db.internal:5432/ledger', ...GOOGLE }, MALFORMED],
    ['the scheme is http', { DATABASE_URL: 'http://db.internal:5432/ledger', ...GOOGLE }, MALFORMED],
    [
      'the scheme is another database',
      { DATABASE_URL: 'mysql://app@db.internal:3306/ledger', ...GOOGLE },
      MALFORMED,
    ],
    ['there is no host', { DATABASE_URL: 'postgres:///ledger', ...GOOGLE }, MALFORMED],
    ['there is nothing but the scheme', { DATABASE_URL: 'postgres://', ...GOOGLE }, MALFORMED],
  ];

  it.each(REJECTED)('throws when %s', (_case, record, expected) => {
    expect(() => parseEnv(record)).toThrow(expected);
  });

  it('says what it wanted, because the message is all an operator gets', () => {
    expect(() => parseEnv({ ...GOOGLE })).toThrow(/postgres:\/\/ or postgresql:\/\//);
  });

  it('never quotes the value, because a connection string carries a password', () => {
    const wrongScheme = 'http://app:hunter2@db.internal:5432/ledger';

    let message = '';
    try {
      parseEnv({ DATABASE_URL: wrongScheme, ...GOOGLE });
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toMatch(/DATABASE_URL/);
    expect(message).not.toContain('hunter2');
    expect(message).not.toContain('db.internal');
  });

  it.each([
    ['GOOGLE_CLIENT_ID', 'absent', undefined, /^GOOGLE_CLIENT_ID is not set\.$/],
    ['GOOGLE_CLIENT_ID', 'empty', '', /^GOOGLE_CLIENT_ID is empty\.$/],
    ['GOOGLE_CLIENT_ID', 'whitespace', '  ', /^GOOGLE_CLIENT_ID is empty\.$/],
    ['GOOGLE_CLIENT_SECRET', 'absent', undefined, /^GOOGLE_CLIENT_SECRET is not set\.$/],
    ['GOOGLE_CLIENT_SECRET', 'empty', '', /^GOOGLE_CLIENT_SECRET is empty\.$/],
  ])('throws when %s is %s', (name, _case, value, expected) => {
    expect(() => parseEnv({ DATABASE_URL: VALID, ...GOOGLE, [name]: value })).toThrow(expected);
  });

  it('keeps the Google client exactly as it was given, and never quotes the secret', () => {
    expect(parseEnv({ DATABASE_URL: VALID, ...GOOGLE }).google).toEqual({
      clientId: '1234-abc.apps.googleusercontent.com',
      clientSecret: 'GOCSPX-hunter3',
    });
    expect(() => parseEnv({ DATABASE_URL: VALID, GOOGLE_CLIENT_ID: 'id' })).toThrow(
      /^GOOGLE_CLIENT_SECRET is not set\.$/,
    );
  });
});

describe('parseEnv, AUTH_TEST_LOGIN', () => {
  const env = { DATABASE_URL: VALID, ...GOOGLE };

  it('offers no test sign-in unless the variable is set', () => {
    expect(parseEnv(env).testSignIn).toBe(false);
    expect(parseEnv({ ...env, AUTH_TEST_LOGIN: '' }).testSignIn).toBe(false);
  });

  it.each(['preview', 'development', undefined])(
    'offers the test sign-in when it is set, on VERCEL_ENV %s',
    (vercelEnv) => {
      expect(parseEnv({ ...env, AUTH_TEST_LOGIN: '1', VERCEL_ENV: vercelEnv }).testSignIn).toBe(
        true,
      );
    },
  );

  it('refuses to run on Production with the test sign-in set', () => {
    expect(() => parseEnv({ ...env, AUTH_TEST_LOGIN: '1', VERCEL_ENV: 'production' })).toThrow(
      /^AUTH_TEST_LOGIN is set on Production, where the test sign-in must not exist\.$/,
    );
  });
});

describe('parseEnv, Resend', () => {
  const env = { DATABASE_URL: VALID, ...GOOGLE };
  const RESEND = {
    RESEND_API_KEY: 're_secret',
    CONTACT_EMAIL: 'owner@example.com',
    CONTACT_FROM_EMAIL: 'contact@credebi.example',
  };
  const configured = {
    apiKey: 're_secret',
    contactEmail: 'owner@example.com',
    contactFromEmail: 'contact@credebi.example',
  };

  it.each(['preview', 'development', undefined])(
    'selects the recording adapter when the key is unset, on VERCEL_ENV %s',
    (vercelEnv) => {
      expect(parseEnv({ ...env, VERCEL_ENV: vercelEnv }).resend).toBeNull();
      expect(parseEnv({ ...env, VERCEL_ENV: vercelEnv, RESEND_API_KEY: '  ' }).resend).toBeNull();
    },
  );

  it('reads the key and both addresses when all are set', () => {
    expect(parseEnv({ ...env, ...RESEND }).resend).toEqual(configured);
    expect(parseEnv({ ...env, ...RESEND, VERCEL_ENV: 'production' }).resend).toEqual(configured);
  });

  it.each(['RESEND_API_KEY', 'CONTACT_EMAIL', 'CONTACT_FROM_EMAIL'] as const)(
    'refuses to run on Production without %s',
    (name) => {
      expect(() =>
        parseEnv({ ...env, ...RESEND, [name]: undefined, VERCEL_ENV: 'production' }),
      ).toThrow(new RegExp(`^${name} is not set\\.$`));
      expect(() => parseEnv({ ...env, ...RESEND, [name]: '', VERCEL_ENV: 'production' })).toThrow(
        new RegExp(`^${name} is empty\\.$`),
      );
    },
  );

  it.each(['CONTACT_EMAIL', 'CONTACT_FROM_EMAIL'] as const)(
    'refuses a key without %s outside Production, so no message is sent to nowhere',
    (name) => {
      expect(() => parseEnv({ ...env, ...RESEND, [name]: undefined })).toThrow(
        new RegExp(`^${name} is not set\\.$`),
      );
    },
  );
});

describe('parseEnv, E2E_SECTION_FAULTS', () => {
  const env = { DATABASE_URL: VALID, ...GOOGLE };

  it('injects no faults unless the variable is set', () => {
    expect(parseEnv(env).sectionFaults).toBe(false);
    expect(parseEnv({ ...env, E2E_SECTION_FAULTS: '' }).sectionFaults).toBe(false);
  });

  it.each(['preview', 'development', undefined])(
    'injects faults when it is set, on VERCEL_ENV %s',
    (vercelEnv) => {
      expect(
        parseEnv({ ...env, E2E_SECTION_FAULTS: '1', VERCEL_ENV: vercelEnv }).sectionFaults,
      ).toBe(true);
    },
  );

  it('refuses to run on Production with section faults set', () => {
    expect(() => parseEnv({ ...env, E2E_SECTION_FAULTS: '1', VERCEL_ENV: 'production' })).toThrow(
      /^E2E_SECTION_FAULTS is set on Production, where section faults must not exist\.$/,
    );
  });
});

describe('parseEnv, deployment identity', () => {
  const env = { DATABASE_URL: VALID, ...GOOGLE };
  const VERCEL = {
    VERCEL_DEPLOYMENT_ID: 'dpl_8kQm2rTzLx',
    VERCEL_GIT_COMMIT_SHA: 'b4a54cc0b4a54cc0b4a54cc0b4a54cc0b4a54cc0',
    VERCEL_URL: 'credebi-abc123.vercel.app',
  } as const;

  it('names the deployment from what Vercel sets, with its fixed URL reachable over HTTPS', () => {
    expect(parseEnv({ ...env, ...VERCEL }).deployment).toEqual({
      id: 'dpl_8kQm2rTzLx',
      commit: 'b4a54cc0b4a54cc0b4a54cc0b4a54cc0b4a54cc0',
      url: 'https://credebi-abc123.vercel.app',
    });
  });

  it('reports every field as null where Vercel sets none, rather than failing the request', () => {
    expect(parseEnv(env).deployment).toEqual({ id: null, commit: null, url: null });
  });

  it.each(['VERCEL_DEPLOYMENT_ID', 'VERCEL_GIT_COMMIT_SHA', 'VERCEL_URL'] as const)(
    'reports a blank %s as null alone, keeping the others',
    (name) => {
      const deployment = parseEnv({ ...env, ...VERCEL, [name]: '  ' }).deployment;

      expect(Object.values(deployment).filter((value) => value === null)).toHaveLength(1);
    },
  );
});

describe('parseEnv alerts webhook', () => {
  const env = { DATABASE_URL: VALID, ...GOOGLE };
  const WEBHOOK = 'https://discord.com/api/webhooks/1/token';
  const production = {
    ...env,
    VERCEL_ENV: 'production',
    RESEND_API_KEY: 'key',
    CONTACT_EMAIL: 'owner@example.com',
    CONTACT_FROM_EMAIL: 'noreply@example.com',
  };

  it('reads the webhook on Production', () => {
    expect(parseEnv({ ...production, DISCORD_ALERTS_WEBHOOK_URL: WEBHOOK }).alertsWebhook).toBe(WEBHOOK);
  });

  it('accepts the discordapp.com host', () => {
    const legacy = 'https://discordapp.com/api/webhooks/1/token';

    expect(parseWebhook(legacy)).toBe(legacy);
  });

  it.each([undefined, 'preview', 'development'])(
    'sends nothing when VERCEL_ENV is %s even with the webhook set',
    (vercelEnv) => {
      expect(
        parseAlertsWebhook({ VERCEL_ENV: vercelEnv, DISCORD_ALERTS_WEBHOOK_URL: WEBHOOK }),
      ).toBeNull();
    },
  );

  it.each([
    undefined,
    '',
    '   ',
    'not a url',
    'http://discord.com/api/webhooks/1/token',
    'https://evil.example/api/webhooks/1/token',
    'https://discord.com.evil.example/api/webhooks/1/token',
    'https://discord.com/other/1/token',
  ])('turns sending off for the value %j', (value) => {
    expect(parseWebhook(value)).toBeNull();
  });

  it('does not depend on the rest of the environment being valid', () => {
    expect(parseAlertsWebhook({ VERCEL_ENV: 'production', DISCORD_ALERTS_WEBHOOK_URL: WEBHOOK })).toBe(
      WEBHOOK,
    );
    expect(() => parseEnv({ VERCEL_ENV: 'production', DISCORD_ALERTS_WEBHOOK_URL: WEBHOOK })).toThrow();
  });

  function parseWebhook(value: string | undefined): string | null {
    return parseAlertsWebhook({ VERCEL_ENV: 'production', DISCORD_ALERTS_WEBHOOK_URL: value });
  }
});

describe('the events webhook', () => {
  const ALERTS = 'https://discord.com/api/webhooks/1/token';
  const EVENTS = 'https://discord.com/api/webhooks/2/events';
  const production = { VERCEL_ENV: 'production' };

  it('is read on Production alone, without the alerts webhook', () => {
    expect(parseEventsWebhook({ ...production, DISCORD_EVENTS_WEBHOOK_URL: EVENTS })).toBe(EVENTS);
    expect(
      parseOperationalEnv({ ...production, DISCORD_EVENTS_WEBHOOK_URL: EVENTS }).alertsWebhook,
    ).toBeNull();
  });

  it('leaves the alerts webhook working when it is unset or malformed', () => {
    expect(parseAlertsWebhook({ ...production, DISCORD_ALERTS_WEBHOOK_URL: ALERTS })).toBe(ALERTS);
    expect(
      parseOperationalEnv({
        ...production,
        DISCORD_ALERTS_WEBHOOK_URL: ALERTS,
        DISCORD_EVENTS_WEBHOOK_URL: 'nope',
      }),
    ).toMatchObject({ alertsWebhook: ALERTS, eventsWebhook: null });
  });

  it.each([undefined, 'preview', 'development'])('sends nothing when VERCEL_ENV is %s', (vercelEnv) => {
    expect(parseEventsWebhook({ VERCEL_ENV: vercelEnv, DISCORD_EVENTS_WEBHOOK_URL: EVENTS })).toBeNull();
  });

  it.each([undefined, '', 'http://discord.com/api/webhooks/2/events', 'https://evil.example/api/webhooks/2/e'])(
    'turns sending off for the value %j',
    (value) => {
      expect(parseEventsWebhook({ ...production, DISCORD_EVENTS_WEBHOOK_URL: value })).toBeNull();
    },
  );

  it('does not depend on the rest of the environment being valid', () => {
    expect(() => parseEnv({ ...production, DISCORD_EVENTS_WEBHOOK_URL: EVENTS })).toThrow();
    expect(parseEventsWebhook({ ...production, DISCORD_EVENTS_WEBHOOK_URL: EVENTS })).toBe(EVENTS);
  });
});

describe('parseOperationalEnv', () => {
  const WEBHOOK = 'https://discord.com/api/webhooks/1/token';
  const EVENTS_WEBHOOK = 'https://discord.com/api/webhooks/2/events';

  it('reads the webhook and the deployment although every other variable is missing', () => {
    expect(
      parseOperationalEnv({
        VERCEL_ENV: 'production',
        DISCORD_ALERTS_WEBHOOK_URL: WEBHOOK,
        DISCORD_EVENTS_WEBHOOK_URL: EVENTS_WEBHOOK,
        VERCEL_DEPLOYMENT_ID: 'dpl_1',
        VERCEL_GIT_COMMIT_SHA: 'abc',
        VERCEL_URL: 'credebi.vercel.app',
      }),
    ).toStrictEqual({
      alertsWebhook: WEBHOOK,
      eventsWebhook: EVENTS_WEBHOOK,
      deployment: { id: 'dpl_1', commit: 'abc', url: 'https://credebi.vercel.app' },
    });
  });

  it('turns sending off outside Production and for a malformed webhook', () => {
    expect(parseOperationalEnv({ DISCORD_ALERTS_WEBHOOK_URL: WEBHOOK }).alertsWebhook).toBeNull();
    expect(
      parseOperationalEnv({ VERCEL_ENV: 'production', DISCORD_ALERTS_WEBHOOK_URL: 'nope' })
        .alertsWebhook,
    ).toBeNull();
  });
});

describe('parseEnv and the Assistant', () => {
  it.each([undefined, 'preview', 'production'])('hands on the key when VERCEL_ENV is %o', (vercelEnv) => {
    const env = parseEnv({
      DATABASE_URL: VALID,
      ...GOOGLE,
      RESEND_API_KEY: 're_secret',
      CONTACT_EMAIL: 'owner@example.com',
      CONTACT_FROM_EMAIL: 'noreply@example.com',
      VERCEL_ENV: vercelEnv,
      ANTHROPIC_API_KEY: ' sk-ant-secret ',
    });

    expect(env.assistantKey).toBe('sk-ant-secret');
  });

  const production = {
    DATABASE_URL: VALID,
    ...GOOGLE,
    VERCEL_ENV: 'production',
    RESEND_API_KEY: 're_secret',
    CONTACT_EMAIL: 'owner@example.com',
    CONTACT_FROM_EMAIL: 'contact@credebi.example',
  };

  it('has the Assistant available on Production with a key', () => {
    expect(parseEnv({ ...production, ANTHROPIC_API_KEY: 'sk-ant-secret' }).assistantAvailable).toBe(true);
  });

  it.each([undefined, '', '   '])(
    'has the Assistant unavailable on Production when the key is %o, and reads the rest all the same',
    (key) => {
      const env = parseEnv({ ...production, ANTHROPIC_API_KEY: key });

      expect(env.assistantAvailable).toBe(false);
      expect(env.databaseUrl).toBe(VALID);
    },
  );

  it.each([undefined, 'preview', 'development'])(
    'has the Assistant available without a key when VERCEL_ENV is %o',
    (vercelEnv) => {
      expect(parseEnv({ DATABASE_URL: VALID, ...GOOGLE, VERCEL_ENV: vercelEnv }).assistantAvailable).toBe(true);
    },
  );

  it.each([undefined, 'preview', 'development'])(
    'answers with the scripted model when VERCEL_ENV is %o and there is no key',
    (vercelEnv) => {
      const env = parseEnv({ DATABASE_URL: VALID, ...GOOGLE, VERCEL_ENV: vercelEnv, ANTHROPIC_API_KEY: ' ' });

      expect(env.assistantScripted).toBe(true);
    },
  );

  it('never answers with the scripted model on Production, or where there is a key', () => {
    expect(parseEnv(production).assistantScripted).toBe(false);
    expect(parseEnv({ ...production, ANTHROPIC_API_KEY: 'sk-ant-secret' }).assistantScripted).toBe(false);
    expect(parseEnv({ DATABASE_URL: VALID, ...GOOGLE, ANTHROPIC_API_KEY: 'sk-ant-secret' }).assistantScripted).toBe(false);
  });
});
