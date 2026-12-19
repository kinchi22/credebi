import { describe, expect, it } from 'vitest';
import { markReported, readFromClient, wasReported } from './reported-failures';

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

describe('readFromClient', () => {
  it('answers what the read answers', async () => {
    expect(await readFromClient(() => Promise.resolve('body'))).toBe('body');
  });

  it('throws the error of a failed read on, marked so that it counts towards no event', async () => {
    const dropped = Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' });

    await expect(readFromClient(() => Promise.reject(dropped))).rejects.toBe(dropped);

    expect(wasReported(dropped)).toBe(true);
  });

  it('leaves an error from anywhere else unmarked', () => {
    expect(wasReported(Object.assign(new Error('x'), { code: 'ECONNRESET' }))).toBe(false);
  });
});
