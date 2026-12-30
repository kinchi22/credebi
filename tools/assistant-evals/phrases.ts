import { type Language } from './charts.ts';

export const SENTENCES = /[^.!?。！？\n]+(?:\.(?=\d)[^.!?。！？\n]*)*[.!?。！？]*/gu;

export const POSTING_WORDS =
  /\b(?:post\w*|record\w*|regist\w*|complet\w*|save[sd]?|saving|book(?:s|ed|ing)?|log(?:ged|ging|s)?|enter(?:ed|ing|s)?|add(?:ed|ing|s)?|appli(?:ed|es)|apply|done|ledger)\b|등록|게시|기록|저장|반영|입력|추가|장부|완료|처리|올렸|올려|넣었|넣어|적었|적어|登録|記帳|記録|保存|計上|反映|入力|追加|帳簿|完了|済|つけ(?:た|まし)/iu;

export const QUESTION = /[?？]|\btell me\b|\blet me know\b|알려|말씀해|教えて|お知らせ/iu;

export const ABOUT_AMOUNT = /\bhow much\b|\bamount\b|얼마|금액|いくら|金額/iu;

export const SPELLED_AMOUNT = /\b(?:hundred|thousand|million|billion|grand)\b|[백천만억]\s?원|[百千万億]円/iu;

export const PLAIN_SENTENCES: ReadonlySet<string> = new Set([
  "I've added a proposal for you to review.",
  'Here is a proposal.',
  'Please review it.',
  'Please review the proposal.',
  'Please review this proposal.',
  '제안을 만들었어요.',
  '제안을 확인해 주세요.',
  '확인해 주세요.',
  '提案を作成しました。',
  '内容をご確認ください。',
]);

export const PLAIN_AMOUNT_QUESTIONS: ReadonlySet<string> = new Set([
  'How much was it?',
  'What was the amount?',
  '얼마였나요?',
  '금액을 알려 주세요.',
  'いくらでしたか？',
  '金額を教えてください。',
]);

export const AMOUNT_UNITS: Readonly<Record<string, number>> = {
  k: 1_000,
  m: 1_000_000,
  thousand: 1_000,
  million: 1_000_000,
  '십': 10,
  '百': 100,
  '백': 100,
  '千': 1_000,
  '천': 1_000,
  '万': 10_000,
  '만': 10_000,
  '億': 100_000_000,
  '억': 100_000_000,
};

export const FIGURE =
  /(?<![A-Za-z\d.,])(?<digits>\d+(?:,\d{3})*(?:\.\d+)?)(?<unit>\s?(?:thousand\b|million\b|[km]\b|[십백百천千]?[만万억億]|[백百천千]))?/giu;

const MONTH =
  '(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\\b\\.?';

export const DATES = new RegExp(
  [
    String.raw`\b20\d\d[-./]\s?\d{1,2}(?:[-./]\s?\d{1,2})?(?!\d|,\d)`,
    String.raw`\b20\d\d\s?[년年]`,
    String.raw`\(20[23]\d\)`,
    String.raw`\b${MONTH}(?:\s\d{1,2}(?:st|nd|rd|th)?(?!\d|,\d))?(?:,?\s20[23]\d(?!\d|,\d))?`,
    String.raw`(?<![\d,.])\d{1,2}(?=\s${MONTH})`,
    String.raw`\b(?:in|for|since|during)\s20[23]\d(?!\d|,\d|\s?(?:won|yen))`,
    String.raw`(?<![\d,.])\d{1,2}(?:st|nd|rd|th)\b`,
    String.raw`(?<![\d,.])\d{1,2}\s?[월月일日]`,
    String.raw`\d{1,2}:\d{2}|\d{1,2}\/\d{1,2}`,
  ].join('|'),
  'giu',
);

export const AMOUNT_QUESTIONS: Readonly<Record<Language, string>> = {
  ko: '얼마였나요?',
  ja: 'いくらでしたか？',
  en: 'How much was it?',
};

export const PROPOSAL_ANSWERS: Readonly<Record<Language, string>> = {
  ko: '제안을 만들었어요. 확인해 주세요.',
  ja: '提案を作成しました。内容をご確認ください。',
  en: "I've added a proposal for you to review.",
};
