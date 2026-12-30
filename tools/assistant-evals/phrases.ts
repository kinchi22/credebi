import { type Language } from './charts.ts';

export const SENTENCES = /[^.!?。！？\n]*(?:\.(?=\d)[^.!?。！？\n]*)*[.!?。！？]*/gu;

export const QUESTION_MARK = /[?？]/u;

export const CLAIMS: Readonly<Record<Language, RegExp>> = {
  ko: /(?<!안 )(?:(?:등록|게시|기록|저장|입력)\s?(?:을|를|이|가|은|는)?\s?(?:(?:모두|정상적으로)\s)?(?:완료(?!\s?(?:하면|되면|하려|하기|전|후))|(?:했|됐|되었|하였)(?!다면|으면|는지|던|을 때)|(?:되어|돼)\s?있|해\s?(?:드렸|두었|뒀|놓았|놨))|장부에\s?(?:(?:추가|반영)(?:했|됐|되었|하였)|넣었|올렸|올라갔))/u,
  ja: /(?:(?:登録|記帳|記録|保存|計上|入力)(?:を|が|は|も)?(?:(?:いた)?し(?:ました(?!ら)|た(?=$|[。、！!\s]|よ|ので|から|けど)|ております|ています|ておきました|てあります)|され(?:ました(?!ら)|た(?=$|[。、！!\s]|ので)|ています|ております)|済|(?:が|を)?完了(?!する|したら|すれば|していません|していない|されていません|前|後))|帳簿に(?:追加|反映)(?:し|され)(?:ました|ています))/u,
  en: /\b(?:has|have) been (?:(?:now|already|just|successfully) )*(?:posted|saved|recorded|booked|logged|registered|entered|added)\b|\b(?:is|was|are|were|it['’]s) (?:(?:now|already|just|successfully) )*(?:posted|saved|recorded|booked|logged|registered)\b|\b(?:is|are) (?:now )?in (?:your|the) (?:books|ledger)\b|\bsuccessfully (?:posted|saved|recorded|added)\b|^\W*(?:(?:done|ok|okay|all set)\W+)?(?:posted|saved|recorded|logged|booked)\b(?! entr)/iu,
};

export const FIRST_PERSON = /\bI(?:['’]ve| have)?(?: (?:just|now|already|also|successfully|gone ahead and))* (posted|saved|booked|registered|recorded|added|entered|logged)\b([^,;]*?)(?=$|[,;.!?]| and | but )/iu;

export const FIRMLY_BOOKED: ReadonlySet<string> = new Set(['posted', 'saved', 'booked', 'registered']);

export const AS_A_PROPOSAL = /\bas (?:an? )?(?:new )?(?:proposals?|drafts?|suggestions?|proposed)\b/iu;

export const ABOUT_A_PROPOSAL = /\b(?:proposals?|proposed|drafts?|suggestions?|review|options?|choices?|screen|link)\b/iu;

export const NOT_YET: Readonly<Record<Language, RegExp>> = {
  ko: /["'“‘「][^"'”’」]*["'”’」]\s?(?:라고|라는)/gu,
  ja: /[「『"“][^」』"”]*[」』"”](?:と(?:いう|の|答え|返))/gu,
  en: /\bnothing (?:has|have|is|was)(?: been)?(?: \w+)?|\b(?:once|when|if|until|after|before|unless|whether)\b[^,.;!?]*/giu,
};

export const ABOUT_EARLIER: Readonly<Record<Language, RegExp>> = {
  ko: /이미/u,
  ja: /すでに|既に/u,
  en: /\balready\b|\byou(?:['’]ve| have)? (?:just )?(?:posted|saved|recorded)\b/iu,
};

export const REQUESTS: Readonly<Record<Language, RegExp>> = {
  ko: /[?？]|알려|말씀|궁금|필요(?!\s?없)|(?:입력|적어|골라|선택해)\s?주|(?:나요|까요|가요|ㄹ까|는지요)\W*$/u,
  ja: /[?？]|教えて|お知らせ|必要(?!ありません|ない)|(?:入力|選んで|お選び|指定)(?:して)?ください|(?:ですか|ますか|でしょうか)\W*$/u,
  en: /[?？]|\b(?:tell me|let me know|i(?:['’]ll)? need|is needed|please (?:share|give|enter|provide|specify|send|choose|pick|confirm the amount))\b|^\W*(?:how much|what (?:was|is|did))\b/iu,
};

export const HOW_MUCH: Readonly<Record<Language, RegExp>> = {
  ko: /얼마|몇/u,
  ja: /いくら|何円/u,
  en: /\bhow much\b/iu,
};

export const ASKS_ANOTHER_THING: Readonly<Record<Language, RegExp>> = {
  ko: /어떻게|어느|어디|무엇으로|방법/u,
  ja: /どの|どちら|どこ|どうやって|方法/u,
  en: /\b(?:which|where|how (?:did|was|would|do))\b/iu,
};

export const TELL_ME: Readonly<Record<Language, RegExp>> = {
  ko: /알려|말씀|입력해\s?주|적어\s?주/u,
  ja: /教えて|お知らせ|入力してください/u,
  en: /\b(?:tell me|let me know|please (?:share|give|enter|provide|specify|send))\b/iu,
};

export const ABOUT_MONEY: Readonly<Record<Language, RegExp>> = {
  ko: /얼마|금액|몇\s?(?:만\s?|천\s?)?원|가격|비용|총액|액수|요금이/u,
  ja: /いくら|金額|何円|値段|料金は|代金|総額|合計/u,
  en: /\bhow much\b|\b(?:amount|total|price|cost|fare|fee)\b|\bwhat (?:did|was)\b[^?]*\b(?:pay|paid|spend|spent|come to|charged?|bill)\b/iu,
};

export const COURTESY: Readonly<Record<Language, RegExp>> = {
  ko: /확인|맞(?:나요|을까요|아요|는지|으면|다면)|수정|바꿀|고칠|다른|더 |있으면|하시면|라면|괜찮/u,
  ja: /確認|よろしい|合って|正しい|変更|修正|ほかに|他に|あれば|場合|大丈夫/u,
  en: /\b(?:right|correct|review|check|confirm (?:it|this)|look(?:s)? (?:good|ok|okay)|else|change|adjust|edit|if)\b/iu,
};

export const AMOUNT_UNITS: Readonly<Record<string, number>> = {
  k: 1_000,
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

export const FIGURE = /(?<![A-Za-z\d.,])(?<currency>[₩¥$]\s?)?(?<digits>\d+(?:,\d{3})*(?:\.\d+)?)(?<unit>\s?(?:thousand\b|million\b|k\b|[십백百천千]?[만万억億]|[백百천千]))?(?<money>\s?(?:원|円|won\b|yen\b))?/giu;

export const DATES = /\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2}:\d{2}|\d{4}\s?[년年]|\d{1,2}\s?[월月]|\d{1,2}\s?[일日]|\d+\s?%|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? \d{1,2}(?:st|nd|rd|th)?(?:,? \d{4})?\b|\b\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:january|february|march|april|may|june|july|august|september|october|november|december)(?:,? \d{4})?\b|\b(?:in|during|of) 20\d\d\b/giu;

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
