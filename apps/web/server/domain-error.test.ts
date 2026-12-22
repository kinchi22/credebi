import { describe, expect, it } from 'vitest';
import { DOMAIN_ERROR_CODES, domainError, type DomainErrorCode } from '@repo/contracts';
import { initTRPC, TRPCError } from '@trpc/server';
import { z } from 'zod';
import { fromTrpcError, toTrpcError } from './domain-error';
import { wasReported } from './reported-failures';

const EXPECTED_STATUS: Record<DomainErrorCode, TRPCError['code']> = {
  INVALID_INPUT: 'BAD_REQUEST',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  DEPENDENCY_UNAVAILABLE: 'INTERNAL_SERVER_ERROR',
  UNBALANCED: 'UNPROCESSABLE_CONTENT',
  UNAUTHENTICATED: 'UNAUTHORIZED',
  NAME_TAKEN: 'CONFLICT',
  IN_USE: 'CONFLICT',
  TITLE_TOO_LONG: 'BAD_REQUEST',
  MEMO_TOO_LONG: 'BAD_REQUEST',
  MESSAGE_TOO_LONG: 'BAD_REQUEST',
  LIMIT_REACHED: 'CONFLICT',
  INVALID_AMOUNT: 'BAD_REQUEST',
};

describe('toTrpcError', () => {
  it('maps every code in the vocabulary onto the status decided for it', () => {
    const mapped = Object.fromEntries(
      DOMAIN_ERROR_CODES.map((code) => [code, toTrpcError(domainError(code, 'why')).code] as const),
    );

    expect(mapped).toEqual(EXPECTED_STATUS);
  });

  it('carries the domain message through unchanged', () => {
    const error = toTrpcError(domainError('CONFLICT', 'That period is closed.'));

    expect(error.message).toBe('That period is closed.');
  });

  it('returns a TRPCError, so the tRPC error formatter handles it', () => {
    expect(toTrpcError(domainError('NOT_FOUND', 'No such book.'))).toBeInstanceOf(TRPCError);
  });
});

const t = initTRPC.create();
const caller = t.createCallerFactory(
  t.router({
    refuse: t.procedure.mutation(() => {
      throw toTrpcError(domainError('UNBALANCED', 'The debits and the credits differ.'));
    }),
    expectNumber: t.procedure.input(z.number()).query(({ input }) => input),
  }),
)({});

async function thrownBy(call: () => Promise<unknown>): Promise<unknown> {
  try {
    await call();
  } catch (thrown) {
    return thrown;
  }
  expect.fail('the call was expected to throw');
}

describe('fromTrpcError', () => {
  it('recovers the domain failure a procedure threw, through createCaller', async () => {
    const thrown = await thrownBy(() => caller.refuse());

    expect(fromTrpcError(thrown)).toEqual({
      code: 'UNBALANCED',
      message: 'The debits and the credits differ.',
    });
  });

  it('recovers each code, including those that share a status', () => {
    for (const code of DOMAIN_ERROR_CODES) {
      expect(fromTrpcError(toTrpcError(domainError(code, 'why'))).code).toBe(code);
    }
  });

  it('rethrows a TRPCError no domain failure caused, such as a refused input', async () => {
    const thrown = await thrownBy(() => caller.expectNumber('twelve' as unknown as number));

    expect(thrown).toBeInstanceOf(TRPCError);
    expect(await thrownBy(() => Promise.resolve(fromTrpcError(thrown)))).toBe(thrown);
  });

  it('rethrows anything that is not a TRPCError, unchanged', async () => {
    const defect = new Error('DATABASE_URL is not set.');

    expect(await thrownBy(() => Promise.resolve(fromTrpcError(defect)))).toBe(defect);
  });
});

describe('toTrpcError, what an adapter already logged', () => {
  it('marks a failed dependency as reported, however deeply it is wrapped', () => {
    const thrown = toTrpcError(domainError('DEPENDENCY_UNAVAILABLE', 'down'));

    expect(wasReported(thrown)).toBe(true);
    expect(wasReported(new Error('wrapped', { cause: thrown }))).toBe(true);
  });

  it.each(['INVALID_INPUT', 'NOT_FOUND', 'UNAUTHENTICATED', 'CONFLICT'] as const)(
    'does not mark %s, which no adapter logs',
    (code) => {
      expect(wasReported(toTrpcError(domainError(code, 'no')))).toBe(false);
    },
  );
});
