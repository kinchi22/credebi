import {
  domainError,
  err,
  ok,
  type DomainError,
  type EntryId,
  type Err,
  type Result,
  type Side,
} from '@repo/contracts';
import { type Entry, type EntryStamp } from './entry';

export type Reversal = Entry & {
  readonly reverses: EntryId;
};

export const isReversal = (entry: Entry): entry is Reversal => 'reverses' in entry;

const OPPOSITE: Readonly<Record<Side, Side>> = { debit: 'credit', credit: 'debit' };

export function reversedAlready(id: EntryId): Err<DomainError> {
  return err(domainError('CONFLICT', `Entry ${id} is reversed already.`));
}

export function checkReversible(entry: Entry, reversed: boolean): Result<void, DomainError> {
  if (isReversal(entry)) {
    return err(
      domainError('CONFLICT', `Entry ${entry.id} is a Reversal, and a Reversal is never reversed.`),
    );
  }
  return reversed ? reversedAlready(entry.id) : ok(undefined);
}

export function makeReversal(entry: Entry, stamp: EntryStamp): Reversal {
  return {
    id: stamp.id,
    entryDate: entry.entryDate,
    title: entry.title,
    memo: entry.memo,
    lines: entry.lines.map((line) => ({ ...line, side: OPPOSITE[line.side] })),
    total: entry.total,
    createdAt: stamp.createdAt,
    enteredAt: stamp.enteredAt,
    reverses: entry.id,
  };
}
