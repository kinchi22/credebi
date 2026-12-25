import { describe, expect, it } from 'vitest';
import { stepsByDays } from './step-by-days';

const page = { from: '2026-11-01', to: '2026-11-30' };
const stepped = { from: '2026-12-01', to: '2026-12-30' };
const typed = { from: '2026-06-01', to: '2026-06-30' };

describe('stepsByDays', () => {
  it('goes by days while the fields hold the range of a page stepped by days', () => {
    expect(stepsByDays(page, undefined, page, 'days')).toBe(true);
  });

  it.each([null, '', 'months', 'Days'])('ignores the step %o of a page', (step) => {
    expect(stepsByDays(page, undefined, page, step)).toBe(false);
  });

  it.each([
    { from: '2026-06-01', to: page.to },
    { from: page.from, to: '2026-12-30' },
  ])('does not carry the page step on to the typed range %o', (fields) => {
    expect(stepsByDays(fields, undefined, page, 'days')).toBe(false);
  });

  it('does not go by days when the page shows no range', () => {
    expect(stepsByDays(typed, undefined, { from: undefined, to: undefined }, 'days')).toBe(false);
  });

  it('goes by days from the range a step by days left in the fields before the page shows it', () => {
    expect(stepsByDays(stepped, { range: stepped, byDays: true }, page, null)).toBe(true);
  });

  it('goes by months from the range a step by months left in the fields, whatever the page step says', () => {
    expect(stepsByDays(page, { range: page, byDays: false }, page, 'days')).toBe(false);
  });

  it('drops a step by days once another range is typed', () => {
    expect(stepsByDays(typed, { range: stepped, byDays: true }, page, null)).toBe(false);
  });

  it('keeps the page step when the fields are typed back to the page range after a step', () => {
    expect(stepsByDays(page, { range: stepped, byDays: true }, page, 'days')).toBe(true);
  });

  it('does not go by days once the range has been submitted again', () => {
    expect(stepsByDays(page, 'submitted', page, 'days')).toBe(false);
  });
});
