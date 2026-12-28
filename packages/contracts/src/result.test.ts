import { describe, expect, it } from 'vitest';
import { andThen, err, isErr, isOk, ok, type Result } from './result';

describe('ok', () => {
  it('wraps the value and marks the result a success', () => {
    expect(ok(42)).toEqual({ ok: true, value: 42 });
  });

  it('keeps a falsy value, because absence and failure are different answers', () => {
    expect(ok(0)).toEqual({ ok: true, value: 0 });
    expect(ok(undefined)).toEqual({ ok: true, value: undefined });
  });
});

describe('err', () => {
  it('wraps the error and marks the result a failure', () => {
    expect(err('unreachable')).toEqual({ ok: false, error: 'unreachable' });
  });
});

describe('isOk', () => {
  it('accepts a success', () => {
    const result: Result<number, string> = ok(1);

    expect(isOk(result)).toBe(true);
  });

  it('rejects a failure', () => {
    const result: Result<number, string> = err('no');

    expect(isOk(result)).toBe(false);
  });
});

describe('isErr', () => {
  it('accepts a failure', () => {
    const result: Result<number, string> = err('no');

    expect(isErr(result)).toBe(true);
  });

  it('rejects a success', () => {
    const result: Result<number, string> = ok(1);

    expect(isErr(result)).toBe(false);
  });
});

describe('andThen', () => {
  const halved = (value: number): Result<number, string> => (value % 2 === 0 ? ok(value / 2) : err('odd'));

  it('gives what the next step makes of the value of a success', () => {
    expect(andThen(ok(8), halved)).toEqual(ok(4));
    expect(andThen(ok(3), halved)).toEqual(err('odd'));
  });

  it('keeps a failure as it is, whatever the next step would make', () => {
    expect(andThen(err('earlier'), () => ok(1))).toEqual(err('earlier'));
  });
});
