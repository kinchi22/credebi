import { describe, expect, it } from 'vitest';
import { buildMessage } from '../../packages/core/src/operational-events/index';
import { buildPayload } from '../discord-notify';

const AT = new Date('2027-01-15T08:00:00.000Z');
const SHARED = ['Severity', 'Environment', 'Commit', 'Deployment'];

const FROM_APP = buildMessage({
  event: 'Database unreachable',
  count: 3,
  suppressed: 0,
  at: AT,
  source: {
    environment: 'production',
    commit: 'abcdef0123456789abcdef0123456789abcdef01',
    deploymentUrl: 'https://credebi-abc.vercel.app',
  },
});

const FROM_CI = buildPayload(
  {
    event: 'Candidate smoke failed',
    severity: 'alert',
    summary: 'Candidate smoke failed.',
    runUrl: 'https://github.com/owner/repo/actions/runs/1',
    deploymentUrl: 'https://credebi-abc.vercel.app',
    sha: 'abcdef0',
    environment: 'production',
  },
  AT,
);

const REGISTRATION = buildMessage({
  event: 'User registered',
  count: 1,
  suppressed: 0,
  at: AT,
  source: { environment: 'production', commit: null, deploymentUrl: null },
});

const PROMOTION = buildPayload(
  {
    event: 'Promotion completed',
    severity: 'info',
    summary: 'Promotion completed.',
    runUrl: 'https://github.com/owner/repo/actions/runs/1',
    environment: 'production',
  },
  AT,
);

function shared(fields: readonly { name: string }[]) {
  return fields.filter((field) => SHARED.includes(field.name));
}

describe('the application message and the CI notifier message', () => {
  it('colour an Alert the same', () => {
    expect(FROM_APP.embeds[0].color).toBe(FROM_CI.embeds[0].color);
  });

  it('colour an informational event the same', () => {
    expect(REGISTRATION.embeds[0].color).toBe(PROMOTION.embeds[0].color);
  });

  it('carry the same shared fields, with the same names, values, flags and order', () => {
    expect(shared(FROM_APP.embeds[0].fields)).toEqual(shared(FROM_CI.embeds[0].fields));
    expect(shared(FROM_APP.embeds[0].fields)).toHaveLength(SHARED.length);
  });

  it('stamp the time and disable mentions the same way', () => {
    expect(FROM_APP.embeds[0].timestamp).toBe(FROM_CI.embeds[0].timestamp);
    expect(FROM_APP.allowed_mentions).toEqual(FROM_CI.allowed_mentions);
  });
});
