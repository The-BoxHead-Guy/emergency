import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { themeToCssVariables } from '@/core/mappers';
import {
  auditStylesheet,
  assertMinSpecificity,
  compare,
  hasImportant,
  specificityOf,
  weakestSpecificityFor,
  type Specificity,
} from '@tests/support/css-audit';

const PANEL_CSS_PATH = resolve(process.cwd(), 'src/styles/panel.module.css');
const TOKENS_CSS_PATH = resolve(process.cwd(), 'src/styles/tokens.css');
const DIST_CSS_PATH = resolve(process.cwd(), 'dist/styles.css');

const PANEL_CSS = readFileSync(PANEL_CSS_PATH, 'utf8');
const TOKENS_CSS = readFileSync(TOKENS_CSS_PATH, 'utf8');

/** Tailwind type scale, expressed in px (1rem = 16px). */
const FONT_SIZE_SCALE_PX = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 30,
  '4xl': 36,
  '5xl': 48,
  '6xl': 60,
  '7xl': 72,
  '8xl': 96,
  '9xl': 128,
} as const;

type FontStep = keyof typeof FONT_SIZE_SCALE_PX;
const FONT_STEPS = [
  'xs',
  'sm',
  'base',
  'lg',
  'xl',
  '2xl',
  '3xl',
  '4xl',
  '5xl',
  '6xl',
  '7xl',
  '8xl',
  '9xl',
] satisfies readonly FontStep[];

function isFontStep(value: string): value is FontStep {
  return Object.prototype.hasOwnProperty.call(FONT_SIZE_SCALE_PX, value);
}

const FONT_TOKEN_PREFIX = '--de-emergency-font-size-';
const LEGACY_FONT_ALIAS = /^--de-emergency-font-(?:small|medium|title)$/;

const MIN_FONT_SIZE_PX = FONT_SIZE_SCALE_PX.xs;

const PANEL_ROOT_SPECIFICITY: Specificity = { a: 0, b: 2, c: 0 };
const PANEL_RESET_SPECIFICITY: Specificity = { a: 0, b: 2, c: 1 };

const DOUBLED_ROOTS = [
  '.emergency-panel.emergency-panel',
  '.emergency-resume-notification-overlay.emergency-resume-notification-overlay',
] as const;

/**
 * Hostile host rules at or below (0,2,1). Anything below (0,2,1) must lose to
 * the panel reset; (0,2,1) is the documented equal-specificity boundary.
 */
const HOSTILE_HOST_SELECTORS_BELOW_RESET = [
  'button',
  'input',
  'input[type="text"]',
  'textarea',
  'select',
  'option',
  'label',
  'h2',
  'p',
  'form p',
  'li',
  'ol li',
  '.form-control',
  '.scaem-select select',
  '.theme button',
  '.theme .card',
  'button:hover',
] as const;

const HOSTILE_HOST_EQUAL_RESET = '.theme .card button';

describe('panel stylesheet specificity contract', () => {
  it('never uses !important', () => {
    expect(hasImportant(PANEL_CSS)).toBe(false);
  });

  it('gives every authored selector at least doubled-root specificity', () => {
    expect(() =>
      assertMinSpecificity(PANEL_CSS, { min: PANEL_ROOT_SPECIFICITY }),
    ).not.toThrow();
  });

  it('authors every selector under a doubled root', () => {
    const { selectors } = auditStylesheet(PANEL_CSS);

    for (const entry of selectors) {
      expect(
        DOUBLED_ROOTS.some((root) => entry.selector.startsWith(root)),
        `${entry.selector} must start with a doubled root`,
      ).toBe(true);
    }
  });

  it('has no single-class descendant rule', () => {
    const { selectors } = auditStylesheet(PANEL_CSS);

    for (const entry of selectors) {
      expect(
        entry.specificity.b,
        `${entry.selector} must carry at least two class-level selectors`,
      ).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('defensive reset', () => {
  const resetSelectors = auditStylesheet(PANEL_CSS).selectors.filter((entry) =>
    entry.selector.includes(':is('),
  );

  it('defines reset selectors with :is(), never :where()', () => {
    expect(resetSelectors.length).toBeGreaterThan(0);

    for (const entry of resetSelectors) {
      expect(entry.selector).toContain(':is(');
      expect(entry.selector).not.toContain(':where(');
    }
  });

  it('beats every hostile host selector below (0,2,1)', () => {
    for (const reset of resetSelectors) {
      for (const host of HOSTILE_HOST_SELECTORS_BELOW_RESET) {
        expect(
          compare(reset.specificity, specificityOf(host)),
          `${reset.selector} must beat ${host}`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it('normalizes host layout properties on text elements', () => {
    const textResets: postcss.Rule[] = [];

    postcss.parse(PANEL_CSS).walkRules((rule) => {
      if (rule.selector.includes(':is(') && rule.selector.includes('h1')) {
        textResets.push(rule);
      }
    });

    expect(textResets).toHaveLength(1);

    const textReset = textResets[0];

    expect(textReset).toBeDefined();

    if (!textReset) {
      return;
    }

    const declarations = new Map<string, string>();

    for (const node of textReset.nodes) {
      if (node.type === 'decl') {
        declarations.set(node.prop, node.value);
      }
    }

    // Guards against host rules like `form p { float; position; width }`.
    expect(declarations.get('float')).toBe('none');
    expect(declarations.get('position')).toBe('static');
    expect(declarations.get('width')).toBe('auto');
    expect(declarations.get('height')).toBe('auto');
    expect(declarations.get('line-height')).toBe('inherit');
    // `font: inherit` covers host font-size, font-weight and font-family rules.
    expect(declarations.get('font')).toBe('inherit');
  });

  it('normalizes host layout and typography on form controls', () => {
    const formResets: postcss.Rule[] = [];

    postcss.parse(PANEL_CSS).walkRules((rule) => {
      if (rule.selector.includes(':is(') && rule.selector.includes('option')) {
        formResets.push(rule);
      }
    });

    expect(formResets).toHaveLength(1);

    const formReset = formResets[0];

    expect(formReset).toBeDefined();

    if (!formReset) {
      return;
    }

    const declarations = new Map<string, string>();

    for (const node of formReset.nodes) {
      if (node.type === 'decl') {
        declarations.set(node.prop, node.value);
      }
    }

    // Guards against host rules like `input[type="text"] { height; font-size }`.
    expect(declarations.get('float')).toBe('none');
    expect(declarations.get('position')).toBe('static');
    expect(declarations.get('width')).toBe('auto');
    expect(declarations.get('height')).toBe('auto');
    expect(declarations.get('line-height')).toBe('inherit');
    // `font: inherit` covers host font-size, font-weight and font-family rules.
    expect(declarations.get('font')).toBe('inherit');
  });

  it('lets list items inherit their own list style', () => {
    const listResets: postcss.Rule[] = [];

    postcss.parse(PANEL_CSS).walkRules((rule) => {
      if (rule.selector.trim() === '.emergency-panel.emergency-panel li') {
        listResets.push(rule);
      }
    });

    expect(listResets).toHaveLength(1);

    const listReset = listResets[0];

    expect(listReset).toBeDefined();

    if (!listReset) {
      return;
    }

    const declarations = new Map<string, string>();

    for (const node of listReset.nodes) {
      if (node.type === 'decl') {
        declarations.set(node.prop, node.value);
      }
    }

    // Host `li { list-style: disc }` must not override panel list intent.
    expect(declarations.get('list-style')).toBe('inherit');
  });

  it('documents the equal-specificity boundary at (0,2,1)', () => {
    for (const reset of resetSelectors) {
      expect(
        compare(reset.specificity, specificityOf(HOSTILE_HOST_EQUAL_RESET)),
        `${reset.selector} vs ${HOSTILE_HOST_EQUAL_RESET} is source-order bound`,
      ).toBe(0);
    }
  });

  it('themes through inherited custom properties instead of shadowing them', () => {
    expect(PANEL_CSS).toMatch(/background:\s*var\(--de-emergency-white/);
    expect(PANEL_CSS).toMatch(/color:\s*var\(--de-emergency-text/);
    expect(PANEL_CSS).not.toMatch(/(?:^|\n)\s*--de-emergency-[\w-]+\s*:/);

    expect(themeToCssVariables({ accent: '#123456' })).toMatchObject({
      '--de-emergency-red': '#123456',
    });
  });
});

const PANEL_DOUBLED_ROOT =
  /\.de-emergency-emergency-panel-[\w-]+\.de-emergency-emergency-panel-[\w-]+/;
const RESUME_DOUBLED_ROOT =
  /\.de-emergency-emergency-resume-notification-overlay-[\w-]+\.de-emergency-emergency-resume-notification-overlay-[\w-]+/;

// Vitest evaluates `describe` callbacks at collection time even when the suite
// is skipped, so the file must be read outside the callback; otherwise a
// missing `dist/` throws before `skipIf` can take effect.
const DIST_CSS = existsSync(DIST_CSS_PATH)
  ? readFileSync(DIST_CSS_PATH, 'utf8')
  : null;

describe.skipIf(DIST_CSS === null)('built stylesheet', () => {
  const distCss = DIST_CSS ?? '';

  it('keeps the doubled roots after minification', () => {
    expect(distCss).toMatch(PANEL_DOUBLED_ROOT);
    expect(distCss).toMatch(RESUME_DOUBLED_ROOT);
  });

  it('never introduces !important', () => {
    expect(distCss).not.toContain('!important');
  });
});

function createRng(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;

    return state / 0x100000000;
  };
}

const HOST_ELEMENTS = [
  'button',
  'input',
  'select',
  'textarea',
  'h2',
  'h3',
  'p',
  'label',
] as const;
const HOST_CLASSES = ['.theme', '.card', '.form', '.app', '.layout'] as const;
const HOST_PROPERTIES = [
  'background',
  'padding',
  'margin',
  'color',
  'height',
  'line-height',
] as const;

interface GeneratedHostSelector {
  readonly selector: string;
  readonly element?: string;
}

/** Generates hostile selectors with at most two classes and one element. */
function generateHostSelector(rng: () => number): GeneratedHostSelector {
  const classCount = Math.floor(rng() * 3);
  const element =
    rng() < 0.6
      ? (HOST_ELEMENTS[Math.floor(rng() * HOST_ELEMENTS.length)] ?? 'div')
      : undefined;
  const classes: string[] = [];

  while (classes.length < classCount) {
    const candidate =
      HOST_CLASSES[Math.floor(rng() * HOST_CLASSES.length)] ?? '.theme';

    if (!classes.includes(candidate)) {
      classes.push(candidate);
    }
  }

  return {
    selector: [...classes, ...(element ? [element] : [])].join(' ') || '*',
    element,
  };
}

describe('host stylesheet fuzzing', () => {
  it('never lets 50 generated host stylesheets outrank the panel rule', () => {
    const rng = createRng(20261203);

    for (let index = 0; index < 50; index += 1) {
      const { selector, element } = generateHostSelector(rng);
      const property =
        HOST_PROPERTIES[Math.floor(rng() * HOST_PROPERTIES.length)] ??
        'background';
      const css = `${selector} { ${property}: red; }`;
      const { selectors } = auditStylesheet(css);
      const host = selectors[0];

      if (!host) {
        throw new Error(`Expected one selector for ${css}`);
      }

      const panelRule = weakestSpecificityFor(PANEL_CSS, property, element);

      if (!panelRule) {
        throw new Error(`Panel does not style ${property} for ${selector}`);
      }

      expect(
        compare(panelRule, host.specificity),
        `${selector} must not outrank the panel rule for ${property}`,
      ).toBeGreaterThanOrEqual(0);
      expect(
        compare(host.specificity, PANEL_RESET_SPECIFICITY),
        `${selector} must stay at or below (0,2,1)`,
      ).toBeLessThanOrEqual(0);
    }
  });
});

/** Splits a function argument list on top-level commas. */
function splitTopLevelArguments(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';

  for (const character of value) {
    if (character === '(') {
      depth += 1;
    } else if (character === ')') {
      depth -= 1;
    }

    if (character === ',' && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }

    current += character;
  }

  parts.push(current);

  return parts;
}

function parseFunctionCall(
  value: string,
  source: string,
): { name: string; args: string[] } {
  const match = /^([a-z-]+)\((.*)\)$/is.exec(value.trim());

  if (!match) {
    throw new Error(
      `${source}: "${value}" is not a token reference or clamp()`,
    );
  }

  return {
    name: (match[1] ?? '').toLowerCase(),
    args: splitTopLevelArguments(match[2] ?? ''),
  };
}

/**
 * Validates one `font-size` value and returns the scale steps it references.
 * The only allowed shapes are scale-token `var()` references, `clamp()` built
 * from them (with a `vw` middle), and deprecated legacy aliases whose fallback
 * obeys the same rules.
 */
function validateFontSizeValue(value: string, source: string): FontStep[] {
  const { name, args } = parseFunctionCall(value, source);

  if (name === 'var') {
    const token = (args[0] ?? '').trim();

    if (token.startsWith(FONT_TOKEN_PREFIX)) {
      const step = token.slice(FONT_TOKEN_PREFIX.length);

      if (!isFontStep(step)) {
        throw new Error(`${source}: unknown font-size token "${token}"`);
      }

      const fallback = args.slice(1).join(',').trim();

      return fallback
        ? [step, ...validateFontSizeValue(fallback, source)]
        : [step];
    }

    if (LEGACY_FONT_ALIAS.test(token)) {
      const fallback = args.slice(1).join(',').trim();

      if (!fallback) {
        throw new Error(
          `${source}: legacy alias "${token}" needs a scale fallback`,
        );
      }

      return validateFontSizeValue(fallback, source);
    }

    throw new Error(`${source}: unexpected var reference "${token}"`);
  }

  if (name === 'clamp') {
    if (args.length !== 3) {
      throw new Error(`${source}: clamp() needs exactly three arguments`);
    }

    const middle = (args[1] ?? '').trim();

    if (!/^\d*\.?\d+vw$/.test(middle)) {
      throw new Error(
        `${source}: clamp() middle must be a vw value, got "${middle}"`,
      );
    }

    const minSteps = validateFontSizeValue(args[0] ?? '', source);
    const maxSteps = validateFontSizeValue(args[2] ?? '', source);
    const floor = FONT_SIZE_SCALE_PX[minSteps[0] ?? 'xs'];
    const ceiling = FONT_SIZE_SCALE_PX[maxSteps[0] ?? 'xs'];

    if (floor > ceiling) {
      throw new Error(
        `${source}: clamp() min ${minSteps[0]} exceeds max ${maxSteps[0]}`,
      );
    }

    return [...minSteps, ...maxSteps];
  }

  throw new Error(`${source}: unexpected function "${name}()" in a font-size`);
}

function panelFontSizeDeclarations(): { value: string; source: string }[] {
  const declarations: { value: string; source: string }[] = [];

  postcss.parse(PANEL_CSS).walkDecls('font-size', (declaration) => {
    const atRules: string[] = [];
    let parent = declaration.parent;

    while (parent && parent.type !== 'root') {
      if (parent.type === 'atrule') {
        atRules.unshift(`@${parent.name}`);
      }

      parent = parent.parent;
    }

    const line = declaration.source?.start?.line ?? 0;
    const scope = atRules.length > 0 ? ` (${atRules.join(' ')})` : '';

    declarations.push({
      value: declaration.value,
      source: `panel.module.css:${line}${scope}`,
    });
  });

  return declarations;
}

function tokenValuesFromStylesheet(css: string): Map<string, number> {
  const values = new Map<string, number>();

  postcss.parse(css).walkDecls((declaration) => {
    if (!declaration.prop.startsWith(FONT_TOKEN_PREFIX)) {
      return;
    }

    const match = /^(\d*\.?\d+)rem$/.exec(declaration.value.trim());

    if (match) {
      values.set(declaration.prop, Number(match[1]) * 16);
    }
  });

  return values;
}

describe('color and spacing tokens', () => {
  it('keeps every color literal in tokens.css', () => {
    expect(PANEL_CSS).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('uses only the --de-emergency- prefix', () => {
    expect(PANEL_CSS).not.toContain('--de-emergencia');
    expect(TOKENS_CSS).not.toContain('--de-emergencia');
  });

  it('defines every --de-emergency token the panel consumes', () => {
    const defined = new Set<string>();

    postcss.parse(TOKENS_CSS).walkDecls((declaration) => {
      if (declaration.prop.startsWith('--de-emergency')) {
        defined.add(declaration.prop);
      }
    });

    for (const match of PANEL_CSS.matchAll(
      /var\((--de-emergency-[a-z0-9-]+)/g,
    )) {
      const token = match[1] ?? '';

      expect(defined.has(token), `${token} must be defined in tokens.css`).toBe(
        true,
      );
    }
  });
});

function panelDeclarations(
  property: string | RegExp,
): { value: string; source: string }[] {
  const declarations: { value: string; source: string }[] = [];

  postcss.parse(PANEL_CSS).walkDecls(property, (declaration) => {
    declarations.push({
      value: declaration.value.trim(),
      source: `panel.module.css:${declaration.source?.start?.line ?? 0}`,
    });
  });

  return declarations;
}

const RADIUS_PROPERTY = /^border(?:-[a-z]+)*-radius$/;
const ALLOWED_RADIUS_SHAPES = new Set(['0', '0%', '50%', 'inherit']);
const RADIUS_TOKEN_REFERENCE =
  /^var\((--de-emergency-radius(?:-[a-z0-9-]+)?)(?:,(.+))?\)$/;

function isRadiusValue(component: string): boolean {
  if (ALLOWED_RADIUS_SHAPES.has(component)) {
    return true;
  }

  const match = RADIUS_TOKEN_REFERENCE.exec(component);

  if (!match) {
    return false;
  }

  const fallback = match[2]?.trim();

  return fallback ? isRadiusValue(fallback) : true;
}

/** Splits a shorthand value on top-level whitespace, ignoring function bodies. */
function splitTopLevelWhitespace(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';

  for (const character of value) {
    if (character === '(') {
      depth += 1;
    } else if (character === ')') {
      depth -= 1;
    }

    if (/\s/.test(character) && depth === 0) {
      if (current) {
        parts.push(current);
        current = '';
      }

      continue;
    }

    current += character;
  }

  if (current) {
    parts.push(current);
  }

  return parts;
}

describe('border-radius tokens', () => {
  it('declares every border-radius through a radius token or an allowed shape', () => {
    const declarations = panelDeclarations(RADIUS_PROPERTY);

    expect(declarations.length).toBeGreaterThan(0);

    for (const declaration of declarations) {
      for (const component of splitTopLevelWhitespace(declaration.value)) {
        expect(
          isRadiusValue(component),
          `${declaration.source}: "${component}" must be a radius token, 50%, 0%, or inherit`,
        ).toBe(true);
      }
    }
  });

  it('defines the radius policy tokens in tokens.css', () => {
    for (const token of [
      '--de-emergency-radius-pill',
      '--de-emergency-radius',
      '--de-emergency-radius-small',
    ]) {
      expect(TOKENS_CSS).toContain(`${token}:`);
    }
  });
});

const CONTROL_HEIGHT_TOKEN = '--de-emergency-control-height';
const INPUT_HEIGHT_TOKEN = '--de-emergency-input-height';

const CONTROL_SELECTORS = [
  '.emergency-panel.emergency-panel .emergency-availability__recharge',
  '.emergency-panel.emergency-panel .emergency-availability__details',
  '.emergency-panel.emergency-panel .emergency-details__filter',
  '.emergency-panel.emergency-panel .emergency-history__more',
  '.emergency-panel.emergency-panel .emergency-collapsible__head',
  '.emergency-panel.emergency-panel .emergency-pricing__retry',
  '.emergency-panel.emergency-panel .emergency-pricing__select',
  '.emergency-panel.emergency-panel .emergency-panel__button',
  '.emergency-panel.emergency-panel .emergency-status-panel__refresh-btn',
  '.emergency-panel.emergency-panel .emergency-status__abort-btn',
  '.emergency-panel.emergency-panel .emergency-feedback__dismiss',
  '.emergency-panel.emergency-panel .emergency-confirmation__button',
  '.emergency-panel.emergency-panel .emergency-checkout__submit',
  '.emergency-panel.emergency-panel .emergency-checkout__secondary',
  '.emergency-resume-notification-overlay.emergency-resume-notification-overlay .emergency-resume-notification-button',
] as const;

const INPUT_SELECTORS = [
  '.emergency-panel.emergency-panel .emergency-field__control',
] as const;

interface HeightDeclarations {
  readonly minHeight?: string;
  readonly height?: string;
}

function normalizeSelector(selector: string): string {
  return selector.trim().replace(/\s+/g, ' ');
}

function panelHeightDeclarations(): Map<string, HeightDeclarations> {
  const declarations = new Map<string, HeightDeclarations>();

  postcss
    .parse(PANEL_CSS)
    .walkDecls(/^(?:min-height|height)$/, (declaration) => {
      const parent = declaration.parent;

      if (!parent || parent.type !== 'rule') {
        return;
      }

      for (const selector of parent.selectors) {
        const key = normalizeSelector(selector);
        const current = declarations.get(key) ?? {};

        declarations.set(key, {
          ...current,
          ...(declaration.prop === 'min-height'
            ? { minHeight: declaration.value.trim() }
            : { height: declaration.value.trim() }),
        });
      }
    });

  return declarations;
}

describe('control and input heights', () => {
  const tokens = new Map<string, string>();

  postcss.parse(TOKENS_CSS).walkDecls(/^--de-emergency-/, (declaration) => {
    tokens.set(declaration.prop, declaration.value.trim());
  });

  it('defines the control and input height tokens', () => {
    expect(tokens.get(CONTROL_HEIGHT_TOKEN)).toBe('3.5rem');
    expect(tokens.get(INPUT_HEIGHT_TOKEN)).toBe('3.5rem');
  });

  it('gives every control a min-height of at least the control token', () => {
    const declarations = panelHeightDeclarations();

    for (const selector of CONTROL_SELECTORS) {
      const declaration = declarations.get(normalizeSelector(selector));

      expect(
        declaration?.minHeight,
        `${selector} must declare a min-height`,
      ).toBeDefined();
      expect(
        declaration?.minHeight,
        `${selector} must use ${CONTROL_HEIGHT_TOKEN}`,
      ).toBe(`var(${CONTROL_HEIGHT_TOKEN})`);
    }
  });

  it('never gives a control a fixed height that would clip zoomed text', () => {
    const declarations = panelHeightDeclarations();

    for (const selector of CONTROL_SELECTORS) {
      const declaration = declarations.get(normalizeSelector(selector));

      expect(
        declaration?.height,
        `${selector} must not declare a fixed height`,
      ).toBeUndefined();
    }
  });

  it('sizes every input through the input height token', () => {
    const declarations = panelHeightDeclarations();

    for (const selector of INPUT_SELECTORS) {
      expect(
        declarations.get(normalizeSelector(selector))?.minHeight,
        `${selector} must use ${INPUT_HEIGHT_TOKEN}`,
      ).toBe(`var(${INPUT_HEIGHT_TOKEN})`);
    }
  });
});

const PRICING_TYPE_TARGETS: Record<string, Readonly<Record<string, string>>> = {
  '.emergency-panel.emergency-panel .emergency-pricing__title': {
    'font-size': 'var(--de-emergency-font-size-xl)',
  },
  '.emergency-panel.emergency-panel .emergency-pricing__subtitle': {
    'font-size': 'var(--de-emergency-font-size-xs)',
  },
  '.emergency-panel.emergency-panel .emergency-pricing__heading': {
    'margin-block': 'var(--de-emergency-space-1)',
  },
  '.emergency-panel.emergency-panel .emergency-pricing__package-label': {
    'font-size': 'var(--de-emergency-font-size-base)',
  },
  '.emergency-panel.emergency-panel .emergency-pricing__price': {
    'font-size': 'var(--de-emergency-font-size-4xl)',
    'font-weight': '800',
  },
  '.emergency-panel.emergency-panel .emergency-pricing__total-value': {
    'font-size': 'var(--de-emergency-font-size-3xl)',
  },
};

function pricingDeclarations(selector: string): Map<string, string> {
  const normalized = normalizeSelector(selector);
  const declarations = new Map<string, string>();

  postcss.parse(PANEL_CSS).walkRules((rule) => {
    for (const candidate of rule.selectors) {
      if (normalizeSelector(candidate) !== normalized) {
        continue;
      }

      rule.walkDecls((declaration) => {
        declarations.set(declaration.prop, declaration.value.trim());
      });
    }
  });

  return declarations;
}

describe('pricing typography contract', () => {
  it('holds the exact requested type values on the six target rules', () => {
    for (const [selector, expected] of Object.entries(PRICING_TYPE_TARGETS)) {
      const declarations = pricingDeclarations(selector);

      for (const [property, value] of Object.entries(expected)) {
        expect(
          declarations.get(property),
          `${selector} must set ${property}: ${value}`,
        ).toBe(value);
      }
    }
  });

  it('keeps the highlighted price override to color only', () => {
    const declarations = pricingDeclarations(
      '.emergency-panel.emergency-panel .emergency-pricing__package--highlighted .emergency-pricing__price',
    );

    expect(declarations.get('color')).toBe('var(--de-emergency-blue-dark)');
    expect(
      declarations.has('font-size'),
      'the highlighted override must not change the price size',
    ).toBe(false);
  });

  it('declares every pricing font-size through a scale token', () => {
    postcss.parse(PANEL_CSS).walkRules((rule) => {
      if (!rule.selector.includes('.emergency-pricing')) {
        return;
      }

      rule.walkDecls('font-size', (declaration) => {
        const line = declaration.source?.start?.line ?? 0;

        expect(
          declaration.value,
          `panel.module.css:${line} must not hardcode a pricing font-size`,
        ).not.toMatch(/\d*\.?\d+rem/);
        validateFontSizeValue(declaration.value, `panel.module.css:${line}`);
      });
    });
  });

  it('removes letter-spacing from the package label', () => {
    postcss.parse(PANEL_CSS).walkRules((rule) => {
      if (!rule.selector.includes('.emergency-pricing__package-label')) {
        return;
      }

      rule.walkDecls('letter-spacing', (declaration) => {
        throw new Error(
          `panel.module.css:${declaration.source?.start?.line ?? 0} must not set letter-spacing on the package label`,
        );
      });
    });
  });
});

describe('font-size scale tokens', () => {
  const tokenValues = tokenValuesFromStylesheet(TOKENS_CSS);

  it('defines exactly the Tailwind scale steps with their expected px value', () => {
    const declaredNames = new Set<string>();

    postcss.parse(TOKENS_CSS).walkDecls((declaration) => {
      if (declaration.prop.startsWith(FONT_TOKEN_PREFIX)) {
        declaredNames.add(declaration.prop.replace(FONT_TOKEN_PREFIX, ''));
      }
    });

    const declared = [...declaredNames].sort();
    const expected = [...FONT_STEPS].sort();

    expect(declared, 'the scale must not add off-scale steps').toEqual(
      expected,
    );

    for (const step of FONT_STEPS) {
      expect(
        tokenValues.get(`${FONT_TOKEN_PREFIX}${step}`),
        `${FONT_TOKEN_PREFIX}${step} must be ${FONT_SIZE_SCALE_PX[step]}px`,
      ).toBe(FONT_SIZE_SCALE_PX[step]);
    }
  });

  it('keeps the scale floor at xs', () => {
    expect(Math.min(...tokenValues.values())).toBe(MIN_FONT_SIZE_PX);
  });

  it('allows font shorthands only when they are CSS-wide keywords', () => {
    postcss.parse(PANEL_CSS).walkDecls('font', (declaration) => {
      const value = declaration.value.trim();
      const line = declaration.source?.start?.line ?? 0;

      if (/^(inherit|initial|unset|revert|revert-layer)$/i.test(value)) {
        return;
      }

      throw new Error(
        `panel.module.css:${line} sets a font-size through the "font" shorthand; use font-size with scale tokens`,
      );
    });
  });

  it('declares every panel font-size through a scale token, including media queries', () => {
    const declarations = panelFontSizeDeclarations();

    expect(declarations.length).toBeGreaterThan(0);

    for (const declaration of declarations) {
      expect(
        declaration.value,
        `${declaration.source} must not hardcode a rem length`,
      ).not.toMatch(/\d*\.?\d+rem/);

      validateFontSizeValue(declaration.value, declaration.source);
    }
  });

  it('never declares a panel font-size below the xs floor', () => {
    for (const declaration of panelFontSizeDeclarations()) {
      for (const step of validateFontSizeValue(
        declaration.value,
        declaration.source,
      )) {
        expect(
          FONT_SIZE_SCALE_PX[step],
          `${declaration.source} resolves to ${step}, below the xs floor`,
        ).toBeGreaterThanOrEqual(MIN_FONT_SIZE_PX);
      }
    }
  });

  it('rebases the deprecated legacy aliases on scale tokens', () => {
    const declarations = new Map<string, string>();

    postcss.parse(TOKENS_CSS).walkDecls((declaration) => {
      if (LEGACY_FONT_ALIAS.test(declaration.prop)) {
        declarations.set(declaration.prop, declaration.value);
      }
    });

    const expected: Record<string, FontStep[]> = {
      '--de-emergency-font-small': ['sm', 'base'],
      '--de-emergency-font-medium': ['base', 'xl'],
      '--de-emergency-font-title': ['2xl', '3xl'],
    };

    for (const [alias, steps] of Object.entries(expected)) {
      const value = declarations.get(alias);

      expect(value, `${alias} must stay defined`).toBeDefined();
      expect(
        validateFontSizeValue(value ?? '', alias),
        `${alias} must clamp between ${steps.join(' and ')}`,
      ).toEqual(steps);
    }
  });
});
