/**
 * Math / engineering label parser & formatter (DOM-independent pure TS).
 *
 * Supports:
 * - Subscripts: `R_1`, `V_{DD}`, `V_{out}`, `I_D`
 * - Superscripts: `10^3`, `s^{-1}`, `V^+`
 * - Overbars (LogicFlow-compatible): `~{RST}`, `WR_~{EN}`
 * - Greek & engineering symbols: `\Omega` -> Ω, `\mu` -> μ, `\pi` -> π, etc.
 */

export interface LabelSegment {
  text: string;
  script: 'normal' | 'sub' | 'sup';
  overbar: boolean;
}

const SYMBOL_REPLACEMENTS: Record<string, string> = {
  '\\Omega': 'Ω',
  '\\ohm': 'Ω',
  '\\omega': 'ω',
  '\\mu': 'μ',
  '\\pi': 'π',
  '\\theta': 'θ',
  '\\phi': 'φ',
  '\\varphi': 'φ',
  '\\Delta': 'Δ',
  '\\delta': 'δ',
  '\\Sigma': 'Σ',
  '\\sigma': 'σ',
  '\\alpha': 'α',
  '\\beta': 'β',
  '\\gamma': 'γ',
  '\\lambda': 'λ',
  '\\tau': 'τ',
  '\\eta': 'η',
  '\\pm': '±',
  '\\times': '×',
  '\\cdot': '·',
  '\\infty': '∞',
  '\\deg': '°',
  '\\le': '≤',
  '\\ge': '≥',
};

const SYMBOL_REGEX = new RegExp(
  Object.keys(SYMBOL_REPLACEMENTS)
    .sort((a, b) => b.length - a.length)
    .map((k) => k.replace(/\\/g, '\\\\'))
    .join('|'),
  'g',
);

export function expandMathSymbols(raw: string): string {
  if (!raw.includes('\\')) return raw;
  return raw.replace(SYMBOL_REGEX, (m) => SYMBOL_REPLACEMENTS[m] ?? m);
}

/**
 * Parse a math/engineering label into flat display segments for Canvas 2D & SVG `<tspan>`.
 */
export function parseMathLabel(raw: string): LabelSegment[] {
  const expanded = expandMathSymbols(raw);
  const segs: LabelSegment[] = [];
  let buf = '';

  const flush = () => {
    if (buf) {
      segs.push({ text: buf, script: 'normal', overbar: false });
      buf = '';
    }
  };

  let i = 0;
  while (i < expanded.length) {
    const ch = expanded[i];

    // Overbar: ~{...}
    if (ch === '~' && expanded[i + 1] === '{') {
      const close = expanded.indexOf('}', i + 2);
      if (close > i + 2) {
        flush();
        segs.push({ text: expanded.slice(i + 2, close), script: 'normal', overbar: true });
        i = close + 1;
        continue;
      }
    }

    // Subscript / Superscript: _x, _{...}, ^x, ^{...}
    if ((ch === '_' || ch === '^') && i + 1 < expanded.length) {
      const script: 'sub' | 'sup' = ch === '_' ? 'sub' : 'sup';
      if (expanded[i + 1] === '{') {
        const close = expanded.indexOf('}', i + 2);
        if (close > i + 2) {
          flush();
          segs.push({ text: expanded.slice(i + 2, close), script, overbar: false });
          i = close + 1;
          continue;
        }
      } else if (expanded[i + 1] !== ' ' && expanded[i + 1] !== '~') {
        flush();
        segs.push({ text: expanded[i + 1], script, overbar: false });
        i += 2;
        continue;
      }
    }

    buf += ch;
    i++;
  }
  flush();
  return segs;
}

/** Plain unicode string (for menus, tooltips, titles) */
export function formatPlainMathLabel(raw: string): string {
  return parseMathLabel(raw)
    .map((s) => s.text)
    .join('');
}

const UNICODE_TO_TEX: Record<string, string> = {
  Ω: '\\Omega',
  ω: '\\omega',
  μ: '\\mu',
  π: '\\pi',
  θ: '\\theta',
  φ: '\\phi',
  Δ: '\\Delta',
  δ: '\\delta',
  Σ: '\\Sigma',
  σ: '\\sigma',
  α: '\\alpha',
  β: '\\beta',
  γ: '\\gamma',
  λ: '\\lambda',
  τ: '\\tau',
  η: '\\eta',
  '±': '\\pm',
  '×': '\\times',
  '·': '\\cdot',
  '∞': '\\infty',
  '°': '^\\circ',
  '≤': '\\le',
  '≥': '\\ge',
};

/**
 * Convert an engineering label into LaTeX math mode (e.g. `R_1` -> `$R_{1}$`, `10k\Omega` -> `$10\,\mathrm{k\Omega}$`).
 */
export function formatLabelForLatex(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const segs = parseMathLabel(trimmed);
  const toTexChars = (t: string) =>
    t
      .split('')
      .map((c) => {
        if (UNICODE_TO_TEX[c]) return UNICODE_TO_TEX[c];
        if (c === '%') return '\\%';
        if (c === '#') return '\\#';
        if (c === '&') return '\\&';
        return c;
      })
      .join('');

  // Detect pure quantity like "10 kΩ", "100 μF", "5 V"
  const qtyMatch = trimmed.match(/^([+-]?\d+(?:\.\d+)?)\s*([a-zA-Z\\Ωμ°%]+.*)$/);
  if (qtyMatch && !trimmed.includes('_') && !trimmed.includes('^') && !trimmed.includes('~{')) {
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
        unitTex += toTexChars(c);
      }
    }
    flushAscii();
    return `$${num}\\,${unitTex}$`;
  }

  let body = '';
  for (const seg of segs) {
    const tex = toTexChars(seg.text);
    if (seg.overbar) {
      body += `\\overline{\\mathrm{${tex}}}`;
    } else if (seg.script === 'sub') {
      body +=
        seg.text.length > 1 && /^[a-zA-Z]+$/.test(seg.text) ? `_{\\mathrm{${tex}}}` : `_{${tex}}`;
    } else if (seg.script === 'sup') {
      body += `^{${tex}}`;
    } else {
      body += tex;
    }
  }
  return `$${body}$`;
}

const UNICODE_TO_TYPST: Record<string, string> = {
  Ω: 'Omega',
  ω: 'omega',
  μ: 'mu',
  π: 'pi',
  θ: 'theta',
  φ: 'phi',
  Δ: 'Delta',
  δ: 'delta',
  Σ: 'Sigma',
  σ: 'sigma',
  α: 'alpha',
  β: 'beta',
  γ: 'gamma',
  λ: 'lambda',
  τ: 'tau',
  η: 'eta',
  '±': 'plus.minus',
  '×': 'times',
  '·': 'dot',
  '∞': 'infinity',
  '°': 'degree',
  '≤': '<=',
  '≥': '>=',
};

/**
 * Convert an engineering label into Typst math syntax (e.g. `V_{DD}` -> `$V_"DD"$`, `10k\Omega` -> `$10 "k" Omega$`).
 */
export function formatLabelForTypst(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '""';
  const segs = parseMathLabel(trimmed);

  const escapeTypstText = (t: string) => t.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  const toTypstMathPart = (t: string): string => {
    const parts: string[] = [];
    let run = '';
    const flushRun = () => {
      if (!run) return;
      if (/^[a-zA-Z]$/.test(run) || /^\d+(?:\.\d+)?$/.test(run) || /^[+-=()/]+$/.test(run)) {
        parts.push(run);
      } else {
        parts.push(`"${escapeTypstText(run)}"`);
      }
      run = '';
    };
    for (const ch of t) {
      if (UNICODE_TO_TYPST[ch]) {
        flushRun();
        parts.push(UNICODE_TO_TYPST[ch]);
      } else if (ch === ' ') {
        flushRun();
      } else {
        run += ch;
      }
    }
    flushRun();
    return parts.join(' ');
  };

  const chunks: string[] = [];
  for (const seg of segs) {
    if (seg.overbar) {
      chunks.push(`overline("${escapeTypstText(seg.text)}")`);
    } else if (seg.script === 'sub') {
      const inner =
        seg.text.length > 1 && /^[a-zA-Z]+$/.test(seg.text)
          ? `"${escapeTypstText(seg.text)}"`
          : toTypstMathPart(seg.text);
      if (chunks.length > 0) {
        chunks[chunks.length - 1] = `${chunks[chunks.length - 1]}_(${inner})`;
      } else {
        chunks.push(`_(${inner})`);
      }
    } else if (seg.script === 'sup') {
      const inner = toTypstMathPart(seg.text);
      if (chunks.length > 0) {
        chunks[chunks.length - 1] = `${chunks[chunks.length - 1]}^(${inner})`;
      } else {
        chunks.push(`^(${inner})`);
      }
    } else {
      const part = toTypstMathPart(seg.text);
      if (part) chunks.push(part);
    }
  }
  return `$${chunks.join(' ')}$`;
}
