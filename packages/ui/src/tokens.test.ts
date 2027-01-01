import { describe, expect, it } from 'vitest';
import { colorDifference, contrastRatio } from './contrast';
import {
  breakpoints,
  containerWidths,
  CONTROL_EDGE_MINIMUM,
  controlEdgePairs,
  controlFontSize,
  controlHeight,
  DIFFERENCE_MINIMUM,
  fontDeclarations,
  fontFaces,
  GRAPHIC_MINIMUM,
  graphicPairs,
  ICON_MINIMUM,
  iconPairs,
  palette,
  radii,
  rgbChannels,
  semanticColors,
  shadows,
  TEXT_MINIMUM,
  textPairs,
  textSizeTokens,
  themeDeclarations,
  typeHues,
  typeScale,
} from './tokens';

const ratio = (foreground: keyof typeof palette, background: keyof typeof palette): number =>
  contrastRatio(palette[foreground], palette[background]);

describe('the declared pairs', () => {
  it.each(textPairs.map((pair) => [pair.foreground, pair.background] as const))(
    'reads %s text on %s at WCAG AA or better',
    (foreground, background) => {
      expect(ratio(foreground, background)).toBeGreaterThanOrEqual(TEXT_MINIMUM);
    },
  );

  it.each(controlEdgePairs.map((pair) => [pair.foreground, pair.background] as const))(
    'shows a %s control edge on %s at 3:1 or better',
    (foreground, background) => {
      expect(ratio(foreground, background)).toBeGreaterThanOrEqual(CONTROL_EDGE_MINIMUM);
    },
  );

  it.each(iconPairs.map((pair) => [pair.foreground, pair.background] as const))(
    'draws a %s icon on %s at 3:1 or better',
    (foreground, background) => {
      expect(ratio(foreground, background)).toBeGreaterThanOrEqual(ICON_MINIMUM);
    },
  );

  it.each(graphicPairs.map((pair) => [pair.foreground, pair.background] as const))(
    'draws a %s graphic on %s at 3:1 or better',
    (foreground, background) => {
      expect(ratio(foreground, background)).toBeGreaterThanOrEqual(GRAPHIC_MINIMUM);
    },
  );

  it('declares each type colour as a graphic on white', () => {
    expect(graphicPairs).toEqual(
      Object.values(typeHues).map(({ color }) => ({ foreground: color, background: 'white' })),
    );
    expect(GRAPHIC_MINIMUM).toBe(3);
  });

  it('holds text to 4.5:1 and a control edge and an icon to 3:1, the AA thresholds', () => {
    expect(TEXT_MINIMUM).toBe(4.5);
    expect(CONTROL_EDGE_MINIMUM).toBe(3);
    expect(ICON_MINIMUM).toBe(3);
  });

  it('pairs every text colour with the grounds it is read on', () => {
    const foregroundsOn = (background: keyof typeof palette): readonly string[] =>
      textPairs.filter((pair) => pair.background === background).map((pair) => pair.foreground);

    expect(foregroundsOn('white')).toEqual(
      expect.arrayContaining([
        'ink',
        'slate',
        'mint-deep',
        'mint-deeper',
        'rust',
        'ochre',
        'cobalt',
        'gold',
        'magenta',
        'lime-deep',
      ]),
    );
    expect(foregroundsOn('mist')).toEqual(foregroundsOn('white'));
    expect(foregroundsOn('ink')).toEqual(['frost', 'sage']);
    expect(foregroundsOn('ink-raised')).toEqual(['frost', 'sage']);
    expect(foregroundsOn('ink-mid')).toEqual(['frost', 'sage']);
    expect(foregroundsOn('mint')).toEqual(['ink']);
    for (const fill of ['magenta', 'magenta-deep', 'lime-deep', 'lime-deeper', 'mint-deep', 'mint-deepest'] as const) {
      expect(foregroundsOn(fill)).toEqual(['white']);
    }
    expect(foregroundsOn('mint-fog')).toEqual(['ink']);
    expect(foregroundsOn('fog')).toEqual(['slate']);
    expect(foregroundsOn('mist-pale')).toEqual(['ink', 'slate', 'cobalt', 'gold', 'ochre']);
    expect(foregroundsOn('mint-wash')).toEqual(['ink', 'slate', 'cobalt', 'gold']);
    expect(foregroundsOn('mint-wash-hover')).toEqual(['ink', 'slate', 'cobalt', 'gold']);
    expect(foregroundsOn('mint-pale')).toEqual(['ink']);
    for (const { tint } of Object.values(typeHues)) {
      expect(foregroundsOn(tint)).toEqual(['ink', 'slate', 'mint-deeper']);
    }
  });

  it("draws each Account type's icon on its own tint and on a row under the pointer, and the Danger icon button's on danger", () => {
    expect(iconPairs).toEqual([
      ...Object.values(typeHues).flatMap(({ color, tint }) => [
        { foreground: color, background: tint },
        { foreground: color, background: 'mist-pale' },
      ]),
      { foreground: 'white', background: 'rust' },
    ]);
  });

  it('checks the control edge and the focus ring on every ground', () => {
    expect(controlEdgePairs).toEqual([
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
    ]);
  });
});

describe('the semantic tokens', () => {
  it('map each role onto the brand palette', () => {
    expect(semanticColors).toEqual({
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
    });
  });

  it("keeps Google's sign-in edge and the four colours of its G exactly as Google publishes them", () => {
    expect(palette[semanticColors['border-google']]).toBe('#747775');
    expect(palette[semanticColors['google-blue']]).toBe('#4285F4');
    expect(palette[semanticColors['google-green']]).toBe('#34A853');
    expect(palette[semanticColors['google-yellow']]).toBe('#FBBC05');
    expect(palette[semanticColors['google-red']]).toBe('#EA4335');
  });

  it('sets Debit in a blue and Credit in a gold that each read as text on the ground', () => {
    expect(palette[semanticColors.debit]).toBe('#2B63B8');
    expect(palette[semanticColors.credit]).toBe('#7F6500');
    expect(ratio(semanticColors.debit, semanticColors.ground)).toBeGreaterThanOrEqual(TEXT_MINIMUM);
    expect(ratio(semanticColors.credit, semanticColors.ground)).toBeGreaterThanOrEqual(TEXT_MINIMUM);
  });
});

const mixedInto = (
  base: keyof typeof palette,
  tint: keyof typeof palette,
  share: number,
): readonly number[] => {
  const [under, over] = [palette[base], palette[tint]].map(rgbChannels);
  return (under ?? [0, 0, 0]).map((channel, index) =>
    Math.round(channel * (1 - share) + (over?.[index] ?? 0) * share),
  );
};

describe('the hover fill on dark', () => {
  it('mixes 60% of ink-raised into ink', () => {
    expect(rgbChannels(palette['ink-mid'])).toEqual(mixedInto('ink', 'ink-raised', 0.6));
  });
});

describe('the light fills', () => {
  it('tints a selected Entry with 12% of mint mixed into white, and 15% under the pointer', () => {
    expect(rgbChannels(palette['mint-wash'])).toEqual(mixedInto('white', 'mint', 0.12));
    expect(rgbChannels(palette['mint-wash-hover'])).toEqual(mixedInto('white', 'mint', 0.15));
  });

  it('tints a row under the pointer with 70% of mist mixed into white', () => {
    expect(rgbChannels(palette['mist-pale'])).toEqual(mixedInto('white', 'mist', 0.7));
  });

  it('tints a chosen chip with 12% of mint mixed into mist, the ground it sits on', () => {
    expect(rgbChannels(palette['mint-pale'])).toEqual(mixedInto('mist', 'mint', 0.12));
  });
});

describe("the Income statement trend's soft bars", () => {
  it.each([
    ['bar-revenue-soft', '#B9CF8F', 3.13, 1.7],
    ['bar-expense-soft', '#E0A9C5', 2.69, 1.97],
  ] as const)('draws %s in %s, under the Net income line and on the panel', (role, value, underLine, onPanel) => {
    const bar = palette[semanticColors[role]];
    expect(bar).toBe(value);
    expect(contrastRatio(palette[semanticColors['accent-text']], bar)).toBeCloseTo(underLine, 2);
    expect(contrastRatio(bar, palette[semanticColors.surface])).toBeCloseTo(onPanel, 2);
  });
});

const TEXT_COLORS = [
  'ink',
  'slate',
  'mint-deep',
  'mint-deeper',
  'rust',
  'ochre',
  'cobalt',
  'gold',
] as const;

const difference = (one: keyof typeof palette, other: keyof typeof palette): number =>
  colorDifference(palette[one], palette[other]);

const PAST_BUDGET_TEXT_COLORS = [
  ['magenta', 'expense'],
  ['lime-deep', 'revenue'],
] as const;

describe('the Account type colours', () => {
  it('gives each Account type a colour and the tint it fills a Band with', () => {
    expect(typeHues).toEqual({
      asset: { color: 'brown', tint: 'brown-pale' },
      liability: { color: 'violet', tint: 'violet-pale' },
      equity: { color: 'teal', tint: 'teal-pale' },
      revenue: { color: 'lime', tint: 'lime-pale' },
      expense: { color: 'magenta', tint: 'magenta-pale' },
    });
    expect(
      Object.fromEntries(Object.values(typeHues).flatMap(({ color, tint }) => [
        [color, palette[color]],
        [tint, palette[tint]],
      ])),
    ).toEqual({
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
    });
  });

  it.each(Object.entries(typeHues))('mixes the %s tint as 16%% of its colour into white', (_type, { color, tint }) => {
    expect(rgbChannels(palette[tint])).toEqual(mixedInto('white', color, 0.16));
  });

  it('holds two colours apart at a difference of 20', () => {
    expect(DIFFERENCE_MINIMUM).toBe(20);
  });

  it.each(Object.entries(typeHues))(
    'keeps the %s colour apart from every text colour but a past Budget figure\'s, so it never reads as a Side, a warning or a danger',
    (_type, { color }) => {
      for (const text of TEXT_COLORS) {
        expect(difference(color, text), `${color} from ${text}`).toBeGreaterThanOrEqual(DIFFERENCE_MINIMUM);
      }
    },
  );

  it.each(PAST_BUDGET_TEXT_COLORS)(
    'writes a past Budget figure in %s, apart from every type colour but that of the %s',
    (text, own) => {
      for (const [type, { color }] of Object.entries(typeHues)) {
        if (type !== own) {
          expect(difference(color, text), `${color} from ${text}`).toBeGreaterThanOrEqual(DIFFERENCE_MINIMUM);
        }
      }
      expect(difference(typeHues[own].color, text)).toBeLessThan(DIFFERENCE_MINIMUM);
    },
  );

  it.each(Object.entries(typeHues))('keeps the %s colour apart from every other type colour', (type, { color }) => {
    for (const [other, hue] of Object.entries(typeHues)) {
      if (other !== type) {
        expect(difference(color, hue.color), `${color} from ${hue.color}`).toBeGreaterThanOrEqual(
          DIFFERENCE_MINIMUM,
        );
      }
    }
  });
});

describe('the breakpoints', () => {
  it('holds two breakpoints, wide at 720px and split at 1280px', () => {
    expect(breakpoints).toEqual({ wide: 720, split: 1280 });
  });
});

describe('the container widths', () => {
  it('holds one container width, the Entries list laying itself out from 640px of its own width', () => {
    expect(containerWidths).toEqual({ list: 640 });
  });
});

describe('the shapes', () => {
  it('rounds a control 6px, a panel 8px and the Sign in card 12px', () => {
    expect(radii).toEqual({ control: 6, panel: 8, card: 12 });
  });

  it('stands every control on a light ground 36px tall', () => {
    expect(controlHeight).toBe(36);
  });

  it('sets a typed control at 16px, the smallest size a phone does not zoom in on', () => {
    expect(controlFontSize).toBeGreaterThanOrEqual(16);
  });

  it('names the typed-control text size as the size-only text token control', () => {
    expect(textSizeTokens).toEqual({ control: controlFontSize });
  });

  it('lifts a panel faintly and the Sign in card a little deeper, both tinted from ink', () => {
    expect(shadows).toEqual({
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
    });
  });
});

describe('themeDeclarations', () => {
  it('sets IBM Plex Sans as the sans face and IBM Plex Mono as the mono face, from the fonts the app serves, falling back to system faces for Hangul, then kana', () => {
    const declarations = themeDeclarations();
    expect(declarations['--font-sans']).toBe(
      'var(--font-ibm-plex-sans), "Apple SD Gothic Neo", "Malgun Gothic", "Hiragino Sans", "Yu Gothic"',
    );
    expect(declarations['--font-mono']).toBe(
      'var(--font-ibm-plex-mono), "Apple SD Gothic Neo", "Malgun Gothic", "Hiragino Sans", "Yu Gothic"',
    );
  });

  it('declares each semantic colour at its palette value', () => {
    const declarations = themeDeclarations();
    expect(declarations['--color-surface']).toBe('#FFFFFF');
    expect(declarations['--color-text']).toBe('#0B2B2A');
    expect(declarations['--color-border-control']).toBe('#78948F');
    expect(declarations['--color-accent-text']).toBe('#0B7A5E');
    expect(declarations['--color-accent-text-hover']).toBe('#09644D');
  });

  it('declares no palette colour, so components can reach only a role', () => {
    const declarations = themeDeclarations();
    expect(declarations['--color-mint']).toBeUndefined();
    expect(declarations['--color-ink']).toBeUndefined();
  });

  it('declares size, line height and weight for every step of the type scale', () => {
    const declarations = themeDeclarations();
    for (const [name, step] of Object.entries(typeScale)) {
      expect(declarations[`--text-${name}`]).toBe(`${String(step.fontSize)}px`);
      expect(declarations[`--text-${name}--line-height`]).toBe(`${String(step.lineHeight)}px`);
      expect(declarations[`--text-${name}--font-weight`]).toBe(String(step.fontWeight));
    }
  });

  it('declares letter spacing only where a step sets it', () => {
    const declarations = themeDeclarations();
    expect(declarations['--text-display--letter-spacing']).toBe('-0.01em');
    expect(declarations['--text-h1--letter-spacing']).toBe('-0.015em');
    expect(declarations['--text-label--letter-spacing']).toBe('0.04em');
    expect(declarations['--text-body--letter-spacing']).toBeUndefined();
  });

  it('declares each breakpoint in rem, the unit of the breakpoints Tailwind keeps', () => {
    expect(themeDeclarations()['--breakpoint-wide']).toBe('45rem');
    expect(themeDeclarations()['--breakpoint-split']).toBe('80rem');
  });

  it('declares each container width in rem, the unit of the container widths Tailwind keeps', () => {
    expect(themeDeclarations()['--container-list']).toBe('40rem');
  });

  it('declares each radius in px', () => {
    const declarations = themeDeclarations();
    expect(declarations['--radius-control']).toBe('6px');
    expect(declarations['--radius-panel']).toBe('8px');
    expect(declarations['--radius-card']).toBe('12px');
  });

  it('declares each shadow in the colour of its tint, layer by layer', () => {
    const declarations = themeDeclarations();
    expect(declarations['--shadow-lift']).toBe(
      '0 1px 2px rgb(11 43 42 / 0.05), 0 1px 3px rgb(11 43 42 / 0.04)',
    );
    expect(declarations['--shadow-lift-card']).toBe(
      '0 1px 2px rgb(11 43 42 / 0.05), 0 12px 32px rgb(11 43 42 / 0.08)',
    );
  });

  it('declares the control height in px', () => {
    expect(themeDeclarations()['--height-control']).toBe('36px');
  });

  it('declares the typed-control text size in px, with no line height or weight of its own', () => {
    const declarations = themeDeclarations();
    expect(declarations['--text-control']).toBe('16px');
    expect(declarations['--text-control--line-height']).toBeUndefined();
    expect(declarations['--text-control--font-weight']).toBeUndefined();
  });

  it('declares nothing but the colours, the faces, the type scale, the breakpoints, the container widths, the radii, the shadows, the control height and the control text size', () => {
    const declarations = themeDeclarations();
    const colours = Object.keys(semanticColors).length;
    const faces = Object.keys(fontFaces).length;
    const typeSteps = Object.values(typeScale);
    const spacing = typeSteps.filter((step) => step.letterSpacing !== undefined).length;
    const widths = Object.keys(breakpoints).length;
    const containers = Object.keys(containerWidths).length;
    const corners = Object.keys(radii).length;
    const lifts = Object.keys(shadows).length;
    const sizes = Object.keys(textSizeTokens).length;
    expect(Object.keys(declarations)).toHaveLength(
      colours + faces + typeSteps.length * 3 + spacing + widths + containers + corners + lifts + 1 + sizes,
    );
  });
});

describe('the type scale', () => {
  it('sets every step in a face the theme declares', () => {
    const declared: readonly string[] = Object.values(fontFaces);
    for (const step of Object.values(typeScale)) {
      expect(declared).toContain(step.fontFamily);
    }
  });

  it('sets nothing smaller than 11.5px', () => {
    for (const step of Object.values(typeScale)) {
      expect(step.fontSize).toBeGreaterThanOrEqual(11.5);
    }
  });

  it('holds the type scale the design states', () => {
    const sans = { fontFamily: 'IBM Plex Sans', caps: false, tabularNumerals: false };
    const mono = { fontFamily: 'IBM Plex Mono', fontWeight: 400, caps: false, tabularNumerals: true };
    expect(typeScale).toEqual({
      display: { ...sans, fontSize: 32, lineHeight: 40, fontWeight: 600, letterSpacing: '-0.01em' },
      h1: { ...sans, fontSize: 22, lineHeight: 30, fontWeight: 600, letterSpacing: '-0.015em' },
      h2: { ...sans, fontSize: 20, lineHeight: 28, fontWeight: 600 },
      title: { ...sans, fontSize: 15, lineHeight: 22, fontWeight: 600, letterSpacing: '-0.005em' },
      body: { ...sans, fontSize: 14, lineHeight: 20, fontWeight: 400 },
      'body-sm': { ...sans, fontSize: 14, lineHeight: 20, fontWeight: 400 },
      'body-dense': { ...sans, fontSize: 13, lineHeight: 20, fontWeight: 400 },
      label: {
        ...sans,
        fontSize: 11.5,
        lineHeight: 16,
        fontWeight: 600,
        letterSpacing: '0.04em',
        caps: true,
      },
      figure: { ...mono, fontSize: 14, lineHeight: 20 },
      'figure-sm': { ...mono, fontSize: 12, lineHeight: 20 },
      date: { ...mono, fontSize: 13, lineHeight: 20 },
    });
  });
});

describe('rgbChannels', () => {
  it('splits a colour into its red, green and blue channels', () => {
    expect(rgbChannels('#0B2B2A')).toEqual([11, 43, 42]);
    expect(rgbChannels('#ff8001')).toEqual([255, 128, 1]);
  });

  it('refuses a colour that is not six hex digits', () => {
    expect(() => rgbChannels('#FFF')).toThrow('#FFF');
  });
});

describe('fontDeclarations', () => {
  it('keeps IBM Plex first and puts the Japanese system faces before the Korean ones for Japanese', () => {
    expect(fontDeclarations('ja')).toStrictEqual({
      '--font-sans':
        'var(--font-ibm-plex-sans), "Hiragino Sans", "Yu Gothic", "Apple SD Gothic Neo", "Malgun Gothic"',
      '--font-mono':
        'var(--font-ibm-plex-mono), "Hiragino Sans", "Yu Gothic", "Apple SD Gothic Neo", "Malgun Gothic"',
    });
  });

  it('declares for Korean exactly the faces the theme declares', () => {
    const declarations = themeDeclarations();
    expect(fontDeclarations('ko')).toStrictEqual({
      '--font-sans': declarations['--font-sans'],
      '--font-mono': declarations['--font-mono'],
    });
  });
});
