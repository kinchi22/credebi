import { describe, expect, it } from 'vitest';
import { redirect } from 'next/navigation';
import { answerOf, saveFailed, type EntryFormAction } from './entry-form-answer';

const IDLE = { outcome: 'idle' } as const;

describe('answerOf', () => {
  it('passes the answer of the action through', async () => {
    const action: EntryFormAction = () => Promise.resolve({ outcome: 'saved' });

    expect(await answerOf(action, IDLE, new FormData())).toEqual({ outcome: 'saved' });
  });

  it('hands the action the previous state and the form', async () => {
    const seen: unknown[] = [];
    const action: EntryFormAction = (previous, form) => {
      seen.push(previous, form.get('title'));
      return Promise.resolve({ outcome: 'saved' });
    };
    const form = new FormData();
    form.set('title', 'Lunch');

    await answerOf(action, { outcome: 'rejected', code: 'INVALID_INPUT' }, form);

    expect(seen).toEqual([{ outcome: 'rejected', code: 'INVALID_INPUT' }, 'Lunch']);
  });

  it('answers a failed save as a refusal the form can show, so the input stays', async () => {
    const action: EntryFormAction = () => Promise.reject(new TypeError('Failed to fetch'));

    expect(await answerOf(action, IDLE, new FormData())).toEqual({
      outcome: 'rejected',
      code: 'DEPENDENCY_UNAVAILABLE',
    });
  });

  it('answers each failed save with a result of its own, so the form notices a second failure', async () => {
    const action: EntryFormAction = () => Promise.reject(new TypeError('Failed to fetch'));

    const first = await answerOf(action, IDLE, new FormData());
    const second = await answerOf(action, first, new FormData());

    expect(second).toEqual(first);
    expect(second).not.toBe(first);
    expect(saveFailed()).not.toBe(saveFailed());
  });

  it('lets a redirect through', async () => {
    const action: EntryFormAction = () => {
      redirect('/sign-in');
    };

    await expect(answerOf(action, IDLE, new FormData())).rejects.toMatchObject({
      digest: expect.stringContaining('NEXT_REDIRECT') as unknown,
    });
  });
});
