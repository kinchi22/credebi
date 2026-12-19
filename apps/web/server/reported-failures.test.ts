import { describe, expect, it } from 'vitest';
import { markReported, wasReported } from './reported-failures';

describe('reported failures', () => {
  it('remembers an object it was told of, and an object that wraps it as a cause', () => {
    const thrown = new Error('boom');

    expect(wasReported(thrown)).toBe(false);
    markReported(thrown);

    expect(wasReported(thrown)).toBe(true);
    expect(wasReported(new Error('wrapper', { cause: thrown }))).toBe(true);
  });

  it.each([['a string', 'boom'], ['null', null], ['a number', 3]])(
    'never remembers %s',
    (_, value) => {
      markReported(value);

      expect(wasReported(value)).toBe(false);
    },
  );

  it('looks eight causes deep and no further', () => {
    const marked = {};
    markReported(marked);
    const chain = (depth: number): unknown =>
      depth === 0 ? marked : { cause: chain(depth - 1) };

    expect(wasReported(chain(7))).toBe(true);
    expect(wasReported(chain(8))).toBe(false);
  });

  it('gives up on a cause chain that never ends', () => {
    const loop: { cause?: unknown } = {};
    loop.cause = loop;

    expect(wasReported(loop)).toBe(false);
  });
});
