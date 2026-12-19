import { describe, expect, it } from 'vitest';
import { describeError } from '../../logging/domain/describe-error';
import { classify } from './classify';

describe('classify', () => {
  it('names a connection error code Database unreachable whatever the event', () => {
    const error = describeError(Object.assign(new Error('x'), { code: 'ECONNREFUSED' }));

    expect(classify({ event: 'anything.at_all', error })).toBe('Database unreachable');
  });

  it('names a failed health probe Database unreachable', () => {
    expect(classify({ event: 'health.probe_unreachable' })).toBe('Database unreachable');
  });

  it('leaves any other line unclassified', () => {
    expect(classify({ event: 'entries.search_failed' })).toBeUndefined();
    expect(classify({ event: 'x', error: describeError(new Error('boom')) })).toBeUndefined();
      });
});
