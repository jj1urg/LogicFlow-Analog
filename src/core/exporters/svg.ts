import { COMPONENT_CATALOG, getComponentBounds } from '../catalog';
import { computeComponentLabels } from '../labelLayout';
import { parseMathLabel } from '../mathLabel';
import { findWireCrossings, findWireJunctions } from '../routing';
import { buildSymbolPrimitives, SymbolPrimitive } from '../symbols';
import {
  ComponentInstance,
  ComponentType,
  SheetDocument,
  SvgExportOptions,
  SymbolStandard,
  Wire,
} from '../types';

function escXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
}

function svgMathText(
  raw: string,
  x: number,
  y: number,
  options: {
    fontSize: number;
    color: string;
    align: 'left' | 'center' | 'right';
    italic?: boolean;
    bold?: boolean;
    fontFamily: string;
  },
): string {
  const segs = parseMathLabel(raw);
  if (segs.length === 0) return '';
  const anchor =
    options.align === 'center' ? 'middle' : options.align === 'right' ? 'end' : 'start';
  const fontStyle = options.italic ? ' font-style="italic"' : '';
  const fontWeight = options.bold ? ' font-weight="600"' : '';

  const tspans = segs
    .map((s) => {
      const text = escXml(s.text);
      const over = s.overbar ? ' text-decoration="overline"' : '';
      if (s.script === 'sub') {
        const subSize = fmt(Math.max(8, options.fontSize * 0.72));
        return `<tspan font-size="${subSize}" baseline-shift="-28%"${over}>${text}</tspan>`;
      }
      if (s.script === 'sup') {
        const supSize = fmt(Math.max(8, options.fontSize * 0.72));
        return `<tspan font-size="${supSize}" baseline-shift="34%"${over}>${text}</tspan>`;
      }
      return over ? `<tspan${over}>${text}</tspan>` : text;
    })
    .join('');

  return `<text x="${fmt(x)}" y="${fmt(y)}" fill="${options.color}" font-family="${escXml(options.fontFamily)}" font-size="${fmt(options.fontSize)}" text-anchor="${anchor}" dominant-baseline="central"${fontStyle}${fontWeight}>${tspans}</text>`;
}

function primitiveToSvg(
  prim: SymbolPrimitive,
  baseStrokeWidth: number,
  strokeColor: string,
  bgFill: string,
  fontFamily: string,
  comp: ComponentInstance,
): string {
  const lw = fmt(baseStrokeWidth * (prim.widthScale ?? 1));
  const resolveFill = (f?: 'none' | 'stroke' | 'bg') => {
    if (f === 'stroke') return strokeColor;
    if (f === 'bg') return bgFill;
    return 'none';
  };

  switch (prim.kind) {
    case 'line': {
      const dash = prim.dashed ? ' stroke-dasharray="4 3"' : '';
      return `<line x1="${fmt(prim.x1)}" y1="${fmt(prim.y1)}" x2="${fmt(prim.x2)}" y2="${fmt(prim.y2)}" stroke="${strokeColor}" stroke-width="${lw}" stroke-linecap="square"${dash} />`;
    }
    case 'polyline': {
      const pts = prim.points.map((p) => `${fmt(p.x)},${fmt(p.y)}`).join(' ');
      const tag = prim.close ? 'polygon' : 'polyline';
      return `<${tag} points="${pts}" fill="${resolveFill(prim.fill)}" stroke="${strokeColor}" stroke-width="${lw}" stroke-linejoin="miter" stroke-linecap="square" />`;
    }
    case 'rect': {
      return `<rect x="${fmt(prim.x)}" y="${fmt(prim.y)}" width="${fmt(prim.w)}" height="${fmt(prim.h)}" fill="${resolveFill(prim.fill)}" stroke="${strokeColor}" stroke-width="${lw}" stroke-linejoin="miter" />`;
    }
    case 'circle': {
      return `<circle cx="${fmt(prim.cx)}" cy="${fmt(prim.cy)}" r="${fmt(prim.r)}" fill="${resolveFill(prim.fill)}" stroke="${strokeColor}" stroke-width="${lw}" />`;
    }
    case 'arc': {
      const x1 = prim.cx + Math.cos(prim.startAngle) * prim.r;
      const y1 = prim.cy + Math.sin(prim.startAngle) * prim.r;
      const x2 = prim.cx + Math.cos(prim.endAngle) * prim.r;
      const y2 = prim.cy + Math.sin(prim.endAngle) * prim.r;
      const sweep = prim.ccw ? 0 : 1;
      let delta = prim.endAngle - prim.startAngle;
      if (prim.ccw && delta > 0) delta -= Math.PI * 2;
      if (!prim.ccw && delta < 0) delta += Math.PI * 2;
      const largeArc = Math.abs(delta) > Math.PI ? 1 : 0;
      return `<path d="M ${fmt(x1)} ${fmt(y1)} A ${fmt(prim.r)} ${fmt(prim.r)} 0 ${largeArc} ${sweep} ${fmt(x2)} ${fmt(y2)}" fill="none" stroke="${strokeColor}" stroke-width="${lw}" stroke-linecap="round" />`;
    }
    case 'path': {
      return `<path d="${prim.d}" fill="${resolveFill(prim.fill)}" stroke="${strokeColor}" stroke-width="${lw}" stroke-linejoin="miter" stroke-linecap="square" />`;
    }
    case 'text': {
      const transforms: string[] = [`translate(${fmt(prim.x)}, ${fmt(prim.y)})`];
      if (prim.keepUpright) {
        if (comp.flipX) transforms.push('scale(-1, 1)');
        if (comp.flipY) transforms.push('scale(1, -1)');
        if (comp.rotation !== 0) transforms.push(`rotate(${-comp.rotation})`);
      }
      const inner = svgMathText(prim.text, 0, 0, {
        fontSize: prim.fontSize,
        color: strokeColor,
        align: 'center',
        bold: prim.bold,
        italic: prim.italic,
        fontFamily,
      });
      return `<g transform="${transforms.join(' ')}">${inner}</g>`;
    }
  }
}

function wireToSvg(
  wire: Wire,
  bridgeMap: Map<string, number[]>,
  strokeColor: string,
  strokeWidth: number,
  crossingStyle: 'straight' | 'bridge',
  fontFamily: string,
): string {
  const pts = wire.points;
  if (pts.length < 2) return '';
  const HOP_R = 5.5;
  const cmds: string[] = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (i === 0) cmds.push(`M ${fmt(a.x)} ${fmt(a.y)}`);
    const isHoriz = Math.abs(a.y - b.y) < 0.5;
    if (crossingStyle === 'bridge' && isHoriz) {
      const key = `${wire.id}:${Math.round(a.y)}`;
      const xs = bridgeMap.get(key);
      if (xs && xs.length > 0) {
        const dir = b.x >= a.x ? 1 : -1;
        const minX = Math.min(a.x, b.x);
        const maxX = Math.max(a.x, b.x);
        const hops = xs
          .filter((hx) => hx > minX + HOP_R + 1 && hx < maxX - HOP_R - 1)
          .sort((u, v) => (dir > 0 ? u - v : v - u));
        for (const hx of hops) {
          cmds.push(`L ${fmt(hx - dir * HOP_R)} ${fmt(a.y)}`);
          const sweep = dir > 0 ? 1 : 0;
          cmds.push(
            `A ${fmt(HOP_R)} ${fmt(HOP_R)} 0 0 ${sweep} ${fmt(hx + dir * HOP_R)} ${fmt(a.y)}`,
          );
        }
      }
    }
    cmds.push(`L ${fmt(b.x)} ${fmt(b.y)}`);
  }

  const parts: string[] = [
    `<path d="${cmds.join(' ')}" fill="none" stroke="${strokeColor}" stroke-width="${fmt(strokeWidth)}" stroke-linejoin="miter" stroke-linecap="square" />`,
  ];

  // Wire arrow
  if (wire.arrow && wire.arrow !== 'none') {
    let bestSeg = 0;
    let bestLen = -1;
    for (let i = 0; i < pts.length - 1; i++) {
      const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      if (len > bestLen) {
        bestLen = len;
        bestSeg = i;
      }
    }
    if (bestLen >= 16) {
      const p1 = pts[bestSeg];
      const p2 = pts[bestSeg + 1];
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const ang =
        wire.arrow === 'forward'
          ? Math.atan2(p2.y - p1.y, p2.x - p1.x)
          : Math.atan2(p1.y - p2.y, p1.x - p2.x);
      const sz = 7;
      const a1 = ang + Math.PI * 0.8;
      const a2 = ang - Math.PI * 0.8;
      const poly = [
        `${fmt(mx + Math.cos(ang) * sz * 0.5)},${fmt(my + Math.sin(ang) * sz * 0.5)}`,
        `${fmt(mx + Math.cos(a1) * sz)},${fmt(my + Math.sin(a1) * sz)}`,
        `${fmt(mx + Math.cos(a2) * sz)},${fmt(my + Math.sin(a2) * sz)}`,
      ].join(' ');
      parts.push(`<polygon points="${poly}" fill="${strokeColor}" />`);
    }
  }

  // Wire net label
  if (wire.netLabel?.trim()) {
    let bestSeg = 0;
    let bestLen = -1;
    for (let i = 0; i < pts.length - 1; i++) {
      const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      if (len > bestLen) {
        bestLen = len;
        bestSeg = i;
      }
    }
    const p1 = pts[bestSeg];
    const p2 = pts[bestSeg + 1];
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    const isHoriz = Math.abs(p1.y - p2.y) < 0.5;
    parts.push(
      svgMathText(wire.netLabel.trim(), isHoriz ? mx : mx + 8, isHoriz ? my - 10 : my, {
        fontSize: 12,
        color: strokeColor,
        align: isHoriz ? 'center' : 'left',
        italic: true,
        fontFamily,
      }),
    );
  }

  return parts.join('\n    ');
}

export function computeSheetContentBounds(sheet: SheetDocument): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const include = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const comp of sheet.components) {
    const b = getComponentBounds(comp);
    include(b.x, b.y);
    include(b.x + b.width, b.y + b.height);
    for (const lbl of computeComponentLabels(comp)) {
      const approxW = Math.max(24, lbl.text.length * lbl.fontSize * 0.62);
      const halfH = lbl.fontSize * 0.75;
      if (lbl.align === 'center') {
        include(lbl.x - approxW / 2, lbl.y - halfH);
        include(lbl.x + approxW / 2, lbl.y + halfH);
      } else if (lbl.align === 'left') {
        include(lbl.x, lbl.y - halfH);
        include(lbl.x + approxW, lbl.y + halfH);
      } else {
        include(lbl.x - approxW, lbl.y - halfH);
        include(lbl.x, lbl.y + halfH);
      }
    }
  }

  for (const wire of sheet.wires) {
    for (const pt of wire.points) {
      include(pt.x - 4, pt.y - 4);
      include(pt.x + 4, pt.y + 4);
    }
    if (wire.netLabel?.trim() && wire.points.length >= 2) {
      const mid = wire.points[Math.floor(wire.points.length / 2)];
      include(mid.x - 30, mid.y - 18);
      include(mid.x + 30, mid.y + 18);
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 320, maxY: 200 };
  }
  return { minX, minY, maxX, maxY };
}

export const DEFAULT_SVG_EXPORT_OPTIONS: SvgExportOptions = {
  standard: 'iec',
  transparentBackground: false,
  backgroundColor: '#ffffff',
  strokeColor: '#000000',
  strokeWidth: 1.75,
  padding: 24,
  crossingStyle: 'straight',
  fontFamily: 'serif',
  scale: 1,
};

/**
 * Export a schematic sheet as a crisp, standalone publication-quality SVG.
 * White or transparent background selectable; crisp black lines and sharp 90° wire corners.
 */
export function exportSheetToSvg(
  sheet: SheetDocument,
  partialOptions: Partial<SvgExportOptions> = {},
): string {
  const opts: SvgExportOptions = { ...DEFAULT_SVG_EXPORT_OPTIONS, ...partialOptions };
  const fontFamily =
    opts.fontFamily === 'serif'
      ? "'STIX Two Text', 'Times New Roman', Georgia, serif"
      : "'Inter', 'Helvetica Neue', Arial, sans-serif";

  const bounds = computeSheetContentBounds(sheet);
  const vx = bounds.minX - opts.padding;
  const vy = bounds.minY - opts.padding;
  const vw = Math.max(40, bounds.maxX - bounds.minX + opts.padding * 2);
  const vh = Math.max(40, bounds.maxY - bounds.minY + opts.padding * 2);
  const outW = vw * opts.scale;
  const outH = vh * opts.scale;
  const bgFill = opts.transparentBackground ? 'none' : opts.backgroundColor;

  const crossings = opts.crossingStyle === 'bridge' ? findWireCrossings(sheet.wires) : [];
  const bridgeMap = new Map<string, number[]>();
  for (const c of crossings) {
    const key = `${c.horizWireId}:${Math.round(c.y)}`;
    let arr = bridgeMap.get(key);
    if (!arr) {
      arr = [];
      bridgeMap.set(key, arr);
    }
    arr.push(c.x);
  }
  const junctions = findWireJunctions(sheet.wires);

  const wireSvg = sheet.wires
    .map((w) =>
      wireToSvg(w, bridgeMap, opts.strokeColor, opts.strokeWidth, opts.crossingStyle, fontFamily),
    )
    .filter(Boolean)
    .join('\n    ');

  const junctionSvg = junctions
    .map((j) => `<circle cx="${fmt(j.x)}" cy="${fmt(j.y)}" r="3.2" fill="${opts.strokeColor}" />`)
    .join('\n    ');

  const compSvg = sheet.components
    .map((comp) => {
      const prims = buildSymbolPrimitives(comp, opts.standard);
      const transforms: string[] = [`translate(${fmt(comp.x)}, ${fmt(comp.y)})`];
      if (comp.rotation !== 0) transforms.push(`rotate(${comp.rotation})`);
      if (comp.flipX || comp.flipY) {
        transforms.push(`scale(${comp.flipX ? -1 : 1}, ${comp.flipY ? -1 : 1})`);
      }
      // For open-circle PORT, keep white/opaque interior if opaque background, else none
      const primStr = prims
        .map((p) => primitiveToSvg(p, opts.strokeWidth, opts.strokeColor, bgFill, fontFamily, comp))
        .join('\n      ');
      const labels = computeComponentLabels(comp)
        .map((lbl) =>
          svgMathText(lbl.text, lbl.x, lbl.y, {
            fontSize: lbl.fontSize,
            color: opts.strokeColor,
            align: lbl.align,
            italic: lbl.italic,
            bold: lbl.bold,
            fontFamily,
          }),
        )
        .join('\n    ');

      return `<g data-component="${escXml(comp.type)}" data-ref="${escXml(comp.refDes)}">
    <g transform="${transforms.join(' ')}">
      ${primStr}
    </g>
    ${labels}
  </g>`;
    })
    .join('\n  ');

  const bgRect = opts.transparentBackground
    ? ''
    : `\n  <rect x="${fmt(vx)}" y="${fmt(vy)}" width="${fmt(vw)}" height="${fmt(vh)}" fill="${opts.backgroundColor}" />`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(outW)}" height="${fmt(outH)}" viewBox="${fmt(vx)} ${fmt(vy)} ${fmt(vw)} ${fmt(vh)}">${bgRect}
  <g id="wires">
    ${wireSvg}
  </g>
  <g id="junctions">
    ${junctionSvg}
  </g>
  <g id="components">
  ${compSvg}
  </g>
</svg>
`;
}

/** Generate a tiny inline SVG string for palette preview thumbnails */
export function buildPaletteIconSvg(type: ComponentType, standard: SymbolStandard): string {
  const entry = COMPONENT_CATALOG[type];
  const dummy: ComponentInstance = {
    id: '__icon__',
    type,
    x: 0,
    y: 0,
    rotation: 0,
    refDes: type === 'TEXT_LABEL' ? 'T' : '',
    value:
      type === 'CTRL_BLOCK'
        ? 'G(s)'
        : type === 'CTRL_GAIN'
          ? 'K'
          : type === 'TEXT_LABEL'
            ? 'f(x)'
            : '',
    props: {
      ...entry.defaultProps,
      showRefDes: false,
      showValue: type === 'CTRL_BLOCK' || type === 'CTRL_GAIN' || type === 'TEXT_LABEL',
    },
  };
  const prims = buildSymbolPrimitives(dummy, standard);
  const w = Math.max(88, entry.width + 16);
  const h = Math.max(56, entry.height + 16);
  const primStr = prims
    .map((p) => primitiveToSvg(p, 2.2, 'currentColor', 'none', 'Georgia, serif', dummy))
    .join('');
  const labelStr =
    type === 'CTRL_BLOCK' || type === 'CTRL_GAIN' || type === 'TEXT_LABEL'
      ? svgMathText(dummy.value, 0, 0, {
          fontSize: 15,
          color: 'currentColor',
          align: 'center',
          italic: true,
          fontFamily: 'Georgia, serif',
        })
      : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-w / 2} ${-h / 2} ${w} ${h}" width="38" height="26">${primStr}${labelStr}</svg>`;
}
