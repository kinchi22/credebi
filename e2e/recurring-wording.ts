import { type Language } from './language';

type Wording = {
  readonly button: string;
  readonly counted: string;
  readonly frequentTab: string;
  readonly recurringTab: string;
  readonly monthly: string;
  readonly yearly: string;
  readonly days: readonly [overdue: string, today: string, nextYear: string];
  readonly overdue: string;
  readonly today: string;
  readonly add: string;
  readonly addTitle: string;
  readonly repeat: string;
  readonly repeats: readonly [string, string, string];
  readonly firstDay: string;
  readonly weekendGroup: string;
  readonly weekends: readonly [string, string, string];
  readonly monthEndGroup: string;
  readonly monthEnds: readonly [string, string];
  readonly monthHint: string;
  readonly yearHint: string;
  readonly actions: string;
  readonly manage: string;
};

export const WORDING: Readonly<Record<Exclude<Language, 'en'>, Wording>> = {
  ko: {
    button: '\uC790\uC8FC \u00B7 \uBC18\uBCF5 \uAC70\uB798',
    counted: '\uC790\uC8FC \u00B7 \uBC18\uBCF5 \uAC70\uB798, \uB4F1\uB85D\uD560 \uAC70\uB798 2\uAC74',
    frequentTab: '\uC790\uC8FC \uC4F0\uB294 \uAC70\uB798',
    recurringTab: '\uBC18\uBCF5 \uAC70\uB798',
    monthly: '\uB9E4\uC6D4',
    yearly: '\uB9E4\uB144',
    days: ['11\uC6D4 5\uC77C', '12\uC6D4 10\uC77C', '2027\uB144 3\uC6D4 2\uC77C'],
    overdue: '\uC9C0\uB0A8',
    today: '\uC624\uB298',
    add: '\uCD94\uAC00',
    addTitle: '\uC790\uC8FC \uC4F0\uB294 \uAC70\uB798 \uCD94\uAC00',
    repeat: '\uBC18\uBCF5',
    repeats: ['\uBC18\uBCF5 \uC548 \uD568', '\uB9E4\uC6D4', '\uB9E4\uB144'],
    firstDay: '\uCCAB \uB0A0\uC9DC',
    weekendGroup: '\uC8FC\uB9D0\uC774\uBA74',
    weekends: ['\uADF8\uB300\uB85C', '\uC804 \uD3C9\uC77C', '\uB2E4\uC74C \uD3C9\uC77C'],
    monthEndGroup: '\uC6D4\uB9D0',
    monthEnds: ['\uAC19\uC740 \uB0A0\uC9DC', '\uADF8\uB2EC \uB9D0\uC77C'],
    monthHint: '\uB0B4\uC6A9\uC774 \uAC19\uC740 \uAC70\uB798\uAC00 \uC788\uC73C\uBA74 \uADF8 \uB2EC \uAC70\uB798\uB85C \uBD05\uB2C8\uB2E4.',
    yearHint: '\uB0B4\uC6A9\uC774 \uAC19\uC740 \uAC70\uB798\uAC00 \uC788\uC73C\uBA74 \uADF8 \uD574 \uAC70\uB798\uB85C \uBD05\uB2C8\uB2E4.',
    actions: '\uAC70\uB798 \uC791\uC5C5',
    manage: '\uAD00\uB9AC',
  },
  ja: {
    button: '\u3088\u304F\u4F7F\u3046\u30FB\u7E70\u308A\u8FD4\u3057',
    counted: '\u3088\u304F\u4F7F\u3046\u30FB\u7E70\u308A\u8FD4\u3057\u3001\u672A\u5165\u529B 2\u4EF6',
    frequentTab: '\u3088\u304F\u4F7F\u3046\u4ED5\u8A33',
    recurringTab: '\u7E70\u308A\u8FD4\u3057\u4ED5\u8A33',
    monthly: '\u6BCE\u6708',
    yearly: '\u6BCE\u5E74',
    days: ['11\u67085\u65E5', '12\u670810\u65E5', '2027\u5E743\u67082\u65E5'],
    overdue: '\u671F\u9650\u8D85\u904E',
    today: '\u4ECA\u65E5',
    add: '\u8FFD\u52A0',
    addTitle: '\u3088\u304F\u4F7F\u3046\u4ED5\u8A33\u3092\u8FFD\u52A0',
    repeat: '\u7E70\u308A\u8FD4\u3057',
    repeats: ['\u7E70\u308A\u8FD4\u3055\u306A\u3044', '\u6BCE\u6708', '\u6BCE\u5E74'],
    firstDay: '\u6700\u521D\u306E\u65E5\u4ED8',
    weekendGroup: '\u9031\u672B\u306E\u5834\u5408',
    weekends: ['\u305D\u306E\u307E\u307E', '\u524D\u306E\u5E73\u65E5', '\u6B21\u306E\u5E73\u65E5'],
    monthEndGroup: '\u6708\u672B',
    monthEnds: ['\u540C\u3058\u65E5', '\u6708\u306E\u672B\u65E5'],
    monthHint: '\u540C\u3058\u6458\u8981\u306E\u4ED5\u8A33\u304C\u3042\u308C\u3070\u3001\u305D\u306E\u6708\u306E\u5206\u3068\u307F\u306A\u3057\u307E\u3059\u3002',
    yearHint: '\u540C\u3058\u6458\u8981\u306E\u4ED5\u8A33\u304C\u3042\u308C\u3070\u3001\u305D\u306E\u5E74\u306E\u5206\u3068\u307F\u306A\u3057\u307E\u3059\u3002',
    actions: '\u4ED5\u8A33\u306E\u64CD\u4F5C',
    manage: '\u7BA1\u7406',
  },
};
