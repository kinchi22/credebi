import { AMOUNT_UNITS, DATES, FIGURE, SENTENCES } from './phrases.ts';

export const sentencesOf = (words: string): readonly string[] =>
  (words.match(SENTENCES) ?? []).map((sentence) => sentence.trim()).filter((sentence) => sentence !== '');

const plain = (text: string): string => text.normalize('NFKC').replaceAll(DATES, ' | ');

function scaleOf(unit: string): number {
  const name = unit.trim().toLowerCase();
  return AMOUNT_UNITS[name] ?? Array.from(name).reduce((scale, part) => scale * (AMOUNT_UNITS[part] ?? 1), 1);
}

export function numbersIn(text: string): readonly number[] {
  const found: number[] = [];
  let open = { end: 0, scale: 0 };
  const read = plain(text);
  for (const match of read.matchAll(FIGURE)) {
    const { digits = '', unit } = match.groups ?? {};
    const scale = unit === undefined ? 1 : scaleOf(unit);
    const value = Math.round(Number(digits.replaceAll(',', '')) * scale);
    const joins = open.scale > value && read.slice(open.end, match.index).trim() === '';
    found.push(joins ? (found.pop() ?? 0) + value : value);
    open = { end: match.index + match[0].length, scale: unit === undefined ? 0 : scale };
  }
  return found;
}

export const withoutNumbers = (text: string): string => plain(text).replaceAll(FIGURE, '#');

export function derivable(amounts: readonly number[]): ReadonlySet<number> {
  let reached = new Set([0]);
  for (const amount of amounts) {
    reached = new Set([...reached].flatMap((sum) => [sum, sum + amount, sum - amount]));
  }
  return new Set([...reached].filter((sum) => sum > 0));
}
