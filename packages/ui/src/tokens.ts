export const palette = {
  mint: '#2FD0A2',
  'mint-pale': '#DBF3EB',
  'mint-wash': '#E6F9F4',
  'mint-wash-hover': '#E0F8F1',
  'mint-deep': '#0B7A5E',
  'mint-deeper': '#09644D',
  ink: '#0B2B2A',
  'ink-raised': '#133F3C',
  'ink-mid': '#103735',
  mist: '#F2F8F5',
  'mist-pale': '#F6FAF8',
  frost: '#EAF7F2',
  white: '#FFFFFF',
  slate: '#4A6461',
  sage: '#9FC4BC',
  fog: '#E1ECE8',
  'mint-fog': '#DCF0E9',
  steel: '#78948F',
  rust: '#B4400F',
  ochre: '#A15C00',
  cobalt: '#2B63B8',
  gold: '#7F6500',
  pewter: '#747775',
  azure: '#4285F4',
  leaf: '#34A853',
  amber: '#FBBC05',
  scarlet: '#EA4335',
  brown: '#8A5A44',
  'brown-pale': '#ECE5E1',
  violet: '#6A4FC2',
  'violet-pale': '#E7E3F5',
  teal: '#1D7894',
  'teal-pale': '#DBE9EE',
  lime: '#5E8A12',
  'lime-pale': '#E5ECD9',
  magenta: '#B03C78',
  'magenta-pale': '#F2E0E9',
  'magenta-deep': '#6E1746',
  'lime-deep': '#557D10',
  'lime-deeper': '#36520A',
  'mint-deepest': '#053F30',
  'lime-soft': '#B9CF8F',
  'magenta-soft': '#E0A9C5',
} as const;

export type PaletteColor = keyof typeof palette;

export const semanticColors = {
  surface: 'white',
  ground: 'mist',
  text: 'ink',
  'text-muted': 'slate',
  'text-on-dark': 'frost',
  'text-muted-on-dark': 'sage',
  'ground-dark': 'ink',
  'ground-dark-raised': 'ink-raised',
  'ground-dark-hover': 'ink-mid',
  'surface-hover': 'mist-pale',
  'surface-chosen': 'mint-pale',
  'surface-selected': 'mint-wash',
  'surface-selected-hover': 'mint-wash-hover',
  accent: 'mint',
  'accent-text': 'mint-deep',
  'accent-text-hover': 'mint-deeper',
  border: 'fog',
  badge: 'fog',
  'type-asset': 'brown',
  'type-asset-tint': 'brown-pale',
  'type-liability': 'violet',
  'type-liability-tint': 'violet-pale',
  'type-equity': 'teal',
  'type-equity-tint': 'teal-pale',
  'type-revenue': 'lime',
  'type-revenue-tint': 'lime-pale',
  'type-expense': 'magenta',
  'type-expense-tint': 'magenta-pale',
  'bar-mark': 'ink',
  'bar-asset': 'brown',
  'bar-liability': 'violet',
  'bar-equity': 'teal',
  'bar-expense': 'magenta',
  'bar-expense-soft': 'magenta-soft',
  'bar-expense-track': 'magenta-pale',
  'bar-expense-over': 'magenta-deep',
  'bar-revenue': 'lime-deep',
  'bar-revenue-soft': 'lime-soft',
  'bar-revenue-track': 'lime-pale',
  'bar-revenue-over': 'lime-deeper',
  'bar-net': 'mint-deep',
  'bar-net-track': 'mint-pale',
  'bar-net-over': 'mint-deepest',
  'band-suggested': 'mint-fog',
  skeleton: 'fog',
  'border-control': 'steel',
  danger: 'rust',
  warning: 'ochre',
  focus: 'mint-deep',
  'focus-on-dark': 'mint',
  debit: 'cobalt',
  credit: 'gold',
  'border-google': 'pewter',
  'google-blue': 'azure',
  'google-green': 'leaf',
  'google-yellow': 'amber',
  'google-red': 'scarlet',
} as const satisfies Record<string, PaletteColor>;

export type SemanticColor = keyof typeof semanticColors;

export type TypeHue = {
  readonly color: PaletteColor;
  readonly tint: PaletteColor;
};

export type TypeHueName = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export const typeHues: Readonly<Record<TypeHueName, TypeHue>> = {
  asset: { color: 'brown', tint: 'brown-pale' },
  liability: { color: 'violet', tint: 'violet-pale' },
  equity: { color: 'teal', tint: 'teal-pale' },
  revenue: { color: 'lime', tint: 'lime-pale' },
  expense: { color: 'magenta', tint: 'magenta-pale' },
};

export type ColorPair = {
  readonly foreground: PaletteColor;
  readonly background: PaletteColor;
};

export const TEXT_MINIMUM = 4.5;

export const CONTROL_EDGE_MINIMUM = 3;

export const ICON_MINIMUM = 3;

export const GRAPHIC_MINIMUM = 3;

export const DIFFERENCE_MINIMUM = 20;

export const textPairs: readonly ColorPair[] = [
  { foreground: 'ink', background: 'white' },
  { foreground: 'slate', background: 'white' },
  { foreground: 'mint-deep', background: 'white' },
  { foreground: 'mint-deeper', background: 'white' },
  { foreground: 'rust', background: 'white' },
  { foreground: 'ochre', background: 'white' },
  { foreground: 'cobalt', background: 'white' },
  { foreground: 'gold', background: 'white' },
  { foreground: 'magenta', background: 'white' },
  { foreground: 'lime-deep', background: 'white' },
  { foreground: 'ink', background: 'mist' },
  { foreground: 'slate', background: 'mist' },
  { foreground: 'mint-deep', background: 'mist' },
  { foreground: 'mint-deeper', background: 'mist' },
  { foreground: 'rust', background: 'mist' },
  { foreground: 'ochre', background: 'mist' },
  { foreground: 'cobalt', background: 'mist' },
  { foreground: 'gold', background: 'mist' },
  { foreground: 'magenta', background: 'mist' },
  { foreground: 'lime-deep', background: 'mist' },
  { foreground: 'frost', background: 'ink' },
  { foreground: 'sage', background: 'ink' },
  { foreground: 'frost', background: 'ink-raised' },
  { foreground: 'sage', background: 'ink-raised' },
  { foreground: 'frost', background: 'ink-mid' },
  { foreground: 'sage', background: 'ink-mid' },
  { foreground: 'ink', background: 'mint' },
  { foreground: 'white', background: 'rust' },
  { foreground: 'white', background: 'magenta' },
  { foreground: 'white', background: 'magenta-deep' },
  { foreground: 'white', background: 'lime-deep' },
  { foreground: 'white', background: 'lime-deeper' },
  { foreground: 'white', background: 'mint-deep' },
  { foreground: 'white', background: 'mint-deepest' },
  { foreground: 'ink', background: 'mint-fog' },
  { foreground: 'slate', background: 'fog' },
  { foreground: 'ink', background: 'mist-pale' },
  { foreground: 'slate', background: 'mist-pale' },
  { foreground: 'cobalt', background: 'mist-pale' },
  { foreground: 'gold', background: 'mist-pale' },
  { foreground: 'ochre', background: 'mist-pale' },
  { foreground: 'ink', background: 'mint-pale' },
  { foreground: 'ink', background: 'mint-wash' },
  { foreground: 'slate', background: 'mint-wash' },
  { foreground: 'cobalt', background: 'mint-wash' },
  { foreground: 'gold', background: 'mint-wash' },
  { foreground: 'ink', background: 'mint-wash-hover' },
  { foreground: 'slate', background: 'mint-wash-hover' },
  { foreground: 'cobalt', background: 'mint-wash-hover' },
  { foreground: 'gold', background: 'mint-wash-hover' },
  ...Object.values(typeHues).flatMap(({ tint }): ColorPair[] => [
    { foreground: 'ink', background: tint },
    { foreground: 'slate', background: tint },
    { foreground: 'mint-deeper', background: tint },
  ]),
];

export const controlEdgePairs: readonly ColorPair[] = [
  { foreground: 'steel', background: 'white' },
  { foreground: 'steel', background: 'mist' },
  { foreground: 'mint-deep', background: 'white' },
  { foreground: 'mint-deep', background: 'mist' },
  { foreground: 'mint', background: 'ink' },
  { foreground: 'mint', background: 'ink-raised' },
  { foreground: 'mint', background: 'ink-mid' },
  { foreground: 'pewter', background: 'white' },
  { foreground: 'rust', background: 'white' },
  { foreground: 'mint-deep', background: 'mist-pale' },
  { foreground: 'mint-deep', background: 'mint-pale' },
  { foreground: 'mint-deep', background: 'mint-wash' },
  { foreground: 'mint-deep', background: 'mint-wash-hover' },
];

export const iconPairs: readonly ColorPair[] = [
  ...Object.values(typeHues).flatMap(({ color, tint }): ColorPair[] => [
    { foreground: color, background: tint },
    { foreground: color, background: 'mist-pale' },
  ]),
  { foreground: 'white', background: 'rust' },
];

export const graphicPairs: readonly ColorPair[] = Object.values(typeHues).map(
  ({ color }): ColorPair => ({ foreground: color, background: 'white' }),
);

export type TypeStep = {
  readonly fontFamily: FontFamily;
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly fontWeight: 400 | 600;
  readonly letterSpacing?: string;
  readonly caps: boolean;
  readonly tabularNumerals: boolean;
};

export type FontFamily = 'IBM Plex Sans' | 'IBM Plex Mono';

export const fontFaces = {
  sans: 'IBM Plex Sans',
  mono: 'IBM Plex Mono',
} as const satisfies Record<string, FontFamily>;

export type ScriptLanguage = 'ko' | 'ja';

const scriptFaces: Readonly<Record<ScriptLanguage, readonly string[]>> = {
  ko: ['Apple SD Gothic Neo', 'Malgun Gothic'],
  ja: ['Hiragino Sans', 'Yu Gothic'],
};

export type TypeStepName =
  | 'display'
  | 'h1'
  | 'h2'
  | 'title'
  | 'body'
  | 'body-sm'
  | 'body-dense'
  | 'label'
  | 'figure'
  | 'figure-sm'
  | 'date';

export const typeScale: Readonly<Record<TypeStepName, TypeStep>> = {
  display: {
    fontFamily: fontFaces.sans,
    fontSize: 32,
    lineHeight: 40,
    fontWeight: 600,
    letterSpacing: '-0.01em',
    caps: false,
    tabularNumerals: false,
  },
  h1: {
    fontFamily: fontFaces.sans,
    fontSize: 22,
    lineHeight: 30,
    fontWeight: 600,
    letterSpacing: '-0.015em',
    caps: false,
    tabularNumerals: false,
  },
  h2: {
    fontFamily: fontFaces.sans,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: 600,
    caps: false,
    tabularNumerals: false,
  },
  title: {
    fontFamily: fontFaces.sans,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: 600,
    letterSpacing: '-0.005em',
    caps: false,
    tabularNumerals: false,
  },
  body: {
    fontFamily: fontFaces.sans,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 400,
    caps: false,
    tabularNumerals: false,
  },
  'body-sm': {
    fontFamily: fontFaces.sans,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 400,
    caps: false,
    tabularNumerals: false,
  },
  'body-dense': {
    fontFamily: fontFaces.sans,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: 400,
    caps: false,
    tabularNumerals: false,
  },
  label: {
    fontFamily: fontFaces.sans,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: 600,
    letterSpacing: '0.04em',
    caps: true,
    tabularNumerals: false,
  },
  figure: {
    fontFamily: fontFaces.mono,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 400,
    caps: false,
    tabularNumerals: true,
  },
  'figure-sm': {
    fontFamily: fontFaces.mono,
    fontSize: 12,
    lineHeight: 20,
    fontWeight: 400,
    caps: false,
    tabularNumerals: true,
  },
  date: {
    fontFamily: fontFaces.mono,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: 400,
    caps: false,
    tabularNumerals: true,
  },
};

export const breakpoints = {
  wide: 720,
  split: 1280,
} as const satisfies Record<string, number>;

export const containerWidths = {
  list: 640,
} as const satisfies Record<string, number>;

export type RadiusName = 'control' | 'panel' | 'card';

export const radii: Readonly<Record<RadiusName, number>> = {
  control: 6,
  panel: 8,
  card: 12,
};

export const controlHeight = 36;

export const controlFontSize = 16;

export const textSizeTokens: Readonly<Record<'control', number>> = {
  control: controlFontSize,
};

export type ShadowLayer = {
  readonly offsetY: number;
  readonly blur: number;
  readonly opacity: number;
};

export type Shadow = {
  readonly tint: PaletteColor;
  readonly layers: readonly ShadowLayer[];
};

export type ShadowName = 'lift' | 'lift-card';

export const shadows: Readonly<Record<ShadowName, Shadow>> = {
  lift: {
    tint: 'ink',
    layers: [
      { offsetY: 1, blur: 2, opacity: 0.05 },
      { offsetY: 1, blur: 3, opacity: 0.04 },
    ],
  },
  'lift-card': {
    tint: 'ink',
    layers: [
      { offsetY: 1, blur: 2, opacity: 0.05 },
      { offsetY: 12, blur: 32, opacity: 0.08 },
    ],
  },
};

const ROOT_FONT_SIZE = 16;

const px = (value: number): string => `${String(value)}px`;

const HEX_COLOR = /^#[0-9a-f]{6}$/iu;

export function rgbChannels(color: string): readonly [number, number, number] {
  if (!HEX_COLOR.test(color)) {
    throw new Error(`Expected a colour as #RRGGBB, got ${color}`);
  }
  const rgb = Number.parseInt(color.slice(1), 16);
  return [(rgb >> 16) & 0xff, (rgb >> 8) & 0xff, rgb & 0xff];
}

function shadowValue({ tint, layers }: Shadow): string {
  const channels = rgbChannels(palette[tint]).map(String).join(' ');
  return layers
    .map(
      (layer) =>
        `0 ${px(layer.offsetY)} ${px(layer.blur)} rgb(${channels} / ${String(layer.opacity)})`,
    )
    .join(', ');
}

const fontVariable = (family: FontFamily): string =>
  `--font-${family.toLowerCase().replaceAll(' ', '-')}`;

const SCRIPT_ORDER: Readonly<Record<ScriptLanguage, readonly ScriptLanguage[]>> = {
  ko: ['ko', 'ja'],
  ja: ['ja', 'ko'],
};

export function fontDeclarations(first: ScriptLanguage): Readonly<Record<string, string>> {
  const fallbacks = SCRIPT_ORDER[first].flatMap((language) =>
    scriptFaces[language].map((family) => `"${family}"`),
  );
  return Object.fromEntries(
    Object.entries(fontFaces).map(([role, family]): [string, string] => [
      `--font-${role}`,
      [`var(${fontVariable(family)})`, ...fallbacks].join(', '),
    ]),
  );
}

function typeDeclarations(name: string, step: TypeStep): Record<string, string> {
  const declarations: Record<string, string> = {
    [`--text-${name}`]: `${String(step.fontSize)}px`,
    [`--text-${name}--line-height`]: `${String(step.lineHeight)}px`,
    [`--text-${name}--font-weight`]: String(step.fontWeight),
  };
  if (step.letterSpacing !== undefined) {
    declarations[`--text-${name}--letter-spacing`] = step.letterSpacing;
  }
  return declarations;
}

export function themeDeclarations(): Readonly<Record<string, string>> {
  const colors = Object.entries(semanticColors).map(
    ([role, color]): [string, string] => [`--color-${role}`, palette[color]],
  );
  const faces = Object.entries(fontDeclarations('ko'));
  const type = Object.entries(typeScale).flatMap(([name, step]) =>
    Object.entries(typeDeclarations(name, step)),
  );
  const widths = Object.entries(breakpoints).map(([name, width]): [string, string] => [
    `--breakpoint-${name}`,
    `${String(width / ROOT_FONT_SIZE)}rem`,
  ]);
  const containers = Object.entries(containerWidths).map(([name, width]): [string, string] => [
    `--container-${name}`,
    `${String(width / ROOT_FONT_SIZE)}rem`,
  ]);
  const corners = Object.entries(radii).map(([name, radius]): [string, string] => [
    `--radius-${name}`,
    px(radius),
  ]);
  const sizes = Object.entries(textSizeTokens).map(([name, size]): [string, string] => [
    `--text-${name}`,
    px(size),
  ]);
  const lifts = Object.entries(shadows).map(([name, shadow]): [string, string] => [
    `--shadow-${name}`,
    shadowValue(shadow),
  ]);
  return Object.fromEntries([
    ...colors,
    ...faces,
    ...type,
    ...widths,
    ...containers,
    ...corners,
    ...lifts,
    ['--height-control', px(controlHeight)],
    ...sizes,
  ]);
}
