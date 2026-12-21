import { describe, expect, it } from 'vitest';
import { refusalOf, settledMove, UNMOVED, type MoveChange } from './held-move';

describe('settledMove', () => {
  it('answers what the save answers, a refusal included', async () => {
    const saved: MoveChange = { outcome: 'saved' };
    const refused: MoveChange = { outcome: 'rejected', code: 'NOT_FOUND' };

    expect(await settledMove(() => Promise.resolve(saved), 1)).toEqual(saved);
    expect(await settledMove(() => Promise.resolve(refused), 1)).toEqual(refused);
  });

  it('passes the move to the save', async () => {
    const seen: number[] = [];

    await settledMove((move: number) => {
      seen.push(move);
      return Promise.resolve({ outcome: 'saved' });
    }, 7);

    expect(seen).toEqual([7]);
  });

  it('answers that the move could not be saved when the save fails', async () => {
    expect(await settledMove(() => Promise.reject(new Error('offline')), 1)).toEqual(UNMOVED);
    expect(UNMOVED).toEqual({ outcome: 'rejected', code: 'DEPENDENCY_UNAVAILABLE' });
  });
});

describe('refusalOf', () => {
  it('names the code of a refusal and nothing for a saved move', () => {
    expect(refusalOf({ outcome: 'rejected', code: 'CONFLICT' })).toBe('CONFLICT');
    expect(refusalOf({ outcome: 'saved' })).toBeUndefined();
  });
});
