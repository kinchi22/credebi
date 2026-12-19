import { describe, expect, it } from 'vitest';
import { describeError } from '../../logging/domain/describe-error';
import { buildMessage, sampleMessage } from './message';

const AT = new Date('2027-01-15T08:00:00.000Z');

describe('sampleMessage', () => {
  it('describes the event in the given environment with no commit or deployment', () => {
    const { embeds, allowed_mentions: mentions } = sampleMessage('Database unreachable', AT, 'test');

    expect(mentions).toEqual({ parse: [] });
    expect(embeds[0].title).toBe('Database unreachable');
    expect(embeds[0].fields.map((field) => field.name)).toEqual([
      'Severity',
      'Environment',
      'Count',
      'Logs',
    ]);
  });
});

describe('buildMessage', () => {
  const base = {
    event: 'Database unreachable',
    count: 3,
    suppressed: 0,
    at: AT,
  } as const;

  it('leaves out a commit that is not a full lowercase SHA', () => {
    const { embeds } = buildMessage({
      ...base,
      source: { environment: 'production', commit: 'main', deploymentUrl: null },
    });

    expect(embeds[0].fields.map((field) => field.name)).not.toContain('Commit');
  });

  it('shortens a full commit SHA to seven characters', () => {
    const { embeds } = buildMessage({
      ...base,
      source: { environment: 'production', commit: 'ABCDEF0123456789ABCDEF0123456789ABCDEF01', deploymentUrl: null },
    });

    expect(embeds[0].fields).toContainEqual({ name: 'Commit', value: '`abcdef0`', inline: true });
  });

  it('leaves out an environment or a deployment outside the allowed shape', () => {
    const { embeds } = buildMessage({
      ...base,
      source: { environment: 'Prod ENV', commit: null, deploymentUrl: 'https://x.test/path?q=1' },
    });

    expect(embeds[0].fields.map((field) => field.name)).toEqual(['Severity', 'Count', 'Logs']);
  });

  it('writes a one-minute window in the singular', () => {
    const { embeds } = buildMessage({
      ...base,
      count: 1,
      source: { environment: 'production', commit: null, deploymentUrl: null },
    });

    expect(embeds[0].fields).toContainEqual({ name: 'Count', value: '1 in 5 minutes', inline: true });
  });

  it('keeps an error name without its code when the code is outside the allowed shape', () => {
    const { embeds } = buildMessage({
      ...base,
      source: { environment: 'production', commit: null, deploymentUrl: null },
      log: {
        event: 'x.y',
        error: describeError(Object.assign(new Error('m'), { code: 'a b' })),
      },
    });

    expect(embeds[0].fields).toContainEqual({ name: 'Error', value: '`Error`' });
  });
});
