export type Leaf = { readonly name: string; readonly total: number };
export type Row = Leaf & { readonly accounts?: readonly Leaf[] };
export type Kind = 'expense' | 'revenue' | 'asset' | 'liability' | 'net';
export type Section = { readonly kind: Exclude<Kind, 'net'>; readonly totalLabel: string; readonly total: number; readonly rows: readonly Row[] };
export type Report = { readonly title: string; readonly left: Section; readonly right: Section; readonly result: string };

const group = (name: string, ...accounts: readonly (readonly [string, number])[]): Row => ({
  name,
  total: accounts.reduce((sum, [, total]) => sum + total, 0),
  accounts: accounts.map(([leaf, total]) => ({ name: leaf, total })),
});
const leaf = (name: string, total: number): Row => ({ name, total });
const section = (kind: Section['kind'], totalLabel: string, ...rows: readonly Row[]): Section => ({
  kind,
  totalLabel,
  rows,
  total: rows.reduce((sum, row) => sum + row.total, 0),
});

const LONG = '회사 법인카드로 먼저 결제하고 나중에 정산받는 출장 및 접대 관련 비용';

export const REPORTS: Readonly<Record<string, Report>> = {
  'income-typical': {
    title: 'Income statement',
    result: 'Net income',
    left: section(
      'expense',
      'Total expenses',
      group('식비', ['식료품', 412_300], ['외식', 286_500], ['카페', 58_200]),
      group('주거', ['월세', 850_000], ['관리비', 142_000], ['통신비', 66_000]),
      leaf('교통비', 94_600),
      leaf('의료비', 38_000),
      leaf('경조사', 100_000),
      leaf('구독', 29_900),
    ),
    right: section('revenue', 'Total revenue', leaf('급여', 3_850_000), leaf('중고 판매', 45_000), leaf('이자', 12_430)),
  },
  'income-edge': {
    title: 'Income statement',
    result: 'Net income',
    left: section(
      'expense',
      'Total expenses',
      group('여행', ['항공권 환불', -320_000], ['숙박', 180_000]),
      group('사업', [LONG, 48_250_000], ['임차료', 1_234_567_890]),
      leaf(LONG, 912_345_678),
      leaf('의료비', 0),
      leaf('교통비', 94_600),
    ),
    right: section('revenue', 'Total revenue', leaf('급여', 3_850_000), leaf('이자', 12)),
  },
  'balance-typical': {
    title: 'Assets and liabilities',
    result: 'Net worth',
    left: section(
      'asset',
      'Total assets',
      leaf('현금', 32_000),
      group('은행', ['주거래 통장', 4_210_500], ['비상금', 10_000_000], ['여행 적금', 2_400_000]),
      group('투자', ['국내 주식', 18_320_000], ['연금저축', 24_600_000]),
      leaf('전세보증금', 180_000_000),
    ),
    right: section(
      'liability',
      'Total liabilities',
      group('카드', ['신용카드', 1_284_300], ['교통카드', 62_400]),
      leaf('전세자금대출', 96_000_000),
    ),
  },
  'balance-edge': {
    title: 'Assets and liabilities',
    result: 'Net worth',
    left: section(
      'asset',
      'Total assets',
      leaf('현금', 32_000),
      group('은행', ['마이너스 통장', -8_400_000], ['주거래 통장', 4_210_500]),
      leaf('주택', 1_520_000_000),
      leaf('선불카드', 0),
    ),
    right: section(
      'liability',
      'Total liabilities',
      leaf('신용카드 (초과 납부)', -52_000),
      leaf(LONG, 34_000_000),
      leaf('주택담보대출', 1_612_000_000),
    ),
  },
};
