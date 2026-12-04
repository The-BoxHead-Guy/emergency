import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import {
  compare,
  selectorSpecificity,
  type Specificity,
} from '@csstools/selector-specificity';

export type { Specificity };

export interface SelectorEntry {
  /** Selector exactly as authored in the stylesheet. */
  readonly selector: string;
  /** Real specificity of the selector, including `:is()`/`:not()`/`:where()`. */
  readonly specificity: Specificity;
  /** Names of the enclosing at-rules, outermost first. */
  readonly atRules: readonly string[];
}

export interface StylesheetAudit {
  readonly selectors: readonly SelectorEntry[];
  readonly hasImportant: boolean;
}

export interface MinSpecificityOptions {
  readonly min: Specificity;
  /** Return `true` to skip an entry (documented allow-list). */
  readonly allow?: (entry: SelectorEntry) => boolean;
}

const SKIPPED_AT_RULES = new Set([
  'keyframes',
  '-webkit-keyframes',
  '-moz-keyframes',
  'font-face',
  'property',
  'page',
]);

function isAtRule(
  node: postcss.Container | postcss.Document,
): node is postcss.AtRule {
  return node.type === 'atrule';
}

function enclosingAtRules(rule: postcss.Rule): string[] {
  const names: string[] = [];
  let node: postcss.Container | postcss.Document | undefined = rule.parent;

  while (node && node.type !== 'root' && node.type !== 'document') {
    if (isAtRule(node)) {
      names.unshift(node.name.toLowerCase());
    }

    node = node.parent;
  }

  return names;
}

function shouldSkip(rule: postcss.Rule): boolean {
  const ruleAtRules = new Set(enclosingAtRules(rule));

  if ([...ruleAtRules].some((name) => SKIPPED_AT_RULES.has(name))) {
    return true;
  }

  return rule.selector.trim().startsWith('&');
}

function selectorsOf(rule: postcss.Rule): string[] {
  return rule.selectors.map((selector) => selector.trim());
}

/**
 * Parses a stylesheet and computes the real specificity of every authored
 * selector. Keyframe steps and other non-element at-rules are excluded.
 */
export function auditStylesheet(css: string): StylesheetAudit {
  const root = postcss.parse(css);
  const selectors: SelectorEntry[] = [];

  root.walkRules((rule) => {
    if (shouldSkip(rule)) {
      return;
    }

    for (const selector of selectorsOf(rule)) {
      const ast = selectorParser().astSync(selector);
      selectors.push({
        selector,
        specificity: selectorSpecificity(ast),
        atRules: enclosingAtRules(rule),
      });
    }
  });

  let hasImportant = false;

  root.walkDecls((decl) => {
    if (decl.important) {
      hasImportant = true;
    }
  });

  return { selectors, hasImportant };
}

/** Returns `true` when the stylesheet contains an `!important` declaration. */
export function hasImportant(css: string): boolean {
  return auditStylesheet(css).hasImportant;
}

/** Computes the specificity of a single selector string. */
export function specificityOf(selector: string): Specificity {
  return selectorSpecificity(selectorParser().astSync(selector));
}

const ROOT_SURFACE_CLASSES = new Set([
  'emergency-panel',
  'emergency-resume-notification-overlay',
]);

function targetsElement(selector: string, element?: string): boolean {
  if (!element) {
    return true;
  }

  const ast = selectorParser().astSync(selector);
  const nodes = ast.nodes[0]?.nodes ?? [];
  let lastCombinator = -1;

  nodes.forEach((node, index) => {
    if (node.type === 'combinator') {
      lastCombinator = index;
    }
  });

  const compound = nodes.slice(lastCombinator + 1);
  const tags = compound
    .filter((node) => node.type === 'tag')
    .map((node) => node.value.toLowerCase());

  if (tags.length > 0 && !tags.includes(element.toLowerCase())) {
    return false;
  }

  const isRootSurface = compound.some(
    (node) =>
      node.type === 'class' &&
      (ROOT_SURFACE_CLASSES.has(node.value) ||
        node.value.startsWith('emergency-panel--')),
  );

  return !isRootSurface;
}

/**
 * Returns the lowest specificity among panel rules that declare `property`
 * and can target `element`, or `undefined` when the panel does not style it.
 */
export function weakestSpecificityFor(
  css: string,
  property: string,
  element?: string,
): Specificity | undefined {
  const root = postcss.parse(css);
  const target = property.toLowerCase();
  let weakest: Specificity | undefined;

  root.walkRules((rule) => {
    if (shouldSkip(rule)) {
      return;
    }

    const declares = rule.nodes.some(
      (node) => node.type === 'decl' && node.prop.toLowerCase() === target,
    );

    if (!declares) {
      return;
    }

    for (const selector of selectorsOf(rule)) {
      if (!targetsElement(selector, element)) {
        continue;
      }

      const specificity = specificityOf(selector);

      if (!weakest || compare(specificity, weakest) < 0) {
        weakest = specificity;
      }
    }
  });

  return weakest;
}

export function formatSpecificity(specificity: Specificity): string {
  return `(${specificity.a},${specificity.b},${specificity.c})`;
}

/**
 * Throws when an authored selector is below the required specificity.
 * `allow` is the explicit allow-list for documented exceptions.
 */
export function assertMinSpecificity(
  css: string,
  options: MinSpecificityOptions,
): void {
  const { selectors } = auditStylesheet(css);
  const failures = selectors.filter(
    (entry) =>
      !options.allow?.(entry) && compare(entry.specificity, options.min) < 0,
  );

  if (failures.length > 0) {
    const detail = failures
      .map(
        (entry) =>
          `  ${entry.selector} => ${formatSpecificity(entry.specificity)}`,
      )
      .join('\n');

    throw new Error(
      `Selectors below required specificity ${formatSpecificity(
        options.min,
      )}:\n${detail}`,
    );
  }
}

export { compare, selectorSpecificity };
