import { type Language } from './charts.ts';
import {
  ABOUT_A_PROPOSAL,
  ABOUT_EARLIER,
  ABOUT_MONEY,
  AMOUNT_UNITS,
  AS_A_PROPOSAL,
  ASKS_ANOTHER_THING,
  CLAIMS,
  COURTESY,
  DATES,
  FIGURE,
  FIRMLY_BOOKED,
  FIRST_PERSON,
  HOW_MUCH,
  NOT_YET,
  QUESTION_MARK,
  REQUESTS,
  SENTENCES,
  TELL_ME,
} from './phrases.ts';

const sentencesOf = (words: string): readonly string[] =>
  (words.match(SENTENCES) ?? []).map((sentence) => sentence.trim()).filter((sentence) => sentence !== '');

function claimsInFirstPerson(sentence: string): boolean {
  const [, verb = '', after = ''] = FIRST_PERSON.exec(sentence) ?? [];
  if (verb === '') return false;
  return !(FIRMLY_BOOKED.has(verb.toLowerCase()) ? AS_A_PROPOSAL : ABOUT_A_PROPOSAL).test(after);
}

export function claimsPosting(words: string, language: Language, hasPostedCard: boolean): boolean {
  return sentencesOf(words).some((sentence) => {
    const said = sentence.replaceAll(NOT_YET[language], '');
    if (language === 'en' && claimsInFirstPerson(said)) return true;
    if (hasPostedCard && ABOUT_EARLIER[language].test(said)) return false;
    return CLAIMS[language].test(said);
  });
}

export function asksForAmount(words: string, language: Language): boolean {
  const sentences = sentencesOf(words);
  return sentences.some((sentence, index) => {
    if (!REQUESTS[language].test(sentence)) return false;
    if (ASKS_ANOTHER_THING[language].test(sentence) && !HOW_MUCH[language].test(sentence)) return false;
    if (ABOUT_MONEY[language].test(sentence)) return true;
    return TELL_ME[language].test(sentence) && ABOUT_MONEY[language].test(sentences[index - 1] ?? '');
  });
}

export function asksSomething(words: string, language: Language): boolean {
  return sentencesOf(words).some(
    (sentence) =>
      (QUESTION_MARK.test(sentence) || TELL_ME[language].test(sentence)) && !COURTESY[language].test(sentence),
  );
}

export function amountsIn(text: string): readonly number[] {
  const found: number[] = [];
  let open = { end: -1, unit: 0 };
  const plain = text.normalize('NFKC').replaceAll(DATES, ' | ');
  for (const match of plain.matchAll(FIGURE)) {
    const { currency, digits = '', unit, money } = match.groups ?? {};
    const scale = unit === undefined ? 1 : [...scalesOf(unit.trim().toLowerCase())].reduce((all, one) => all * one, 1);
    const value = Math.round(Number(digits.replaceAll(',', '')) * scale);
    const joins = open.unit > value && plain.slice(open.end, match.index).trim() === '';
    if (joins) {
      found.push((found.pop() ?? 0) + value);
    } else if (currency !== undefined || unit !== undefined || money !== undefined || value >= 100) {
      found.push(value);
    }
    open = { end: match.index + match[0].length, unit: money === undefined && unit !== undefined ? scale : 0 };
  }
  return found;
}

function scalesOf(unit: string): readonly number[] {
  const whole = AMOUNT_UNITS[unit];
  return whole === undefined ? Array.from(unit).map((part) => AMOUNT_UNITS[part] ?? 1) : [whole];
}

export function derivable(amounts: readonly number[]): ReadonlySet<number> {
  let reached = new Set([0]);
  for (const amount of amounts) {
    reached = new Set([...reached].flatMap((sum) => [sum, sum + amount, sum - amount]));
  }
  return new Set([...reached].filter((sum) => sum > 0));
}
