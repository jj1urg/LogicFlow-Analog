/**
 * TeX-compatible math / engineering label parser, DOM-independent layout engine,
 * and LaTeX / Typst exporter (pure TypeScript).
 *
 * Supports:
 * - Radicals: `\sqrt{2}`, `\sqrt{LC}`, `\sqrt[3]{2}`
 * - Fractions: `\frac{1}{sC}`, `\dfrac{V_{in}}{R_1}`, `\tfrac{1}{2}`
 * - Subscripts & superscripts (nested & simultaneous): `R_1`, `V_{DD}`, `V_{DD}^+`, `10^{-3}`, `e^{-j\omega t}`
 * - Accents & bars: `~{RST}`, `\overline{Q}`, `\bar{x}`, `\underline{Z}`, `\hat{v}`, `\tilde{v}`, `\vec{E}`, `\dot{x}`, `\ddot{x}`
 * - Font styles: `\mathrm{k\Omega}`, `\text{rms}`, `\mathbf{E}`, `\mathit{...}`
 * - Standard math operators/functions: `\sin`, `\cos`, `\tan`, `\log`, `\ln`, `\exp`, `\lim`, etc.
 * - Full Greek alphabet (lower & upper) + engineering/math symbols (`\Omega`, `\mu`, `\pi`, `\parallel`, `\angle`, `\pm`, `\infty`, etc.)
 * - Delimiters & spacing: `\left(`, `\right)`, `\,`, `\;`, `\quad`, `\{`, `\}`, optional outer `$...$`
 */

export type MathAccentKind =
  | 'overbar'
  | 'bar'
  | 'hat'
  | 'tilde'
  | 'vec'
  | 'dot'
  | 'ddot'
  | 'underline';

export type MathStyleKind = 'rm' | 'bf' | 'it';

export type MathNode =
  | { kind: 'text'; text: string }
  | { kind: 'symbol'; cmd: string; glyph: string }
  | { kind: 'func'; name: string }
  | { kind: 'space'; em: number; tex: string }
  | { kind: 'group'; children: MathNode[]; style?: MathStyleKind }
  | { kind: 'script'; base: MathNode[]; sub?: MathNode[]; sup?: MathNode[] }
  | { kind: 'sqrt'; index?: MathNode[]; body: MathNode[] }
  | { kind: 'frac'; num: MathNode[]; den: MathNode[] }
  | { kind: 'accent'; accent: MathAccentKind; body: MathNode[] };

export interface LabelSegment {
  text: string;
  script: 'normal' | 'sub' | 'sup';
  overbar: boolean;
}

export type MathDrawOp =
  | {
      kind: 'text';
      x: number;
      /** Vertical offset relative to the expression's math axis (centerline = 0) */
      y: number;
      text: string;
      fontSize: number;
      italic: boolean;
      bold: boolean;
    }
  | {
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      strokeWidth: number;
    }
  | {
      kind: 'polyline';
      points: Array<{ x: number; y: number }>;
      strokeWidth: number;
    }
  | {
      kind: 'circle';
      cx: number;
      cy: number;
      r: number;
    };

export interface MathLayoutBox {
  width: number;
  /** Distance above math axis (y = 0) */
  ascent: number;
  /** Distance below math axis (y = 0) */
  descent: number;
  ops: MathDrawOp[];
}

export type TextMeasureFn = (
  text: string,
  fontSize: number,
  style: { italic: boolean; bold: boolean },
) => number;

interface SymbolInfo {
  glyph: string;
  tex: string;
  typst: string;
}

const SYMBOL_TABLE: Record<string, SymbolInfo> = {
  // Lowercase Greek
  alpha: { glyph: 'α', tex: '\\alpha', typst: 'alpha' },
  beta: { glyph: 'β', tex: '\\beta', typst: 'beta' },
  gamma: { glyph: 'γ', tex: '\\gamma', typst: 'gamma' },
  delta: { glyph: 'δ', tex: '\\delta', typst: 'delta' },
  epsilon: { glyph: 'ε', tex: '\\epsilon', typst: 'epsilon' },
  varepsilon: { glyph: 'ε', tex: '\\varepsilon', typst: 'epsilon' },
  zeta: { glyph: 'ζ', tex: '\\zeta', typst: 'zeta' },
  eta: { glyph: 'η', tex: '\\eta', typst: 'eta' },
  theta: { glyph: 'θ', tex: '\\theta', typst: 'theta' },
  vartheta: { glyph: 'ϑ', tex: '\\vartheta', typst: 'theta.alt' },
  iota: { glyph: 'ι', tex: '\\iota', typst: 'iota' },
  kappa: { glyph: 'κ', tex: '\\kappa', typst: 'kappa' },
  lambda: { glyph: 'λ', tex: '\\lambda', typst: 'lambda' },
  mu: { glyph: 'μ', tex: '\\mu', typst: 'mu' },
  nu: { glyph: 'ν', tex: '\\nu', typst: 'nu' },
  xi: { glyph: 'ξ', tex: '\\xi', typst: 'xi' },
  pi: { glyph: 'π', tex: '\\pi', typst: 'pi' },
  varpi: { glyph: 'ϖ', tex: '\\varpi', typst: 'pi.alt' },
  rho: { glyph: 'ρ', tex: '\\rho', typst: 'rho' },
  varrho: { glyph: 'ϱ', tex: '\\varrho', typst: 'rho.alt' },
  sigma: { glyph: 'σ', tex: '\\sigma', typst: 'sigma' },
  varsigma: { glyph: 'ς', tex: '\\varsigma', typst: 'sigma.alt' },
  tau: { glyph: 'τ', tex: '\\tau', typst: 'tau' },
  upsilon: { glyph: 'υ', tex: '\\upsilon', typst: 'upsilon' },
  phi: { glyph: 'φ', tex: '\\phi', typst: 'phi' },
  varphi: { glyph: 'φ', tex: '\\varphi', typst: 'phi' },
  chi: { glyph: 'χ', tex: '\\chi', typst: 'chi' },
  psi: { glyph: 'ψ', tex: '\\psi', typst: 'psi' },
  omega: { glyph: 'ω', tex: '\\omega', typst: 'omega' },

  // Uppercase Greek
  Gamma: { glyph: 'Γ', tex: '\\Gamma', typst: 'Gamma' },
  Delta: { glyph: 'Δ', tex: '\\Delta', typst: 'Delta' },
  Theta: { glyph: 'Θ', tex: '\\Theta', typst: 'Theta' },
  Lambda: { glyph: 'Λ', tex: '\\Lambda', typst: 'Lambda' },
  Xi: { glyph: 'Ξ', tex: '\\Xi', typst: 'Xi' },
  Pi: { glyph: 'Π', tex: '\\Pi', typst: 'Pi' },
  Sigma: { glyph: 'Σ', tex: '\\Sigma', typst: 'Sigma' },
  Upsilon: { glyph: 'Υ', tex: '\\Upsilon', typst: 'Upsilon' },
  Phi: { glyph: 'Φ', tex: '\\Phi', typst: 'Phi' },
  Psi: { glyph: 'Ψ', tex: '\\Psi', typst: 'Psi' },
  Omega: { glyph: 'Ω', tex: '\\Omega', typst: 'Omega' },
  ohm: { glyph: 'Ω', tex: '\\Omega', typst: 'Omega' },

  // Engineering & Math operators / relations
  pm: { glyph: '±', tex: '\\pm', typst: 'plus.minus' },
  mp: { glyph: '∓', tex: '\\mp', typst: 'minus.plus' },
  times: { glyph: '×', tex: '\\times', typst: 'times' },
  cdot: { glyph: '·', tex: '\\cdot', typst: 'dot' },
  div: { glyph: '÷', tex: '\\div', typst: 'div' },
  ast: { glyph: '∗', tex: '\\ast', typst: 'ast' },
  star: { glyph: '⋆', tex: '\\star', typst: 'star' },
  circ: { glyph: '°', tex: '\\circ', typst: 'circle.small' },
  deg: { glyph: '°', tex: '^\\circ', typst: 'degree' },
  degree: { glyph: '°', tex: '^\\circ', typst: 'degree' },
  infty: { glyph: '∞', tex: '\\infty', typst: 'infinity' },
  partial: { glyph: '∂', tex: '\\partial', typst: 'diff' },
  nabla: { glyph: '∇', tex: '\\nabla', typst: 'nabla' },
  angle: { glyph: '∠', tex: '\\angle', typst: 'angle' },
  measuredangle: { glyph: '∡', tex: '\\measuredangle', typst: 'angle.spheric' },
  parallel: { glyph: '∥', tex: '\\parallel', typst: 'parallel' },
  perp: { glyph: '⊥', tex: '\\perp', typst: 'perp' },
  approx: { glyph: '≈', tex: '\\approx', typst: 'approx' },
  sim: { glyph: '∼', tex: '\\sim', typst: 'tilde.op' },
  simeq: { glyph: '≃', tex: '\\simeq', typst: 'tilde.eq' },
  cong: { glyph: '≅', tex: '\\cong', typst: 'tilde.equiv' },
  equiv: { glyph: '≡', tex: '\\equiv', typst: 'equiv' },
  neq: { glyph: '≠', tex: '\\neq', typst: '!=' },
  ne: { glyph: '≠', tex: '\\ne', typst: '!=' },
  le: { glyph: '≤', tex: '\\le', typst: '<=' },
  leq: { glyph: '≤', tex: '\\leq', typst: '<=' },
  ge: { glyph: '≥', tex: '\\ge', typst: '>=' },
  geq: { glyph: '≥', tex: '\\geq', typst: '>=' },
  ll: { glyph: '≪', tex: '\\ll', typst: 'lt.double' },
  gg: { glyph: '≫', tex: '\\gg', typst: 'gt.double' },
  propto: { glyph: '∝', tex: '\\propto', typst: 'prop' },
  oplus: { glyph: '⊕', tex: '\\oplus', typst: 'plus.circle' },
  otimes: { glyph: '⊗', tex: '\\otimes', typst: 'times.circle' },
  wedge: { glyph: '∧', tex: '\\wedge', typst: 'and' },
  vee: { glyph: '∨', tex: '\\vee', typst: 'or' },
  neg: { glyph: '¬', tex: '\\neg', typst: 'not' },
  lnot: { glyph: '¬', tex: '\\lnot', typst: 'not' },

  // Arrows
  to: { glyph: '→', tex: '\\to', typst: 'arrow.r' },
  rightarrow: { glyph: '→', tex: '\\rightarrow', typst: 'arrow.r' },
  leftarrow: { glyph: '←', tex: '\\leftarrow', typst: 'arrow.l' },
  leftrightarrow: { glyph: '↔', tex: '\\leftrightarrow', typst: 'arrow.l.r' },
  Rightarrow: { glyph: '⇒', tex: '\\Rightarrow', typst: 'arrow.r.double' },
  Leftarrow: { glyph: '⇐', tex: '\\Leftarrow', typst: 'arrow.l.double' },
  Leftrightarrow: { glyph: '⇔', tex: '\\Leftrightarrow', typst: 'arrow.l.r.double' },
  implies: { glyph: '⇒', tex: '\\implies', typst: 'arrow.r.double.long' },
  iff: { glyph: '⇔', tex: '\\iff', typst: 'arrow.l.r.double.long' },
  uparrow: { glyph: '↑', tex: '\\uparrow', typst: 'arrow.t' },
  downarrow: { glyph: '↓', tex: '\\downarrow', typst: 'arrow.b' },

  // Misc symbols & delimiters
  dots: { glyph: '…', tex: '\\dots', typst: 'dots.h' },
  ldots: { glyph: '…', tex: '\\ldots', typst: 'dots.h' },
  cdots: { glyph: '⋯', tex: '\\cdots', typst: 'dots.c' },
  ell: { glyph: 'ℓ', tex: '\\ell', typst: 'ell' },
  hbar: { glyph: 'ℏ', tex: '\\hbar', typst: 'planck.reduce' },
  forall: { glyph: '∀', tex: '\\forall', typst: 'forall' },
  exists: { glyph: '∃', tex: '\\exists', typst: 'exists' },
  in: { glyph: '∈', tex: '\\in', typst: 'in' },
  notin: { glyph: '∉', tex: '\\notin', typst: 'in.not' },
  subset: { glyph: '⊂', tex: '\\subset', typst: 'subset' },
  subseteq: { glyph: '⊆', tex: '\\subseteq', typst: 'subset.eq' },
  cup: { glyph: '∪', tex: '\\cup', typst: 'union' },
  cap: { glyph: '∩', tex: '\\cap', typst: 'sect' },
  dagger: { glyph: '†', tex: '\\dagger', typst: 'dagger' },
  prime: { glyph: '′', tex: '\\prime', typst: "'" },
  langle: { glyph: '⟨', tex: '\\langle', typst: 'angle.l' },
  rangle: { glyph: '⟩', tex: '\\rangle', typst: 'angle.r' },
  lfloor: { glyph: '⌊', tex: '\\lfloor', typst: 'floor.l' },
  rfloor: { glyph: '⌋', tex: '\\rfloor', typst: 'floor.r' },
  lceil: { glyph: '⌈', tex: '\\lceil', typst: 'ceil.l' },
  rceil: { glyph: '⌉', tex: '\\rceil', typst: 'ceil.r' },
  Re: { glyph: 'Re', tex: '\\Re', typst: 'Re' },
  Im: { glyph: 'Im', tex: '\\Im', typst: 'Im' },
};

const MATH_FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'arcsin',
  'arccos',
  'arctan',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'ln',
  'lg',
  'exp',
  'max',
  'min',
  'arg',
  'det',
  'lim',
  'gcd',
]);

const UNICODE_TO_SYMBOL_INFO: Record<string, SymbolInfo> = {};
for (const info of Object.values(SYMBOL_TABLE)) {
  if (info.glyph.length === 1 && !UNICODE_TO_SYMBOL_INFO[info.glyph]) {
    UNICODE_TO_SYMBOL_INFO[info.glyph] = info;
  }
}
// Prefer standard degree & ohm mappings for literal unicode chars
UNICODE_TO_SYMBOL_INFO['Ω'] = SYMBOL_TABLE.Omega;
UNICODE_TO_SYMBOL_INFO['°'] = SYMBOL_TABLE.deg;

const SYMBOL_REGEX = new RegExp(
  Object.keys(SYMBOL_TABLE)
    .sort((a, b) => b.length - a.length)
    .map((k) => `\\\\${k}(?![a-zA-Z])`)
    .join('|'),
  'g',
);

export function expandMathSymbols(raw: string): string {
  if (!raw.includes('\\')) return raw;
  return raw.replace(SYMBOL_REGEX, (m) => {
    const key = m.slice(1);
    return SYMBOL_TABLE[key]?.glyph ?? m;
  });
}

/** Strip a matching pair of outer `$ ... $` wrappers if present */
function stripOuterDollars(raw: string): string {
  const s = raw.trim();
  if (s.length >= 2 && s.startsWith('$') && s.endsWith('$')) {
    const inner = s.slice(1, -1);
    if (!inner.includes('$')) return inner;
  }
  return raw;
}

/**
 * Recursive-descent parser turning TeX-compatible math strings into an AST.
 */
export function parseMathAst(raw: string): MathNode[] {
  const src = stripOuterDollars(raw);
  let pos = 0;

  const peek = () => (pos < src.length ? src[pos] : '');

  const skipSpaces = () => {
    while (pos < src.length && src[pos] === ' ') pos++;
  };

  const readBraced = (): MathNode[] => {
    if (peek() !== '{') return [];
    pos++; // consume '{'
    const nodes = parseSequence('}');
    if (peek() === '}') pos++; // consume '}'
    return nodes;
  };

  const readBracketed = (): MathNode[] | undefined => {
    if (peek() !== '[') return undefined;
    pos++; // consume '['
    const nodes = parseSequence(']');
    if (peek() === ']') pos++; // consume ']'
    return nodes;
  };

  const readArgument = (): MathNode[] => {
    skipSpaces();
    if (pos >= src.length) return [];
    if (peek() === '{') return readBraced();
    const atom = parseAtom();
    return atom ? [atom] : [];
  };

  const readPlainBracedText = (): string | null => {
    skipSpaces();
    if (peek() !== '{') return null;
    pos++; // '{'
    let depth = 1;
    let out = '';
    while (pos < src.length && depth > 0) {
      const c = src[pos++];
      if (c === '{') {
        depth++;
        out += c;
      } else if (c === '}') {
        depth--;
        if (depth > 0) out += c;
      } else {
        out += c;
      }
    }
    return out;
  };

  const parseCommand = (): MathNode | null => {
    // Assumes src[pos] === '\\'
    pos++;
    if (pos >= src.length) return { kind: 'text', text: '\\' };

    const next = src[pos];
    // Single-character punctuation commands
    if (!/[a-zA-Z]/.test(next)) {
      pos++;
      switch (next) {
        case ',':
          return { kind: 'space', em: 0.17, tex: '\\,' };
        case ':':
          return { kind: 'space', em: 0.22, tex: '\\:' };
        case ';':
          return { kind: 'space', em: 0.28, tex: '\\;' };
        case '!':
          return { kind: 'space', em: -0.1, tex: '\\!' };
        case ' ':
          return { kind: 'space', em: 0.33, tex: '\\ ' };
        case '{':
        case '}':
        case '%':
        case '_':
        case '&':
        case '#':
        case '$':
          return { kind: 'text', text: next };
        case '|':
          return { kind: 'symbol', cmd: 'parallel', glyph: '‖' };
        case '\\':
          return { kind: 'space', em: 0.35, tex: '\\ ' };
        default:
          return { kind: 'text', text: next };
      }
    }

    // Read alphabetic command name
    const start = pos;
    while (pos < src.length && /[a-zA-Z]/.test(src[pos])) pos++;
    const cmd = src.slice(start, pos);

    // Spacing commands
    if (cmd === 'quad') return { kind: 'space', em: 0.85, tex: '\\quad' };
    if (cmd === 'qquad') return { kind: 'space', em: 1.5, tex: '\\qquad' };
    if (cmd === 'enspace') return { kind: 'space', em: 0.45, tex: '\\;' };

    // Delimiter sizing prefixes (\left( \right) \left. \right.)
    if (cmd === 'left' || cmd === 'right' || cmd === 'big' || cmd === 'Big' || cmd === 'bigg') {
      skipSpaces();
      if (pos >= src.length) return null;
      if (src[pos] === '.') {
        pos++;
        return null;
      }
      if (src[pos] === '\\') {
        return parseCommand();
      }
      const delim = src[pos++];
      return { kind: 'text', text: delim };
    }

    // Radicals: \sqrt[n]{body} or \sqrt{body}
    if (cmd === 'sqrt') {
      skipSpaces();
      const index = readBracketed();
      const body = readArgument();
      return { kind: 'sqrt', index, body };
    }

    // Fractions: \frac{num}{den}, \dfrac{num}{den}, \tfrac{num}{den}
    if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac' || cmd === 'cfrac') {
      const num = readArgument();
      const den = readArgument();
      return { kind: 'frac', num, den };
    }

    // Accents & bars
    const accentMap: Record<string, MathAccentKind> = {
      overline: 'overbar',
      bar: 'bar',
      underline: 'underline',
      hat: 'hat',
      widehat: 'hat',
      tilde: 'tilde',
      widetilde: 'tilde',
      vec: 'vec',
      overrightarrow: 'vec',
      dot: 'dot',
      ddot: 'ddot',
    };
    if (accentMap[cmd]) {
      const body = readArgument();
      return { kind: 'accent', accent: accentMap[cmd], body };
    }

    // Text / font style commands
    if (cmd === 'text' || cmd === 'textrm' || cmd === 'mbox') {
      const plain = readPlainBracedText();
      if (plain !== null) {
        return { kind: 'group', style: 'rm', children: [{ kind: 'text', text: plain }] };
      }
      return { kind: 'group', style: 'rm', children: readArgument() };
    }
    if (
      cmd === 'mathrm' ||
      cmd === 'rm' ||
      cmd === 'mathsf' ||
      cmd === 'mathtt' ||
      cmd === 'operatorname'
    ) {
      return { kind: 'group', style: 'rm', children: readArgument() };
    }
    if (
      cmd === 'mathbf' ||
      cmd === 'bf' ||
      cmd === 'bm' ||
      cmd === 'boldsymbol' ||
      cmd === 'textbf'
    ) {
      return { kind: 'group', style: 'bf', children: readArgument() };
    }
    if (cmd === 'mathit' || cmd === 'it' || cmd === 'textit') {
      return { kind: 'group', style: 'it', children: readArgument() };
    }

    // Standard math operator names (\sin, \cos, \log, ...)
    if (MATH_FUNCTIONS.has(cmd)) {
      return { kind: 'func', name: cmd };
    }

    // Symbols (Greek, engineering, relations, arrows)
    if (SYMBOL_TABLE[cmd]) {
      return { kind: 'symbol', cmd, glyph: SYMBOL_TABLE[cmd].glyph };
    }

    // Unknown command: preserve gracefully as literal text
    return { kind: 'text', text: `\\${cmd}` };
  };

  const parseAtom = (): MathNode | null => {
    if (pos >= src.length) return null;
    const ch = src[pos];

    // LogicFlow-compatible overbar: ~{RST}
    if (ch === '~' && src[pos + 1] === '{') {
      pos++; // consume '~'
      const body = readBraced();
      return { kind: 'accent', accent: 'overbar', body };
    }

    // Braced group: {...}
    if (ch === '{') {
      const children = readBraced();
      return { kind: 'group', children };
    }

    // TeX backslash command
    if (ch === '\\') {
      return parseCommand();
    }

    // Single literal character
    pos++;
    return { kind: 'text', text: ch };
  };

  const parseSequence = (stopChar?: string): MathNode[] => {
    const out: MathNode[] = [];

    while (pos < src.length) {
      const ch = src[pos];
      if (stopChar && ch === stopChar) break;

      // Script attached to previous atom (or empty base if leading)
      if (ch === '_' || ch === '^') {
        const prev = out.length > 0 ? out[out.length - 1] : null;
        let scriptNode: Extract<MathNode, { kind: 'script' }>;
        if (prev && prev.kind === 'script') {
          scriptNode = prev;
        } else {
          const base = prev ? [out.pop()!] : [];
          scriptNode = { kind: 'script', base };
          out.push(scriptNode);
        }

        while (pos < src.length && (src[pos] === '_' || src[pos] === '^')) {
          const isSub = src[pos] === '_';
          pos++;
          const arg = readArgument();
          if (isSub) {
            scriptNode.sub = scriptNode.sub ? [...scriptNode.sub, ...arg] : arg;
          } else {
            scriptNode.sup = scriptNode.sup ? [...scriptNode.sup, ...arg] : arg;
          }
        }
        continue;
      }

      const atom = parseAtom();
      if (!atom) continue;

      // Coalesce adjacent plain text nodes ONLY when the next char is not a script
      const nextCh = pos < src.length ? src[pos] : '';
      const last = out.length > 0 ? out[out.length - 1] : null;
      if (
        atom.kind === 'text' &&
        last &&
        last.kind === 'text' &&
        nextCh !== '_' &&
        nextCh !== '^'
      ) {
        last.text += atom.text;
      } else {
        out.push(atom);
      }
    }

    return out;
  };

  return parseSequence();
}

/**
 * Flatten an AST into legacy LabelSegment[] (retained for backward compatibility).
 */
export function parseMathLabel(raw: string): LabelSegment[] {
  const ast = parseMathAst(raw);
  const segs: LabelSegment[] = [];

  const pushText = (text: string, script: 'normal' | 'sub' | 'sup', overbar: boolean) => {
    if (!text) return;
    const prev = segs[segs.length - 1];
    if (prev && prev.script === script && prev.overbar === overbar) {
      prev.text += text;
    } else {
      segs.push({ text, script, overbar });
    }
  };

  const walk = (nodes: MathNode[], script: 'normal' | 'sub' | 'sup', overbar: boolean) => {
    for (const n of nodes) {
      switch (n.kind) {
        case 'text':
          pushText(n.text, script, overbar);
          break;
        case 'symbol':
          pushText(n.glyph, script, overbar);
          break;
        case 'func':
          pushText(n.name, script, overbar);
          break;
        case 'space':
          pushText(n.em >= 0.15 ? ' ' : '', script, overbar);
          break;
        case 'group':
          walk(n.children, script, overbar);
          break;
        case 'script':
          walk(n.base, script, overbar);
          if (n.sub) walk(n.sub, 'sub', overbar);
          if (n.sup) walk(n.sup, 'sup', overbar);
          break;
        case 'sqrt':
          if (n.index && n.index.length > 0) {
            walk(n.index, 'sup', overbar);
          }
          pushText('√', script, overbar);
          walk(n.body, script, true);
          break;
        case 'frac':
          pushText('(', script, overbar);
          walk(n.num, script, overbar);
          pushText(')/(', script, overbar);
          walk(n.den, script, overbar);
          pushText(')', script, overbar);
          break;
        case 'accent': {
          const isBar = n.accent === 'overbar' || n.accent === 'bar';
          walk(n.body, script, overbar || isBar);
          break;
        }
      }
    }
  };

  walk(ast, 'normal', false);
  return segs;
}

/** Plain unicode string (for menus, tooltips, titles) */
export function formatPlainMathLabel(raw: string): string {
  const ast = parseMathAst(raw);
  const renderPlain = (nodes: MathNode[]): string =>
    nodes
      .map((n) => {
        switch (n.kind) {
          case 'text':
            return n.text;
          case 'symbol':
            return n.glyph;
          case 'func':
            return n.name;
          case 'space':
            return n.em >= 0.15 ? ' ' : '';
          case 'group':
            return renderPlain(n.children);
          case 'script':
            return (
              renderPlain(n.base) +
              (n.sub ? renderPlain(n.sub) : '') +
              (n.sup ? `^${renderPlain(n.sup)}` : '')
            );
          case 'sqrt': {
            const inner = renderPlain(n.body);
            const idx = n.index && n.index.length > 0 ? `${renderPlain(n.index)}` : '';
            return `${idx}√(${inner})`;
          }
          case 'frac':
            return `(${renderPlain(n.num)})/(${renderPlain(n.den)})`;
          case 'accent':
            return renderPlain(n.body);
        }
      })
      .join('');
  return renderPlain(ast);
}

/**
 * DOM-independent fallback character width estimator (used for SVG export & bounds estimation).
 */
export function estimateTextWidth(
  text: string,
  fontSize: number,
  style: { italic: boolean; bold: boolean } = { italic: false, bold: false },
): number {
  let units = 0;
  for (const ch of text) {
    if (ch === ' ') {
      units += 0.28;
    } else if ("ijlI1.,:;!|'′".includes(ch)) {
      units += 0.32;
    } else if ('()[]{}ftsr-−'.includes(ch)) {
      units += 0.38;
    } else if ('mwMWΩΣΔΦΨΘΠ∞'.includes(ch)) {
      units += 0.78;
    } else if (/[A-Z]/.test(ch)) {
      units += 0.66;
    } else if (/[0-9]/.test(ch)) {
      units += 0.54;
    } else if (ch.charCodeAt(0) > 0x2e80) {
      // CJK wide characters
      units += 0.98;
    } else {
      units += 0.52;
    }
  }
  const boldFactor = style.bold ? 1.05 : 1;
  const italicFactor = style.italic ? 1.02 : 1;
  return units * fontSize * boldFactor * italicFactor;
}

interface LayoutStyle {
  fontSize: number;
  italic: boolean;
  bold: boolean;
}

function offsetOps(ops: MathDrawOp[], dx: number, dy: number): MathDrawOp[] {
  if (dx === 0 && dy === 0) return ops;
  return ops.map((op) => {
    switch (op.kind) {
      case 'text':
        return { ...op, x: op.x + dx, y: op.y + dy };
      case 'line':
        return { ...op, x1: op.x1 + dx, y1: op.y1 + dy, x2: op.x2 + dx, y2: op.y2 + dy };
      case 'polyline':
        return { ...op, points: op.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
      case 'circle':
        return { ...op, cx: op.cx + dx, cy: op.cy + dy };
    }
  });
}

function layoutNodes(
  nodes: MathNode[],
  style: LayoutStyle,
  measureText: TextMeasureFn,
): MathLayoutBox {
  const ops: MathDrawOp[] = [];
  let cursorX = 0;
  let ascent = style.fontSize * 0.52;
  let descent = style.fontSize * 0.52;

  if (nodes.length === 0) {
    return { width: 0, ascent, descent, ops };
  }

  for (let idx = 0; idx < nodes.length; idx++) {
    const node = nodes[idx];
    const box = layoutSingleNode(node, style, measureText);
    ops.push(...offsetOps(box.ops, cursorX, 0));
    cursorX += box.width;
    if (box.ascent > ascent) ascent = box.ascent;
    if (box.descent > descent) descent = box.descent;

    // Subtle thin space after a math function name when followed by an identifier/number (e.g. `\sin x`)
    if (node.kind === 'func' && idx + 1 < nodes.length) {
      const next = nodes[idx + 1];
      const nextStartsDelim = next.kind === 'text' && /^[([]/.test(next.text);
      if (!nextStartsDelim && next.kind !== 'space' && next.kind !== 'script') {
        cursorX += style.fontSize * 0.16;
      }
    }
  }

  return { width: cursorX, ascent, descent, ops };
}

function layoutSingleNode(
  node: MathNode,
  style: LayoutStyle,
  measureText: TextMeasureFn,
): MathLayoutBox {
  const fs = style.fontSize;
  const strokeW = Math.max(0.9, fs * 0.075);

  switch (node.kind) {
    case 'text': {
      // Keep pure numbers / punctuation / operators upright inside italic RefDes if desired?
      // Preserve explicit style for full consistency with existing RefDes/Value styling.
      const w = measureText(node.text, fs, { italic: style.italic, bold: style.bold });
      return {
        width: w,
        ascent: fs * 0.52,
        descent: fs * 0.52,
        ops: [
          {
            kind: 'text',
            x: 0,
            y: 0,
            text: node.text,
            fontSize: fs,
            italic: style.italic,
            bold: style.bold,
          },
        ],
      };
    }

    case 'symbol': {
      // Uppercase Greek and mathematical operators look cleaner upright
      const isOperatorOrUpper =
        /^[A-Z]/.test(node.cmd) ||
        node.cmd === 'ohm' ||
        !/^[a-z]+$/.test(node.cmd) ||
        !'αβγδεζηθϑικλμνξπϖρϱσςτυφχψω'.includes(node.glyph);
      const italic = isOperatorOrUpper ? false : style.italic;
      const w = measureText(node.glyph, fs, { italic, bold: style.bold });
      // Add gentle breathing space around binary relations / arrows
      const isSpacedRel =
        /^(approx|sim|simeq|cong|equiv|neq|ne|le|leq|ge|geq|ll|gg|propto|to|rightarrow|leftarrow|leftrightarrow|Rightarrow|Leftarrow|Leftrightarrow|implies|iff|parallel|perp|times|div|pm|mp)$/.test(
          node.cmd,
        );
      const pad = isSpacedRel ? fs * 0.12 : 0;
      return {
        width: w + pad * 2,
        ascent: fs * 0.52,
        descent: fs * 0.52,
        ops: [
          {
            kind: 'text',
            x: pad,
            y: 0,
            text: node.glyph,
            fontSize: fs,
            italic,
            bold: style.bold,
          },
        ],
      };
    }

    case 'func': {
      const w = measureText(node.name, fs, { italic: false, bold: style.bold });
      return {
        width: w,
        ascent: fs * 0.52,
        descent: fs * 0.52,
        ops: [
          {
            kind: 'text',
            x: 0,
            y: 0,
            text: node.name,
            fontSize: fs,
            italic: false,
            bold: style.bold,
          },
        ],
      };
    }

    case 'space': {
      return {
        width: fs * node.em,
        ascent: fs * 0.5,
        descent: fs * 0.5,
        ops: [],
      };
    }

    case 'group': {
      const nextStyle: LayoutStyle = {
        fontSize: fs,
        italic: node.style === 'rm' ? false : node.style === 'it' ? true : style.italic,
        bold: node.style === 'bf' ? true : style.bold,
      };
      return layoutNodes(node.children, nextStyle, measureText);
    }

    case 'script': {
      const baseBox = layoutNodes(node.base, style, measureText);
      const scriptFs = Math.max(7.5, fs * 0.72);
      const scriptStyle: LayoutStyle = {
        fontSize: scriptFs,
        italic: style.italic,
        bold: style.bold,
      };

      const ops: MathDrawOp[] = [...baseBox.ops];
      let scriptW = 0;
      let ascent = baseBox.ascent;
      let descent = baseBox.descent;
      const attachX = baseBox.width + (style.italic && baseBox.width > 0 ? fs * 0.04 : 0);

      if (node.sub && node.sub.length > 0) {
        const subBox = layoutNodes(node.sub, scriptStyle, measureText);
        const subY = Math.max(fs * 0.3, baseBox.descent - scriptFs * 0.25);
        ops.push(...offsetOps(subBox.ops, attachX, subY));
        scriptW = Math.max(scriptW, subBox.width);
        descent = Math.max(descent, subY + subBox.descent);
      }

      if (node.sup && node.sup.length > 0) {
        const supBox = layoutNodes(node.sup, scriptStyle, measureText);
        const supY = -Math.max(fs * 0.34, baseBox.ascent - scriptFs * 0.2);
        ops.push(...offsetOps(supBox.ops, attachX, supY));
        scriptW = Math.max(scriptW, supBox.width);
        ascent = Math.max(ascent, -supY + supBox.ascent);
      }

      return {
        width: attachX + scriptW,
        ascent,
        descent,
        ops,
      };
    }

    case 'sqrt': {
      const bodyBox = layoutNodes(node.body, style, measureText);
      const padTop = Math.max(2.2, fs * 0.16);
      const padLeft = Math.max(1.8, fs * 0.12);
      const padRight = Math.max(1.8, fs * 0.14);
      const radW = Math.max(7.5, fs * 0.58);

      const topY = -(bodyBox.ascent + padTop);
      const botY = Math.max(fs * 0.42, bodyBox.descent - fs * 0.04);

      let indexXShift = 0;
      let indexAscent = 0;
      const ops: MathDrawOp[] = [];

      if (node.index && node.index.length > 0) {
        const idxFs = Math.max(7, fs * 0.55);
        const idxBox = layoutNodes(
          node.index,
          { fontSize: idxFs, italic: style.italic, bold: style.bold },
          measureText,
        );
        const hookShoulderX = radW * 0.28;
        indexXShift = Math.max(0, idxBox.width - hookShoulderX + 1.5);
        const idxX = indexXShift + hookShoulderX - idxBox.width - 1;
        const idxY = topY + (botY - topY) * 0.34 - idxBox.descent * 0.4;
        ops.push(...offsetOps(idxBox.ops, idxX, idxY));
        indexAscent = Math.max(0, -idxY + idxBox.ascent);
      }

      const rx = indexXShift;
      const bodyX = rx + radW + padLeft;
      const endX = bodyX + bodyBox.width + padRight;

      // Crisp geometric radical check + horizontal vinculum bar
      const hookMidY = topY + (botY - topY) * 0.58;
      ops.push({
        kind: 'polyline',
        points: [
          { x: rx, y: hookMidY + fs * 0.08 },
          { x: rx + radW * 0.24, y: hookMidY },
          { x: rx + radW * 0.52, y: botY },
          { x: rx + radW, y: topY },
          { x: endX, y: topY },
        ],
        strokeWidth: strokeW,
      });

      ops.push(...offsetOps(bodyBox.ops, bodyX, 0));

      return {
        width: endX,
        ascent: Math.max(-topY + strokeW * 0.7, indexAscent),
        descent: Math.max(bodyBox.descent, botY + strokeW * 0.6),
        ops,
      };
    }

    case 'frac': {
      const innerFs = Math.max(7.5, fs * 0.78);
      const innerStyle: LayoutStyle = {
        fontSize: innerFs,
        italic: style.italic,
        bold: style.bold,
      };
      const numBox = layoutNodes(node.num, innerStyle, measureText);
      const denBox = layoutNodes(node.den, innerStyle, measureText);

      const hPad = Math.max(2.5, fs * 0.16);
      const vGap = Math.max(2.2, fs * 0.14);
      const barW = Math.max(numBox.width, denBox.width) + hPad * 2;
      const sidePad = Math.max(1.2, fs * 0.08);

      const numX = sidePad + (barW - numBox.width) / 2;
      const denX = sidePad + (barW - denBox.width) / 2;
      const numY = -(vGap + numBox.descent);
      const denY = vGap + denBox.ascent;

      const ops: MathDrawOp[] = [
        ...offsetOps(numBox.ops, numX, numY),
        {
          kind: 'line',
          x1: sidePad,
          y1: 0,
          x2: sidePad + barW,
          y2: 0,
          strokeWidth: strokeW,
        },
        ...offsetOps(denBox.ops, denX, denY),
      ];

      return {
        width: barW + sidePad * 2,
        ascent: vGap + numBox.ascent + numBox.descent,
        descent: vGap + denBox.ascent + denBox.descent,
        ops,
      };
    }

    case 'accent': {
      const bodyBox = layoutNodes(node.body, style, measureText);
      const ops: MathDrawOp[] = [...bodyBox.ops];
      let ascent = bodyBox.ascent;
      let descent = bodyBox.descent;
      const bw = Math.max(bodyBox.width, fs * 0.45);
      const cx = bodyBox.width / 2;

      switch (node.accent) {
        case 'overbar':
        case 'bar': {
          const inset = node.accent === 'bar' ? Math.min(bw * 0.14, 2.2) : 0;
          const barY = -(bodyBox.ascent + Math.max(1.2, fs * 0.08));
          ops.push({
            kind: 'line',
            x1: inset,
            y1: barY,
            x2: Math.max(inset + 2, bodyBox.width - inset),
            y2: barY,
            strokeWidth: strokeW,
          });
          ascent = Math.max(ascent, -barY + strokeW);
          break;
        }
        case 'underline': {
          const barY = bodyBox.descent + Math.max(1.2, fs * 0.08);
          ops.push({
            kind: 'line',
            x1: 0,
            y1: barY,
            x2: bodyBox.width,
            y2: barY,
            strokeWidth: strokeW,
          });
          descent = Math.max(descent, barY + strokeW);
          break;
        }
        case 'hat': {
          const hw = Math.max(fs * 0.26, Math.min(bw * 0.45, fs * 0.55));
          const hh = Math.max(2.4, fs * 0.18);
          const baseY = -(bodyBox.ascent + Math.max(1, fs * 0.06));
          ops.push({
            kind: 'polyline',
            points: [
              { x: cx - hw, y: baseY },
              { x: cx, y: baseY - hh },
              { x: cx + hw, y: baseY },
            ],
            strokeWidth: strokeW,
          });
          ascent = Math.max(ascent, -(baseY - hh) + strokeW);
          break;
        }
        case 'tilde': {
          const hw = Math.max(fs * 0.28, Math.min(bw * 0.46, fs * 0.55));
          const amp = Math.max(1.2, fs * 0.08);
          const midY = -(bodyBox.ascent + Math.max(2, fs * 0.14));
          ops.push({
            kind: 'polyline',
            points: [
              { x: cx - hw, y: midY + amp * 0.7 },
              { x: cx - hw * 0.45, y: midY - amp },
              { x: cx, y: midY },
              { x: cx + hw * 0.45, y: midY + amp },
              { x: cx + hw, y: midY - amp * 0.7 },
            ],
            strokeWidth: strokeW,
          });
          ascent = Math.max(ascent, -(midY - amp) + strokeW);
          break;
        }
        case 'vec': {
          const hw = Math.max(fs * 0.32, bw * 0.5);
          const arrY = -(bodyBox.ascent + Math.max(2.4, fs * 0.18));
          const head = Math.max(2.4, fs * 0.16);
          const x1 = cx - hw;
          const x2 = cx + hw;
          ops.push({ kind: 'line', x1, y1: arrY, x2, y2: arrY, strokeWidth: strokeW });
          ops.push({
            kind: 'polyline',
            points: [
              { x: x2 - head, y: arrY - head * 0.65 },
              { x: x2, y: arrY },
              { x: x2 - head, y: arrY + head * 0.65 },
            ],
            strokeWidth: strokeW,
          });
          ascent = Math.max(ascent, -(arrY - head * 0.65) + strokeW);
          break;
        }
        case 'dot': {
          const r = Math.max(1.0, fs * 0.075);
          const cy = -(bodyBox.ascent + Math.max(2, fs * 0.16));
          ops.push({ kind: 'circle', cx, cy, r });
          ascent = Math.max(ascent, -(cy - r) + 0.5);
          break;
        }
        case 'ddot': {
          const r = Math.max(0.95, fs * 0.072);
          const cy = -(bodyBox.ascent + Math.max(2, fs * 0.16));
          const sep = Math.max(1.8, fs * 0.14);
          ops.push({ kind: 'circle', cx: cx - sep, cy, r });
          ops.push({ kind: 'circle', cx: cx + sep, cy, r });
          ascent = Math.max(ascent, -(cy - r) + 0.5);
          break;
        }
      }

      return { width: bodyBox.width, ascent, descent, ops };
    }
  }
}

/**
 * Lay out a TeX math label into DOM-independent vector draw operations.
 * Returned coordinates have `x in [0, width]` and `y = 0` on the expression math axis.
 */
export function layoutMathLabel(
  raw: string,
  options: {
    fontSize: number;
    italic?: boolean;
    bold?: boolean;
  },
  measureText: TextMeasureFn = estimateTextWidth,
): MathLayoutBox {
  const ast = parseMathAst(raw);
  return layoutNodes(
    ast,
    {
      fontSize: options.fontSize,
      italic: options.italic ?? false,
      bold: options.bold ?? false,
    },
    measureText,
  );
}

/**
 * Measure the approximate visual box of a math label without requiring a DOM canvas.
 */
export function measureMathLabelBox(
  raw: string,
  fontSize: number,
  options: { italic?: boolean; bold?: boolean } = {},
): { width: number; height: number; ascent: number; descent: number } {
  const box = layoutMathLabel(raw, { fontSize, ...options }, estimateTextWidth);
  return {
    width: box.width,
    height: box.ascent + box.descent,
    ascent: box.ascent,
    descent: box.descent,
  };
}

function escapeLatexTextChars(t: string): string {
  let out = '';
  for (const c of t) {
    const info = UNICODE_TO_SYMBOL_INFO[c];
    if (info) {
      out += info.tex;
    } else if (c === '%') {
      out += '\\%';
    } else if (c === '#') {
      out += '\\#';
    } else if (c === '&') {
      out += '\\&';
    } else {
      out += c;
    }
  }
  return out;
}

function isPurePlainWord(nodes: MathNode[]): string | null {
  if (nodes.length === 1 && nodes[0].kind === 'text' && /^[a-zA-Z]+$/.test(nodes[0].text)) {
    return nodes[0].text;
  }
  return null;
}

function astToLatex(nodes: MathNode[]): string {
  let out = '';
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const needsTrailingSpace = (cmd: string) => {
      const next = nodes[i + 1];
      if (!next) return false;
      if (next.kind === 'text' && /^[a-zA-Z]/.test(next.text)) return true;
      return cmd.length > 1 && next.kind === 'func';
    };

    switch (n.kind) {
      case 'text':
        out += escapeLatexTextChars(n.text);
        break;
      case 'symbol': {
        const tex = SYMBOL_TABLE[n.cmd]?.tex ?? `\\${n.cmd}`;
        out += tex;
        if (needsTrailingSpace(tex)) out += ' ';
        break;
      }
      case 'func': {
        const tex = `\\${n.name}`;
        out += tex;
        if (needsTrailingSpace(tex)) out += ' ';
        break;
      }
      case 'space':
        out += n.tex;
        break;
      case 'group': {
        const inner = astToLatex(n.children);
        if (n.style === 'rm') out += `\\mathrm{${inner}}`;
        else if (n.style === 'bf') out += `\\mathbf{${inner}}`;
        else if (n.style === 'it') out += `\\mathit{${inner}}`;
        else out += `{${inner}}`;
        break;
      }
      case 'script': {
        out += astToLatex(n.base);
        if (n.sub) {
          const word = isPurePlainWord(n.sub);
          const subTex = word && word.length > 1 ? `\\mathrm{${word}}` : astToLatex(n.sub);
          out += `_{${subTex}}`;
        }
        if (n.sup) {
          out += `^{${astToLatex(n.sup)}}`;
        }
        break;
      }
      case 'sqrt': {
        const idx = n.index && n.index.length > 0 ? `[${astToLatex(n.index)}]` : '';
        out += `\\sqrt${idx}{${astToLatex(n.body)}}`;
        break;
      }
      case 'frac': {
        out += `\\frac{${astToLatex(n.num)}}{${astToLatex(n.den)}}`;
        break;
      }
      case 'accent': {
        const word = isPurePlainWord(n.body);
        const bodyTex =
          n.accent === 'overbar' && word && word.length > 1
            ? `\\mathrm{${word}}`
            : astToLatex(n.body);
        const cmdMap: Record<MathAccentKind, string> = {
          overbar: '\\overline',
          bar: '\\bar',
          underline: '\\underline',
          hat: '\\hat',
          tilde: '\\tilde',
          vec: '\\vec',
          dot: '\\dot',
          ddot: '\\ddot',
        };
        out += `${cmdMap[n.accent]}{${bodyTex}}`;
        break;
      }
    }
  }
  return out;
}

/**
 * Convert an engineering/TeX label into LaTeX math mode
 * (e.g. `R_1` -> `$R_{1}$`, `10k\Omega` -> `$10\,\mathrm{k}\Omega$`, `100\sqrt{2}` -> `$100\sqrt{2}$`).
 */
export function formatLabelForLatex(raw: string): string {
  const trimmed = stripOuterDollars(raw).trim();
  if (!trimmed) return '';

  // Detect pure engineering quantity like "10 kΩ", "100 μF", "5 V" (no structural TeX commands)
  const hasStructuralTex =
    /[_^~{}]/.test(trimmed) ||
    /\\(sqrt|frac|dfrac|tfrac|overline|bar|underline|hat|tilde|vec|dot|ddot|mathrm|text|mathbf|mathit|sin|cos|tan|log|ln|exp|left|right)/.test(
      trimmed,
    );
  const qtyMatch = trimmed.match(/^([+-]?\d+(?:\.\d+)?)\s*([a-zA-Z\\Ωμ°%]+.*)$/);
  if (qtyMatch && !hasStructuralTex) {
    const num = qtyMatch[1];
    const unitRaw = expandMathSymbols(qtyMatch[2].trim());
    let unitTex = '';
    let asciiRun = '';
    const flushAscii = () => {
      if (asciiRun) {
        unitTex += `\\mathrm{${asciiRun}}`;
        asciiRun = '';
      }
    };
    for (const c of unitRaw) {
      if (/[a-zA-Z]/.test(c)) {
        asciiRun += c;
      } else {
        flushAscii();
        unitTex += escapeLatexTextChars(c);
      }
    }
    flushAscii();
    return `$${num}\\,${unitTex}$`;
  }

  const ast = parseMathAst(trimmed);
  return `$${astToLatex(ast)}$`;
}

function escapeTypstQuoted(t: string): string {
  return t.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function textToTypstMath(t: string): string {
  const parts: string[] = [];
  let run = '';
  const flushRun = () => {
    if (!run) return;
    if (/^[a-zA-Z]$/.test(run) || /^\d+(?:\.\d+)?$/.test(run) || /^[+\-=()/.,:|[\]]+$/.test(run)) {
      parts.push(run);
    } else {
      parts.push(`"${escapeTypstQuoted(run)}"`);
    }
    run = '';
  };

  for (const ch of t) {
    const sym = UNICODE_TO_SYMBOL_INFO[ch];
    if (sym) {
      flushRun();
      parts.push(sym.typst);
    } else if (ch === ' ') {
      flushRun();
    } else if (/[+\-=()/.,:|[\]]/.test(ch)) {
      flushRun();
      parts.push(ch);
    } else if (/\d/.test(ch) && run.length > 0 && !/^\d+(?:\.\d*)?$/.test(run)) {
      flushRun();
      run = ch;
    } else if (/[a-zA-Z]/.test(ch) && run.length > 0 && /^\d+(?:\.\d*)?$/.test(run)) {
      flushRun();
      run = ch;
    } else {
      run += ch;
    }
  }
  flushRun();
  return parts.join(' ');
}

function astToTypst(nodes: MathNode[]): string {
  const chunks: string[] = [];

  for (const n of nodes) {
    switch (n.kind) {
      case 'text': {
        const part = textToTypstMath(n.text);
        if (part) chunks.push(part);
        break;
      }
      case 'symbol': {
        const typ = SYMBOL_TABLE[n.cmd]?.typst ?? `"${escapeTypstQuoted(n.glyph)}"`;
        chunks.push(typ);
        break;
      }
      case 'func': {
        chunks.push(n.name);
        break;
      }
      case 'space': {
        if (n.em >= 0.7) chunks.push('quad');
        else if (n.em >= 0.15) chunks.push('thin');
        break;
      }
      case 'group': {
        const word = isPurePlainWord(n.children);
        if (n.style === 'rm') {
          if (word) chunks.push(`"${escapeTypstQuoted(word)}"`);
          else chunks.push(`upright(${astToTypst(n.children)})`);
        } else if (n.style === 'bf') {
          chunks.push(`bold(${astToTypst(n.children)})`);
        } else if (n.style === 'it') {
          chunks.push(`italic(${astToTypst(n.children)})`);
        } else {
          const inner = astToTypst(n.children);
          if (inner) chunks.push(inner);
        }
        break;
      }
      case 'script': {
        let baseStr = astToTypst(n.base);
        if (n.sub) {
          const word = isPurePlainWord(n.sub);
          const subStr =
            word && word.length > 1 ? `"${escapeTypstQuoted(word)}"` : astToTypst(n.sub);
          baseStr = `${baseStr}_(${subStr})`;
        }
        if (n.sup) {
          baseStr = `${baseStr}^(${astToTypst(n.sup)})`;
        }
        chunks.push(baseStr);
        break;
      }
      case 'sqrt': {
        const bodyStr = astToTypst(n.body);
        if (n.index && n.index.length > 0) {
          chunks.push(`root(${astToTypst(n.index)}, ${bodyStr})`);
        } else {
          chunks.push(`sqrt(${bodyStr})`);
        }
        break;
      }
      case 'frac': {
        chunks.push(`frac(${astToTypst(n.num)}, ${astToTypst(n.den)})`);
        break;
      }
      case 'accent': {
        const word = isPurePlainWord(n.body);
        const inner =
          n.accent === 'overbar' && word && word.length > 1
            ? `"${escapeTypstQuoted(word)}"`
            : astToTypst(n.body);
        const fnMap: Record<MathAccentKind, string> = {
          overbar: 'overline',
          bar: 'macron',
          underline: 'underline',
          hat: 'hat',
          tilde: 'tilde',
          vec: 'arrow',
          dot: 'dot',
          ddot: 'dot.double',
        };
        chunks.push(`${fnMap[n.accent]}(${inner})`);
        break;
      }
    }
  }

  return chunks.join(' ');
}

/**
 * Convert an engineering/TeX label into Typst math syntax
 * (e.g. `V_{DD}` -> `$V_("DD")$`, `10k\Omega` -> `$10 "k" Omega$`, `\sqrt{2}` -> `$sqrt(2)$`).
 */
export function formatLabelForTypst(raw: string): string {
  const trimmed = stripOuterDollars(raw).trim();
  if (!trimmed) return '""';
  const ast = parseMathAst(trimmed);
  return `$${astToTypst(ast)}$`;
}
