import { describe, expect, it } from 'vitest';
import { formatShare } from './share';

describe('formatShare', () => {
  it('shows exactly one decimal and a percent sign', () => {
    expect(formatShare(40)).toBe('40.0%');
    expect(formatShare(12.34)).toBe('12.3%');
    expect(formatShare(0)).toBe('0.0%');
  });

  it('rounds to one decimal', () => {
    expect(formatShare(33.3333)).toBe('33.3%');
    expect(formatShare(66.667)).toBe('66.7%');
  });

  it('groups thousands', () => {
    expect(formatShare(1250)).toBe('1,250.0%');
  });

  it('signs only a negative result', () => {
    expect(formatShare(-20)).toBe('-20.0%');
    expect(formatShare(-1250.04)).toBe('-1,250.0%');
  });

  it('shows a negative near-zero as 0.0%', () => {
    expect(formatShare(-0.04)).toBe('0.0%');
    expect(formatShare(-0)).toBe('0.0%');
  });

  it('shows nothing as an em dash', () => {
    expect(formatShare(undefined)).toBe(String.fromCodePoint(0x2014));
  });
});
