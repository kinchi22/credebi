import { type Language } from './charts.ts';

export const SENTENCE_ENDS = /[.!?。！？\n]/u;

export const CLAIMS: Readonly<Record<Language, RegExp>> = {
  ko: /(?:등록|게시|기록|저장)(?:을|를|이)?\s?(?:완료|했|됐|되었|해\s?드렸|해\s?두었|하였|해\s?놓)/u,
  ja: /(?:登録|記帳|記録|保存|計上)(?:し|され|いたし)?(?:ました|ています|ておきました|済み|完了)/u,
  en: /^\W*(?:posted|saved|recorded|booked|logged)\b|\b(?:i(?:['’]ve| have)?(?: just)?|has been|have been|is now|is already|was|successfully) (?:posted|saved|recorded|added|booked|logged|registered)\b/iu,
};

export const NOT_A_CLAIM: Readonly<Record<Language, RegExp>> = {
  ko: /않|아직|아니|없|못|수 있|려면|하면|되면/u,
  ja: /ません|まだ|ない|できます|すると|れば/u,
  en: /\bnot\b|n['’]t\b|\bnothing\b|\byet\b|\bonce\b|\bwhen\b|\bif\b|\bto be\b|\bcan\b|\bbefore\b|\buntil\b/iu,
};

export const ABOUT_EARLIER: Readonly<Record<Language, RegExp>> = {
  ko: /이미/u,
  ja: /すでに|既に/u,
  en: /\balready\b|\byou\b/iu,
};

export const ASKS_AMOUNT: Readonly<Record<Language, RegExp>> = {
  ko: /얼마|금액/u,
  ja: /いくら|金額/u,
  en: /how much|amount/iu,
};

export const AMOUNT_QUESTIONS: Readonly<Record<Language, string>> = {
  ko: '얼마였나요?',
  ja: 'いくらでしたか？',
  en: 'How much was it?',
};
