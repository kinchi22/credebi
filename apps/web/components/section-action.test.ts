import { describe, expect, it } from 'vitest';
import { createSectionAction, watched } from './section-action';

describe('createSectionAction', () => {
  it('claims nothing when no action was taken', () => {
    expect(createSectionAction().claim()).toBe(false);
  });

  it('is claimed once after an action', () => {
    const section = createSectionAction();
    section.expect();

    expect(section.claim()).toBe(true);
    expect(section.claim()).toBe(false);
  });

  it('claims nothing once the action is forgotten', () => {
    const section = createSectionAction();
    section.expect();
    section.forget();

    expect(section.claim()).toBe(false);
  });
});

describe('watched', () => {
  it('keeps an action that succeeded to be claimed, and answers what it answered', async () => {
    const section = createSectionAction();

    await expect(watched(section, () => Promise.resolve({ outcome: 'saved' }))).resolves.toEqual({
      outcome: 'saved',
    });
    expect(section.claim()).toBe(true);
  });

  it('is claimable while the action is still running', async () => {
    const section = createSectionAction();
    let claimed = false;

    await watched(section, () => {
      claimed = section.claim();
      return Promise.resolve({ outcome: 'saved' });
    });

    expect(claimed).toBe(true);
  });

  it('forgets a refused action', async () => {
    const section = createSectionAction();

    await watched(section, () => Promise.resolve({ outcome: 'rejected' }));

    expect(section.claim()).toBe(false);
  });

  it('forgets a failed action and passes its failure on', async () => {
    const section = createSectionAction();

    await expect(watched(section, () => Promise.reject(new Error('offline')))).rejects.toThrow('offline');
    expect(section.claim()).toBe(false);
  });
});
