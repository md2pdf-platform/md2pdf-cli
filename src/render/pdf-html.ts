/**
 * HTML post-processing for the WeasyPrint PDF path.
 *
 * WeasyPrint implements a subset of browser HTML/CSS/SVG behavior. The
 * constructs below are correct in browsers (and therefore in `-t html`
 * output) but degrade in WeasyPrint, so the PDF pipeline rewrites the
 * body HTML before handing it to the binary:
 *
 * - task-list `<input type="checkbox">` renders as a solid black square
 *   regardless of state; inputs are replaced by `.md2pdf-checkbox` spans
 *   drawn with plain borders in `print-weasy.css`;
 * - `width`/`height` attributes on `<img>` are presentational hints, which
 *   WeasyPrint ignores unless `--presentational-hints` is passed; they
 *   are converted to inline `style` dimensions instead (prepended so any
 *   author `style` still wins, matching browser cascade order);
 * - mermaid SVGs style shapes through `fill="var(--_x)"` presentation
 *   attributes and CSS custom properties defined in an inline `style`.
 *   WeasyPrint's SVG renderer does not resolve `var()` at all (every
 *   reference falls back to black) nor CSS Color 5 `color(from ...)`
 *   expressions, so custom properties are resolved to literals here;
 * - octicon icons rely on `fill: currentColor` from document CSS, which
 *   does not reach inside WeasyPrint's SVG renderer, and the footnote
 *   backref icon uses `stroke="currentColor"`, which WeasyPrint does not
 *   resolve; literal colors are injected instead.
 *
 * All transforms are pure string rewrites of machine-generated markup and
 * intentionally leave `-t html` output untouched.
 */

/** Result helpers shared by the string transforms below. */

/**
 * Prepares computed body HTML for WeasyPrint consumption.
 *
 * @param html serialized inner HTML of `.markdown-body`.
 * @returns HTML with WeasyPrint-incompatible constructs rewritten.
 */
export function prepareHtmlForWeasyPrint(html: string): string {
  let out = html;
  out = replaceTaskCheckboxes(out);
  out = imgDimensionsToStyle(out);
  out = injectAlertIconColors(out);
  out = injectFootnoteIconColor(out);
  out = resolveSvgCustomProperties(out);
  return out;
}

/* ------------------------------------------------------------------ */
/* Task list checkboxes                                                */
/* ------------------------------------------------------------------ */

const INPUT_TAG_RE = /<input\b[^>]*>/gi;
const TYPE_CHECKBOX_RE = /(?<![\w-])type\s*=\s*["']?checkbox["'\s>]/i;
const CHECKED_ATTR_RE = /[\s>]checked(?=[\s=/>])/i;

/**
 * Replaces task-list checkbox inputs with styled spans.
 *
 * @param html body HTML.
 * @returns HTML with `<input type="checkbox">` swapped for
 * `.md2pdf-checkbox` spans (`--checked` modifier when applicable).
 */
function replaceTaskCheckboxes(html: string): string {
  return html.replace(INPUT_TAG_RE, (tag) => {
    if (!TYPE_CHECKBOX_RE.test(tag)) return tag;
    const checked = CHECKED_ATTR_RE.test(tag);
    const modifier = checked ? ' md2pdf-checkbox--checked' : '';
    return `<span class="md2pdf-checkbox${modifier}" aria-hidden="true"></span>`;
  });
}

/* ------------------------------------------------------------------ */
/* Image dimension attributes                                          */
/* ------------------------------------------------------------------ */

const IMG_TAG_RE = /<img\b[^>]*>/gi;
const IMG_DIM_ATTR_RE =
  /(?<![\w-])(width|height)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
const STYLE_ATTR_RE =
  /((?<![\w-])style\s*=\s*)(["'])([\s\S]*?)\2/i;

/**
 * Converts `<img>` `width`/`height` attributes into inline CSS lengths.
 *
 * The declarations are prepended to any existing `style` value so author
 * styles keep winning — the same precedence browsers give presentational
 * hints over author CSS is inverted here on purpose: hints are weakest,
 * so they must come first in the declaration list.
 *
 * @param html body HTML.
 * @returns HTML with image dimension attributes mirrored into `style`.
 */
function imgDimensionsToStyle(html: string): string {
  return html.replace(IMG_TAG_RE, (tag) => {
    const dims: string[] = [];
    for (const m of tag.matchAll(IMG_DIM_ATTR_RE)) {
      const name = m[1]!.toLowerCase();
      const raw = m[2] ?? m[3] ?? m[4] ?? '';
      const length = toCssLength(raw);
      if (length !== null) dims.push(`${name}:${length}`);
    }
    if (dims.length === 0) return tag;

    const styleMatch = STYLE_ATTR_RE.exec(tag);
    if (styleMatch) {
      const existing = styleMatch[3] ?? '';
      const merged = existing.trim()
        ? `${dims.join(';')};${existing}`
        : dims.join(';');
      return (
        tag.slice(0, styleMatch.index) +
        `${styleMatch[1]}${styleMatch[2]}${merged}${styleMatch[2]}` +
        tag.slice(styleMatch.index + styleMatch[0].length)
      );
    }
    return tag.replace(/\/?>$/, (end) => ` style="${dims.join(';')}"${end}`);
  });
}

/**
 * Maps an HTML dimension attribute value to a CSS length.
 *
 * @param raw attribute value.
 * @returns CSS length (`48` becomes `48px`, `50%` stays `50%`), or null
 * when the value is not a usable dimension.
 */
function toCssLength(raw: string): string | null {
  const value = raw.trim();
  if (value.length === 0) return null;
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(value)) return value;
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+))(px|pt|pc|in|cm|mm|q|em|rem|ex|ch|vw|vh|vmin|vmax)?$/i.exec(
    value,
  );
  if (!m) return null;
  return `${m[1]}${(m[2] ?? 'px').toLowerCase()}`;
}

/* ------------------------------------------------------------------ */
/* Inline SVG icon colors                                              */
/* ------------------------------------------------------------------ */

/**
 * Accent colors for GitHub-style alert icons, mirroring the title colors
 * hardcoded in github-markdown-css (`.markdown-alert-<type> .title`).
 */
const ALERT_ICON_COLORS: Record<string, string> = {
  note: '#0969da',
  tip: '#1a7f37',
  important: '#8250df',
  warning: '#9a6700',
  caution: '#d1242f',
};

const ALERT_CLASS_RE =
  /markdown-alert-(note|tip|important|warning|caution)\b/gi;
const OCTICON_SVG_RE = /<svg\b[^>]*>/gi;
const FOOTNOTE_ICON_SVG_RE =
  /<svg\b[^>]*[\s"']class\s*=\s*["'][^"']*(?<![\w-])footnote-back-icon(?![\w-])[^"']*["'][^>]*>/gi;
const CURRENT_COLOR_STROKE_RE =
  /((?<![\w-])stroke\s*=\s*)(["'])currentColor\2/i;
const FOOTNOTE_LINK_COLOR = '#0969da';

/**
 * Injects a literal `fill` into octicon SVGs inside markdown alerts.
 *
 * WeasyPrint renders `fill: currentColor` on the `<svg>` element as black
 * because document CSS does not reach inside its SVG renderer; a `fill`
 * presentation attribute on the root `<svg>` does inherit to child paths.
 * The alert variant is found by scanning backwards for the nearest
 * `markdown-alert-*` class, rejecting matches that sit after the alert's
 * closing tag.
 *
 * @param html body HTML.
 * @returns HTML with literal icon fills.
 */
function injectAlertIconColors(html: string): string {
  let out = '';
  let pos = 0;
  OCTICON_SVG_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = OCTICON_SVG_RE.exec(html)) !== null) {
    const tag = m[0];
    if (
      !/(?<![\w-])class\s*=\s*["'][^"']*(?<![\w-])octicon(?![\w-])/i.test(tag)
    ) {
      continue;
    }

    const color = nearestAlertIconColor(html, m.index);
    if (color === null) continue;

    const newTag = tag.replace(/<svg\b/i, `<svg fill="${color}"`);
    out += html.slice(pos, m.index) + newTag;
    pos = m.index + tag.length;
    OCTICON_SVG_RE.lastIndex = pos;
  }
  return out + html.slice(pos);
}

/**
 * Finds the accent color of the alert containing the position, or null
 * when the position is not inside an alert block.
 *
 * @param html full body HTML.
 * @param position offset of the SVG start tag.
 * @returns hex color or null.
 */
function nearestAlertIconColor(html: string, position: number): string | null {
  const before = html.slice(0, position);
  ALERT_CLASS_RE.lastIndex = 0;
  let last: RegExpExecArray | null = null;
  let am: RegExpExecArray | null;
  while ((am = ALERT_CLASS_RE.exec(before)) !== null) last = am;
  if (last === null) return null;

  // Reject when a closing tag sits between the alert marker and the icon:
  // the icon then belongs to a later, non-alert context.
  const between = before.slice(last.index + last[0].length);
  if (/<\/(?:div|blockquote|section|p)>/i.test(between)) return null;

  return ALERT_ICON_COLORS[last[1]!.toLowerCase()] ?? null;
}

/**
 * Replaces `stroke="currentColor"` on footnote backref icons with the
 * link accent color, since WeasyPrint cannot resolve `currentColor`.
 *
 * @param html body HTML.
 * @returns HTML with literal icon stroke colors.
 */
function injectFootnoteIconColor(html: string): string {
  return html.replace(FOOTNOTE_ICON_SVG_RE, (tag) =>
    CURRENT_COLOR_STROKE_RE.test(tag)
      ? tag.replace(CURRENT_COLOR_STROKE_RE, `$1$2${FOOTNOTE_LINK_COLOR}$2`)
      : tag,
  );
}

/* ------------------------------------------------------------------ */
/* Mermaid SVG custom properties                                       */
/* ------------------------------------------------------------------ */

const SVG_START_TAG_RE = /<svg\b[^>]*>/gi;
const STYLE_DECLARATION_RE = /--[\w-]+\s*:/;

/**
 * Resolves CSS custom properties inside inline SVG markup.
 *
 * Mermaid v13 emits `<svg style="--_x:var(--mermaid-y,fallback);...">`
 * plus presentation attributes like `fill="var(--_x)"`. WeasyPrint's SVG
 * renderer ignores `var()` entirely, so every reference is substituted
 * with the literal it would compute to: `--mermaid-*` hooks are undefined
 * and resolve through their fallbacks, `--_x` aliases chain-resolve, and
 * CSS Color 5 `color(from ...)` contrast expressions collapse to a dark
 * or light constant based on the background luminance they wrap.
 *
 * Only `<svg>` blocks whose start tag declares custom properties in
 * `style` are touched.
 *
 * @param html body HTML.
 * @returns HTML with SVG `var()` references replaced by literals.
 */
function resolveSvgCustomProperties(html: string): string {
  let out = '';
  let pos = 0;
  SVG_START_TAG_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = SVG_START_TAG_RE.exec(html)) !== null) {
    const tag = m[0];
    const styleMatch = /(?<![\w-])style\s*=\s*(["'])([\s\S]*?)\1/i.exec(
      tag,
    );
    const style = styleMatch?.[2] ?? '';
    if (!STYLE_DECLARATION_RE.test(style)) continue;

    const contentStart = m.index + tag.length;
    const closeIdx = html.indexOf('</svg>', contentStart);
    if (closeIdx === -1) break;
    const blockEnd = closeIdx + '</svg>'.length;

    const props = parseCustomProperties(style);
    // Mermaid's font stack falls back to Arimo/Arial, which weasyprint
    // resolves to a system sans that mismatches the document font. Pin
    // the --mermaid-fontFamily hook to Inter so diagram text matches.
    props.set('--mermaid-fontFamily', "'Inter', sans-serif");
    const block = processSvgBlock(
      html.slice(m.index, blockEnd),
      tag,
      styleMatch!,
      props,
    );
    out += html.slice(pos, m.index) + block;
    pos = blockEnd;
    SVG_START_TAG_RE.lastIndex = blockEnd;
  }
  return out + html.slice(pos);
}

/**
 * Rewrites one SVG block: strips custom-property declarations from the
 * root `style`, substitutes every `var()` reference with literals, and
 * neutralizes `color(from ...)` expressions.
 *
 * @param block full `<svg>...</svg>` markup.
 * @param tag the svg start tag.
 * @param styleMatch regex match of the `style` attribute inside `tag`.
 * @param props parsed custom property map (raw, unresolved values).
 * @returns processed SVG markup.
 */
function processSvgBlock(
  block: string,
  tag: string,
  styleMatch: RegExpExecArray,
  props: Map<string, string>,
): string {
  const kept = splitDeclarations(styleMatch[2] ?? '')
    .filter((d) => d.trim().length > 0 && !/^\s*--/.test(d));
  const quote = styleMatch[1]!;
  const cleanStyle = kept.join(';');
  const cleanTag =
    tag.slice(0, styleMatch.index) +
    `style=${quote}${cleanStyle}${quote}` +
    tag.slice(styleMatch.index + styleMatch[0].length);

  const withCleanTag = cleanTag + block.slice(tag.length);
  const resolved = substituteVars(withCleanTag, props);
  return neutralizeRelativeColors(resolved);
}

/**
 * Parses `--name: value` declarations out of a style attribute value.
 *
 * @param style inline style declaration list.
 * @returns map of custom property name to raw value.
 */
function parseCustomProperties(style: string): Map<string, string> {
  const props = new Map<string, string>();
  for (const decl of splitDeclarations(style)) {
    const m = /^\s*(--[\w-]+)\s*:\s*([\s\S]*?)\s*$/.exec(decl);
    if (m) props.set(m[1]!, m[2]!);
  }
  return props;
}

/**
 * Splits a style declaration list on top-level semicolons.
 *
 * @param style declaration list.
 * @returns individual declarations, semicolons inside parentheses kept.
 */
function splitDeclarations(style: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < style.length; i++) {
    const ch = style[i]!;
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ';' && depth === 0) {
      out.push(style.slice(start, i));
      start = i + 1;
    }
  }
  out.push(style.slice(start));
  return out;
}

/** A `var()` reference located inside a string. */
interface VarRef {
  /** Offset of the `v` in `var(`. */
  start: number;
  /** Offset just past the closing `)`. */
  end: number;
  /** Custom property name including the `--` prefix. */
  name: string;
  /** Fallback expression after the top-level comma, or null. */
  fallback: string | null;
}

/**
 * Finds every `var(...)` function reference in a string.
 *
 * Parentheses are balanced so fallbacks containing nested functions
 * (`color(from ...)`, `var(--x)`) parse correctly. References preceded by
 * an identifier character are ignored so words like `myvar(` never match.
 *
 * @param str string to scan.
 * @returns references in source order.
 */
function findVarRefs(str: string): VarRef[] {
  const refs: VarRef[] = [];
  let i = 0;
  while ((i = str.indexOf('var(', i)) !== -1) {
    const prev = i === 0 ? '' : str[i - 1]!;
    if (/[a-zA-Z0-9_-]/.test(prev)) {
      i += 4;
      continue;
    }
    let depth = 1;
    let j = i + 4;
    for (; j < str.length && depth > 0; j++) {
      const ch = str[j]!;
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
    }
    if (depth !== 0) break;
    const inner = str.slice(i + 4, j - 1);
    const comma = topLevelComma(inner);
    refs.push({
      start: i,
      end: j,
      name: (comma === -1 ? inner : inner.slice(0, comma)).trim(),
      fallback: comma === -1 ? null : inner.slice(comma + 1).trim(),
    });
    i = j;
  }
  return refs;
}

/**
 * Finds the first comma at parenthesis depth zero.
 *
 * @param str string to scan.
 * @returns comma offset or -1.
 */
function topLevelComma(str: string): number {
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i]!;
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) return i;
  }
  return -1;
}

/**
 * Substitutes every `var()` reference in `str` with its resolved value.
 *
 * Resolution order per reference: a custom property defined on the SVG
 * resolves recursively through its raw value; an undefined name falls
 * back to the reference's own fallback expression; a bare undefined
 * `var(--x)` resolves to an empty string (matching the invalid-at-
 * computed-value-time behavior, which renders as the initial color).
 *
 * @param str markup to rewrite (typically a whole `<svg>` block).
 * @param props custom property map from the svg `style` attribute.
 * @returns string with all `var()` references replaced.
 */
function substituteVars(str: string, props: Map<string, string>): string {
  const memo = new Map<string, string>();
  const resolving = new Set<string>();

  const resolveName = (name: string): string | null => {
    if (!props.has(name)) return null;
    if (memo.has(name)) return memo.get(name)!;
    if (resolving.has(name)) return '';
    resolving.add(name);
    const raw = props.get(name)!;
    const resolved = substituteInString(raw);
    resolving.delete(name);
    memo.set(name, resolved);
    return resolved;
  };

  const resolveRef = (ref: VarRef): string => {
    const named = resolveName(ref.name);
    if (named !== null) return named;
    if (ref.fallback !== null && ref.fallback.length > 0) {
      return substituteInString(ref.fallback);
    }
    return '';
  };

  function substituteInString(s: string): string {
    const refs = findVarRefs(s);
    if (refs.length === 0) return s;
    let out = '';
    let pos = 0;
    for (const ref of refs) {
      out += s.slice(pos, ref.start) + resolveRef(ref);
      pos = ref.end;
    }
    return out + s.slice(pos);
  }

  return substituteInString(str);
}

/* ------------------------------------------------------------------ */
/* CSS relative color() neutralization                                 */
/* ------------------------------------------------------------------ */

/** Text color substituted for light backgrounds inside `color(from ...)`. */
const CONTRAST_DARK = '#1f2240';
/** Text color substituted for dark backgrounds inside `color(from ...)`. */
const CONTRAST_LIGHT = '#ffffff';
/** Luminance above which a background counts as light. */
const LIGHT_BG_LUMINANCE = 0.4;

const RELATIVE_COLOR_RE = /color\s*\(\s*from\b/gi;
const HEX_COLOR_RE = /#[0-9a-fA-F]{3,8}\b/;
const RGB_COLOR_RE = /rgba?\(\s*([^)]+)\)/;

/**
 * Replaces every `color(from ...)` expression with a constant readable
 * color.
 *
 * Mermaid uses CSS Color 5 relative colors to derive a contrast text
 * color from a background variable. WeasyPrint cannot evaluate the
 * syntax; since the first color literal inside the expression is the
 * background it contrasts against, WCAG relative luminance decides
 * between the theme's dark and light text constants.
 *
 * @param str markup to rewrite.
 * @returns string with `color(from ...)` replaced by hex literals.
 */
function neutralizeRelativeColors(str: string): string {
  let out = '';
  let pos = 0;
  RELATIVE_COLOR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = RELATIVE_COLOR_RE.exec(str)) !== null) {
    const openIdx = str.indexOf('(', m.index);
    let depth = 0;
    let j = openIdx;
    for (; j < str.length; j++) {
      const ch = str[j]!;
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) break;
      }
    }
    if (depth !== 0) break;
    const inner = str.slice(openIdx + 1, j);
    out += str.slice(pos, m.index) + contrastColorFor(inner);
    pos = j + 1;
    RELATIVE_COLOR_RE.lastIndex = j + 1;
  }
  return out + str.slice(pos);
}

/**
 * Picks a readable text color for the background literal inside a
 * `color(from ...)` expression.
 *
 * @param inner content of the `color(...)` call, `from` keyword included.
 * @returns `#1f2240` for light backgrounds, `#ffffff` otherwise or when
 * no color literal is found.
 */
function contrastColorFor(inner: string): string {
  const rgb = parseFirstColor(inner);
  if (rgb === null) return CONTRAST_DARK;
  return relativeLuminance(rgb[0], rgb[1], rgb[2]) > LIGHT_BG_LUMINANCE
    ? CONTRAST_DARK
    : CONTRAST_LIGHT;
}

/**
 * Extracts the first color literal (hex or `rgb()`) from a string.
 *
 * @param str string to scan.
 * @returns `[r, g, b]` in 0-255, or null.
 */
function parseFirstColor(str: string): [number, number, number] | null {
  const hex = HEX_COLOR_RE.exec(str);
  if (hex) {
    const h = hex[0].slice(1);
    const full =
      h.length === 3 || h.length === 4
        ? [...h.slice(0, 3)].map((c) => c + c).join('')
        : h.slice(0, 6);
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return null;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgb = RGB_COLOR_RE.exec(str);
  if (rgb) {
    const parts = rgb[1]!.split(/[\s,/]+/).filter((p) => p.length > 0);
    const channels = parts.slice(0, 3).map((p) => {
      const pct = p.endsWith('%');
      const v = parseFloat(p);
      if (Number.isNaN(v)) return 0;
      return pct ? (v / 100) * 255 : v;
    });
    if (channels.length === 3) return channels as [number, number, number];
  }
  return null;
}

/**
 * Computes WCAG relative luminance of an sRGB color.
 *
 * @param r red channel 0-255.
 * @param g green channel 0-255.
 * @param b blue channel 0-255.
 * @returns luminance in 0-1.
 */
function relativeLuminance(r: number, g: number, b: number): number {
  const lin = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
