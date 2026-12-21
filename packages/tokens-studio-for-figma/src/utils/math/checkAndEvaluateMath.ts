import { Parser } from 'expr-eval';
import calcAstParser from 'postcss-calc-ast-parser';
import { Root } from 'postcss-calc-ast-parser/dist/types/ast';

const parser = new Parser();

/**
 * Clamps the value of x between min and max
 * @param x
 * @param min
 * @param max
 * @returns
 */
parser.functions.clamped = (x: number, min: number, max: number): number => Math.max(Math.min(x, max), min);

/**
 * One dimensional linear interpolation
 * @param x Normalized value between 0 and 1
 * @param min
 * @param max
 * @returns
 */
parser.functions.lerp = (x: number, start: number, end: number): number => start + (end - start) * x;

/**
 * Returns a normalized value between 0 - 1.
 * @param x
 * @param start
 * @param end
 * @returns
 */
parser.functions.norm = (x: number, start: number, end: number): number => (x - start) / (end - start);

/**
 * Creates a one dimensional cubicBezier
 * @remarks We have to do a significant overhaul to the system to support multidimensional functions. Seems like expr-eval can support neither array or property accessors
 * @param x1
 * @param x2
 * @returns
 */
parser.functions.cubicBezier1D = (x1: number, x2: number) => {
  const xx = [0, x1, x2, 1];

  return (t: number) => {
    const coeffs = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
    const x = coeffs.reduce((acc, c, i) => acc + c * xx[i], 0);
    return x;
  };
};

// eslint-disable-next-line
parser.functions.sample = (func: Function, ...args: any[]) => {
  return func(...args);
};

// Return true when the input contains a comma at nesting level 0 (outside
// any parentheses/brackets). expr-eval reads comma as a sequence operator
// and collapses "a, b, c, d" to just d, which silently corrupts tuple-shaped
// token values like cubicBezier "0.4, 0, 0.2, 1".
function hasTopLevelComma(input: string): boolean {
  let depth = 0;
  for (let i = 0; i < input.length; i += 1) {
    const c = input[i];
    if (c === '(' || c === '[' || c === '{') depth += 1;
    else if (c === ')' || c === ']' || c === '}') depth = Math.max(0, depth - 1);
    else if (c === ',' && depth === 0) return true;
  }
  return false;
}

// Fast-path patterns for common non-math token values so we skip
// postcss-calc-ast-parser + expr-eval (and exception throwing on non-math strings).
const PLAIN_NUMBER_RE = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;
// Lowercase units only (uppercase like "16PX" must fall through to calcAstParser for unit
// lowercasing) and exclude "-0<unit>" (must normalize to "0<unit>") and extreme digit counts
// that JS formats in scientific notation.
const PLAIN_DIMENSION_RE = /^(?:(?:0|[1-9]\d{0,14})(?:\.\d{0,5}[1-9])?|-(?:[1-9]\d{0,14}(?:\.\d{0,5}[1-9])?|0\.\d{0,5}[1-9]))(?:px|rem|em|%|pt|vw|vh|vmin|vmax|ch|ex|cm|mm|in|pc|ms|s|deg|rad|grad|turn)$/;
const CSS_NON_MATH_FN_RE = /^(?:rgba?|hsla?|oklch|oklab|lch|lab|color|linear-gradient|radial-gradient|conic-gradient|var|url|cubic-bezier)\s*\(/i;
// Plain alphabetic words (font names, keywords like "Inter", "SemiBold", "sans-serif", "none")
// with no digits or math operators. Excludes expr-eval constants PI and E.
const PLAIN_WORDS_RE = /^[a-zA-Z_][a-zA-Z_\s-]*$/;
const EXPR_EVAL_CONST_RE = /\b(?:PI|E)\b/;

export function checkAndEvaluateMath(expr: string) {
  if (typeof expr !== 'string') return expr;

  const trimmed = expr.trim();
  if (trimmed.length === 0) return expr;

  // Hex colors (#fff, #ff0000, #ff000080) are never math expressions
  if (trimmed.charCodeAt(0) === 35 /* '#' */) return expr;

  // Bail out for tuple-shaped inputs — see hasTopLevelComma for why.
  if (hasTopLevelComma(trimmed)) return expr;

  // Fast-path plain numbers (e.g. "16", "-4", "0.5") without invoking parsers
  if (PLAIN_NUMBER_RE.test(trimmed)) {
    return Number.parseFloat(Number(trimmed).toFixed(3));
  }

  // Fast-path canonical plain dimensions (e.g. "16px", "1.5rem", "40%", "200ms")
  if (PLAIN_DIMENSION_RE.test(trimmed)) {
    return trimmed;
  }

  // Fast-path CSS color/gradient/var/url functions and plain word strings
  if (CSS_NON_MATH_FN_RE.test(trimmed)) return expr;
  if (PLAIN_WORDS_RE.test(trimmed) && !EXPR_EVAL_CONST_RE.test(trimmed)) return expr;

  let calcParsed: Root;

  try {
    calcParsed = calcAstParser.parse(expr);
  } catch (ex) {
    return expr;
  }

  const calcReduced = calcAstParser.reduceExpression(calcParsed);

  let unitlessExpr = expr;
  let unit;

  if (calcReduced && calcReduced.type !== 'Number') {
    unitlessExpr = expr.replace(new RegExp(calcReduced.unit, 'ig'), '');
    unit = calcReduced.unit;
  }

  let evaluated: number;

  try {
    evaluated = parser.evaluate(`${unitlessExpr}`);
  } catch (ex) {
    return expr;
  }
  try {
    return unit ? `${evaluated}${unit}` : Number.parseFloat(evaluated.toFixed(3));
  } catch (ex) {
    return expr;
  }
}
