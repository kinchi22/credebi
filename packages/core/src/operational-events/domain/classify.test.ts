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

  it.each([
    ['08P01', true],
    ['08a00', false],
    ['x08006', false],
    ['08006x', false],
    ['0800', false],
    ['80006', false],
    ['08-06', false],
  ])('treats the code %j as a connection failure: %s', (code, counts) => {
    const error = describeError(Object.assign(new Error('x'), { code }));

    expect(classify({ event: 'a.b', error })).toBe(counts ? 'Database unreachable' : undefined);
  });
});
