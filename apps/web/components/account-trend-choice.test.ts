import { describe, expect, it } from 'vitest';
import { createTrendChoice, type TrendChoice } from './account-trend-choice';

const OPEN = true;
const COLLAPSED = false;

function arrived(choice: TrendChoice, renderId: string, saved: boolean): void {
  choice.mark(renderId);
  choice.arrive(renderId, saved);
  choice.show(saved);
}

async function pressed(choice: TrendChoice, expanded: boolean, save: Promise<boolean>): Promise<void> {
  choice.show(expanded);
  choice.save(expanded, save);
  await save.catch(() => false);
}

const KEPT = (): Promise<boolean> => Promise.resolve(true);
const NOT_KEPT = (): Promise<boolean> => Promise.resolve(false);
const FAILED = (): Promise<boolean> => Promise.reject(new Error('offline'));

function held(): { save: Promise<boolean>; answer: (kept: boolean) => Promise<void> } {
  let resolve: (kept: boolean) => void = () => undefined;
  const save = new Promise<boolean>((settle) => {
    resolve = settle;
  });
  return {
    save,
    answer: async (kept) => {
      resolve(kept);
      await save;
    },
  };
}

function searchedAgain(choice: TrendChoice, renderId: string, saved: boolean): boolean {
  const expanded = choice.recall(renderId) ?? saved;
  choice.arrive(renderId, saved);
  choice.show(expanded);
  return expanded;
}

describe('createTrendChoice', () => {
  it('leaves a render newer than the last choice to say whether the panel is open', () => {
    const choice = createTrendChoice();
    arrived(choice, 'first', COLLAPSED);

    expect(choice.recall('unmarked')).toBeUndefined();
    choice.mark('second');
    expect(choice.recall('second')).toBeUndefined();
  });

  it('answers a page gone back to with the panel as last shown', () => {
    const choice = createTrendChoice();
    arrived(choice, 'first', OPEN);
    arrived(choice, 'second', OPEN);
    choice.show(COLLAPSED);

    expect(choice.recall('first')).toBe(COLLAPSED);
    expect(choice.recall('second')).toBe(COLLAPSED);
  });

  it('answers the same for a page left before its panel appeared', () => {
    const choice = createTrendChoice();
    choice.mark('left');
    arrived(choice, 'second', OPEN);
    choice.show(COLLAPSED);

    expect(choice.recall('left')).toBe(COLLAPSED);

    choice.arrive('left', OPEN);
    choice.show(COLLAPSED);
    expect(choice.takesUp('next', COLLAPSED)).toBe(true);
    expect(choice.takesUp('next', OPEN)).toBe(false);
  });

  it.each([
    ['refused', NOT_KEPT],
    ['lost', FAILED],
  ])('keeps the panel as pressed when a save is %s after an earlier one was kept', async (_name, unkept) => {
    const choice = createTrendChoice();
    arrived(choice, 'first', OPEN);
    await pressed(choice, COLLAPSED, KEPT());
    await pressed(choice, OPEN, unkept());

    choice.mark('second');

    expect(choice.takesUp('second', COLLAPSED)).toBe(false);
  });

  it('takes up a choice made elsewhere, after a kept save as after a failed one', async () => {
    const choice = createTrendChoice();
    arrived(choice, 'first', OPEN);
    await pressed(choice, COLLAPSED, KEPT());

    expect(choice.takesUp('second', OPEN)).toBe(true);
    expect(choice.takesUp('second', COLLAPSED)).toBe(false);

    await pressed(choice, OPEN, NOT_KEPT());
    expect(choice.takesUp('second', OPEN)).toBe(true);
  });

  it('takes up nothing while a save is unanswered', async () => {
    const choice = createTrendChoice();
    arrived(choice, 'first', OPEN);
    let answer: (kept: boolean) => void = () => undefined;
    const save = new Promise<boolean>((resolve) => {
      answer = resolve;
    });

    choice.save(COLLAPSED, save);
    expect(choice.takesUp('second', COLLAPSED)).toBe(false);

    answer(true);
    await save;
    expect(choice.takesUp('second', OPEN)).toBe(true);
  });

  it('takes up nothing from a page older than the last choice', () => {
    const choice = createTrendChoice();
    arrived(choice, 'first', OPEN);
    arrived(choice, 'second', COLLAPSED);

    expect(choice.takesUp('first', OPEN)).toBe(false);
  });

  it('keeps a page older than the choice old when it is shown again', () => {
    const choice = createTrendChoice();
    arrived(choice, 'first', OPEN);
    arrived(choice, 'second', COLLAPSED);

    choice.mark('first');

    expect(choice.recall('first')).toBe(COLLAPSED);
  });

  it('learns nothing of the saved choice from a page older than the last choice', () => {
    const choice = createTrendChoice();
    arrived(choice, 'first', OPEN);
    arrived(choice, 'second', COLLAPSED);

    choice.arrive('first', OPEN);

    expect(choice.takesUp('third', OPEN)).toBe(true);
  });

  it('takes up a choice made elsewhere once a lost save has ended', async () => {
    const choice = createTrendChoice();
    arrived(choice, 'first', OPEN);

    await pressed(choice, COLLAPSED, FAILED());

    expect(choice.takesUp('second', COLLAPSED)).toBe(true);
  });

  describe.each([
    ['collapsed', COLLAPSED],
    ['opened', OPEN],
  ])('with the panel %s and the save not yet answered', (_name, press) => {
    it.each([
      ['kept', true],
      ['refused', false],
    ])('keeps the press on a new search made before the save is %s', async (_outcome, kept) => {
      const choice = createTrendChoice();
      arrived(choice, 'first', !press);
      const { save, answer } = held();
      choice.show(press);
      choice.save(press, save);
      choice.mark('again');

      expect(searchedAgain(choice, 'again', !press)).toBe(press);
      await answer(kept);

      expect(choice.takesUp('after-an-edit', kept ? press : !press)).toBe(false);
      expect(choice.recall('first')).toBe(press);
    });

    it.each([
      ['kept', true],
      ['refused', false],
    ])('keeps the press on a new search shown after the save is %s, if made before', async (_outcome, kept) => {
      const choice = createTrendChoice();
      arrived(choice, 'first', !press);
      const { save, answer } = held();
      choice.show(press);
      choice.save(press, save);
      choice.mark('again');
      await answer(kept);

      expect(searchedAgain(choice, 'again', !press)).toBe(press);
      expect(choice.takesUp('after-an-edit', kept ? press : !press)).toBe(false);
    });

    it('is corrected by the next render when a page read before the save is first marked after it', async () => {
      const choice = createTrendChoice();
      arrived(choice, 'first', !press);
      const { save, answer } = held();
      choice.show(press);
      choice.save(press, save);
      await answer(true);
      choice.mark('again');

      expect(searchedAgain(choice, 'again', !press)).toBe(!press);
      expect(choice.takesUp('after-an-edit', press)).toBe(true);
    });
  });

  it('learns nothing of the saved choice from a page shown while a save is unanswered', async () => {
    const choice = createTrendChoice();
    arrived(choice, 'first', OPEN);
    const { save, answer } = held();
    choice.show(COLLAPSED);
    choice.save(COLLAPSED, save);
    choice.mark('again');

    searchedAgain(choice, 'again', COLLAPSED);
    await answer(false);

    expect(choice.takesUp('next', COLLAPSED)).toBe(true);
  });
});
