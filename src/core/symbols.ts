import { ComponentInstance, Point, SymbolStandard } from './types';

/**
 * Unified DOM-independent vector primitives used by BOTH Canvas 2D renderer
 * and publication-quality SVG exporter so WYSIWYG === exported SVG.
 *
 * All coordinates are in the component's local coordinate system centered at (0, 0)
 * BEFORE flipX/flipY and rotation.
 */
export type SymbolPrimitive =
  | {
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      widthScale?: number;
      dashed?: boolean;
    }
  | {
      kind: 'polyline';
      points: Point[];
      close?: boolean;
      fill?: 'none' | 'stroke' | 'bg';
      widthScale?: number;
    }
  | {
      kind: 'rect';
      x: number;
      y: number;
      w: number;
      h: number;
      fill?: 'none' | 'stroke' | 'bg';
      widthScale?: number;
    }
  | {
      kind: 'circle';
      cx: number;
      cy: number;
      r: number;
      fill?: 'none' | 'stroke' | 'bg';
      widthScale?: number;
    }
  | {
      kind: 'arc';
      cx: number;
      cy: number;
      r: number;
      startAngle: number;
      endAngle: number;
      ccw?: boolean;
      widthScale?: number;
    }
  | { kind: 'path'; d: string; fill?: 'none' | 'stroke' | 'bg'; widthScale?: number }
  | {
      kind: 'text';
      x: number;
      y: number;
      text: string;
      fontSize: number;
      bold?: boolean;
      italic?: boolean;
      /** Keep text upright even if component is rotated/flipped */
      keepUpright?: boolean;
    };

export function resolveComponentStandard(
  comp: ComponentInstance,
  globalStandard: SymbolStandard,
): SymbolStandard {
  return comp.props.standardOverride ?? globalStandard;
}

function arrowHead(
  tipX: number,
  tipY: number,
  fromX: number,
  fromY: number,
  size = 6,
): SymbolPrimitive {
  const angle = Math.atan2(tipY - fromY, tipX - fromX);
  const a1 = angle + Math.PI * 0.82;
  const a2 = angle - Math.PI * 0.82;
  return {
    kind: 'polyline',
    points: [
      { x: tipX, y: tipY },
      { x: tipX + Math.cos(a1) * size, y: tipY + Math.sin(a1) * size },
      { x: tipX + Math.cos(a2) * size, y: tipY + Math.sin(a2) * size },
    ],
    close: true,
    fill: 'stroke',
    widthScale: 0.6,
  };
}

/**
 * Generate local-space vector primitives for a component under the chosen standard
 * (`iec` = IEC 60617 / JIS C 0617, `ieee` = IEEE/ANSI, `jis-legacy` = 旧JIS 慣用).
 */
export function buildSymbolPrimitives(
  comp: ComponentInstance,
  globalStandard: SymbolStandard,
): SymbolPrimitive[] {
  const std = resolveComponentStandard(comp, globalStandard);
  const isZigzag = std === 'ieee' || std === 'jis-legacy';
  const prims: SymbolPrimitive[] = [];

  switch (comp.type) {
    case 'RESISTOR': {
      if (isZigzag) {
        prims.push({ kind: 'line', x1: -40, y1: 0, x2: -24, y2: 0 });
        prims.push({
          kind: 'polyline',
          points: [
            { x: -24, y: 0 },
            { x: -20, y: -8 },
            { x: -12, y: 8 },
            { x: -4, y: -8 },
            { x: 4, y: 8 },
            { x: 12, y: -8 },
            { x: 20, y: 8 },
            { x: 24, y: 0 },
          ],
        });
        prims.push({ kind: 'line', x1: 24, y1: 0, x2: 40, y2: 0 });
      } else {
        prims.push({ kind: 'line', x1: -40, y1: 0, x2: -22, y2: 0 });
        prims.push({ kind: 'rect', x: -22, y: -8, w: 44, h: 16, fill: 'bg' });
        prims.push({ kind: 'line', x1: 22, y1: 0, x2: 40, y2: 0 });
      }
      break;
    }

    case 'POTENTIOMETER': {
      if (isZigzag) {
        prims.push({ kind: 'line', x1: -40, y1: 0, x2: -24, y2: 0 });
        prims.push({
          kind: 'polyline',
          points: [
            { x: -24, y: 0 },
            { x: -20, y: -8 },
            { x: -12, y: 8 },
            { x: -4, y: -8 },
            { x: 4, y: 8 },
            { x: 12, y: -8 },
            { x: 20, y: 8 },
            { x: 24, y: 0 },
          ],
        });
        prims.push({ kind: 'line', x1: 24, y1: 0, x2: 40, y2: 0 });
      } else {
        prims.push({ kind: 'line', x1: -40, y1: 0, x2: -22, y2: 0 });
        prims.push({ kind: 'rect', x: -22, y: -8, w: 44, h: 16, fill: 'bg' });
        prims.push({ kind: 'line', x1: 22, y1: 0, x2: 40, y2: 0 });
      }
      prims.push({ kind: 'line', x1: 0, y1: -40, x2: 0, y2: -10 });
      prims.push(arrowHead(0, -8, 0, -24, 6.5));
      break;
    }

    case 'CAPACITOR': {
      prims.push({ kind: 'line', x1: -40, y1: 0, x2: -5, y2: 0 });
      prims.push({ kind: 'line', x1: -5, y1: -14, x2: -5, y2: 14, widthScale: 1.25 });
      prims.push({ kind: 'line', x1: 5, y1: -14, x2: 5, y2: 14, widthScale: 1.25 });
      prims.push({ kind: 'line', x1: 5, y1: 0, x2: 40, y2: 0 });
      break;
    }

    case 'CAPACITOR_POL': {
      prims.push({ kind: 'line', x1: -40, y1: 0, x2: -5, y2: 0 });
      prims.push({ kind: 'line', x1: 5, y1: 0, x2: 40, y2: 0 });
      // '+' mark on anode side
      prims.push({ kind: 'line', x1: -18, y1: -11, x2: -12, y2: -11, widthScale: 0.85 });
      prims.push({ kind: 'line', x1: -15, y1: -14, x2: -15, y2: -8, widthScale: 0.85 });
      if (std === 'iec') {
        prims.push({ kind: 'rect', x: -9, y: -14, w: 4, h: 28, fill: 'bg' });
        prims.push({ kind: 'rect', x: 5, y: -14, w: 4, h: 28, fill: 'stroke' });
      } else {
        prims.push({ kind: 'line', x1: -5, y1: -14, x2: -5, y2: 14, widthScale: 1.25 });
        prims.push({ kind: 'path', d: 'M 9 -14 Q 2 0 9 14', widthScale: 1.25 });
      }
      break;
    }

    case 'INDUCTOR': {
      prims.push({ kind: 'line', x1: -40, y1: 0, x2: -24, y2: 0 });
      prims.push({ kind: 'line', x1: 24, y1: 0, x2: 40, y2: 0 });
      if (std === 'jis-legacy') {
        // Classic textbook looped coil
        prims.push({
          kind: 'path',
          d:
            'M -24 0 C -24 -13, -10 -13, -10 0 C -10 5, -14 5, -14 0 ' +
            'C -14 -13, 0 -13, 0 0 C 0 5, -4 5, -4 0 ' +
            'C -4 -13, 10 -13, 10 0 C 10 5, 6 5, 6 0 ' +
            'C 6 -13, 24 -13, 24 0',
        });
      } else {
        // 4 clean semicircular humps (IEC 60617 & clean IEEE)
        const r = 6;
        for (let i = 0; i < 4; i++) {
          const cx = -18 + i * 12;
          prims.push({ kind: 'arc', cx, cy: 0, r, startAngle: Math.PI, endAngle: 0, ccw: false });
        }
      }
      break;
    }

    case 'TRANSFORMER': {
      // Primary leads & 3 vertical humps facing right
      prims.push({ kind: 'line', x1: -40, y1: -20, x2: -18, y2: -20 });
      prims.push({ kind: 'line', x1: -40, y1: 20, x2: -18, y2: 20 });
      for (let i = 0; i < 3; i++) {
        const cy = -13.33 + i * 13.33;
        prims.push({
          kind: 'arc',
          cx: -18,
          cy,
          r: 6.67,
          startAngle: -Math.PI / 2,
          endAngle: Math.PI / 2,
          ccw: false,
        });
      }
      // Double iron core bars
      prims.push({ kind: 'line', x1: -3, y1: -22, x2: -3, y2: 22 });
      prims.push({ kind: 'line', x1: 3, y1: -22, x2: 3, y2: 22 });
      // Secondary leads & 3 vertical humps facing left
      prims.push({ kind: 'line', x1: 18, y1: -20, x2: 40, y2: -20 });
      prims.push({ kind: 'line', x1: 18, y1: 20, x2: 40, y2: 20 });
      for (let i = 0; i < 3; i++) {
        const cy = -13.33 + i * 13.33;
        prims.push({
          kind: 'arc',
          cx: 18,
          cy,
          r: 6.67,
          startAngle: Math.PI / 2,
          endAngle: (Math.PI * 3) / 2,
          ccw: false,
        });
      }
      // Polarity dots
      prims.push({ kind: 'circle', cx: -24, cy: -14, r: 2, fill: 'stroke' });
      prims.push({ kind: 'circle', cx: 24, cy: -14, r: 2, fill: 'stroke' });
      break;
    }

    case 'SWITCH_SPST': {
      prims.push({ kind: 'line', x1: -40, y1: 0, x2: -18, y2: 0 });
      prims.push({ kind: 'line', x1: 18, y1: 0, x2: 40, y2: 0 });
      prims.push({ kind: 'circle', cx: -15, cy: 0, r: 3, fill: 'bg' });
      prims.push({ kind: 'circle', cx: 15, cy: 0, r: 3, fill: 'bg' });
      if (comp.props.switchClosed) {
        prims.push({ kind: 'line', x1: -12, y1: -1, x2: 12, y2: -1, widthScale: 1.2 });
      } else {
        prims.push({ kind: 'line', x1: -13, y1: -2, x2: 14, y2: -15, widthScale: 1.2 });
      }
      break;
    }

    case 'FUSE': {
      if (std === 'iec') {
        prims.push({ kind: 'line', x1: -40, y1: 0, x2: 40, y2: 0 });
        prims.push({ kind: 'rect', x: -20, y: -7, w: 40, h: 14, fill: 'none' });
      } else {
        prims.push({ kind: 'line', x1: -40, y1: 0, x2: -20, y2: 0 });
        prims.push({ kind: 'line', x1: 20, y1: 0, x2: 40, y2: 0 });
        prims.push({ kind: 'path', d: 'M -20 0 C -12 -14, -4 -14, 0 0 C 4 14, 12 14, 20 0' });
        prims.push({ kind: 'circle', cx: -20, cy: 0, r: 2.2, fill: 'bg' });
        prims.push({ kind: 'circle', cx: 20, cy: 0, r: 2.2, fill: 'bg' });
      }
      break;
    }

    case 'DC_VOLTAGE': {
      if (std === 'jis-legacy') {
        // Classic battery cell symbol (long thin +, short thick -)
        prims.push({ kind: 'line', x1: 0, y1: -40, x2: 0, y2: -5 });
        prims.push({ kind: 'line', x1: -18, y1: -5, x2: 18, y2: -5, widthScale: 1.1 });
        prims.push({ kind: 'line', x1: -10, y1: 5, x2: 10, y2: 5, widthScale: 2.2 });
        prims.push({ kind: 'line', x1: 0, y1: 5, x2: 0, y2: 40 });
        // small + mark
        prims.push({ kind: 'line', x1: 11, y1: -14, x2: 17, y2: -14, widthScale: 0.85 });
        prims.push({ kind: 'line', x1: 14, y1: -17, x2: 14, y2: -11, widthScale: 0.85 });
      } else {
        prims.push({ kind: 'line', x1: 0, y1: -40, x2: 0, y2: -20 });
        prims.push({ kind: 'line', x1: 0, y1: 20, x2: 0, y2: 40 });
        prims.push({ kind: 'circle', cx: 0, cy: 0, r: 20, fill: 'bg' });
        // +
        prims.push({ kind: 'line', x1: -4.5, y1: -8, x2: 4.5, y2: -8, widthScale: 0.9 });
        prims.push({ kind: 'line', x1: 0, y1: -12.5, x2: 0, y2: -3.5, widthScale: 0.9 });
        // -
        prims.push({ kind: 'line', x1: -4.5, y1: 9, x2: 4.5, y2: 9, widthScale: 0.9 });
      }
      break;
    }

    case 'AC_VOLTAGE': {
      prims.push({ kind: 'line', x1: 0, y1: -40, x2: 0, y2: -20 });
      prims.push({ kind: 'line', x1: 0, y1: 20, x2: 0, y2: 40 });
      prims.push({ kind: 'circle', cx: 0, cy: 0, r: 20, fill: 'bg' });
      prims.push({ kind: 'path', d: 'M -11 0 C -7 -11, -3 -11, 0 0 C 3 11, 7 11, 11 0' });
      break;
    }

    case 'CURRENT_SOURCE': {
      prims.push({ kind: 'line', x1: 0, y1: -40, x2: 0, y2: -20 });
      prims.push({ kind: 'line', x1: 0, y1: 20, x2: 0, y2: 40 });
      prims.push({ kind: 'circle', cx: 0, cy: 0, r: 20, fill: 'bg' });
      if (std === 'iec') {
        // IEC 60617 current source: horizontal bar + direction arrow beside it
        prims.push({ kind: 'line', x1: -20, y1: 0, x2: 20, y2: 0 });
        prims.push({ kind: 'line', x1: 26, y1: 10, x2: 26, y2: -10, widthScale: 0.85 });
        prims.push(arrowHead(26, -12, 26, 10, 5.5));
      } else {
        // IEEE / classic textbook: upward arrow inside circle
        prims.push({ kind: 'line', x1: 0, y1: 12, x2: 0, y2: -9 });
        prims.push(arrowHead(0, -12, 0, 12, 6.5));
      }
      break;
    }

    case 'DEP_VOLTAGE': {
      prims.push({ kind: 'line', x1: 0, y1: -40, x2: 0, y2: -22 });
      prims.push({ kind: 'line', x1: 0, y1: 22, x2: 0, y2: 40 });
      prims.push({
        kind: 'polyline',
        points: [
          { x: 0, y: -22 },
          { x: 22, y: 0 },
          { x: 0, y: 22 },
          { x: -22, y: 0 },
        ],
        close: true,
        fill: 'bg',
      });
      prims.push({ kind: 'line', x1: -4, y1: -7, x2: 4, y2: -7, widthScale: 0.9 });
      prims.push({ kind: 'line', x1: 0, y1: -11, x2: 0, y2: -3, widthScale: 0.9 });
      prims.push({ kind: 'line', x1: -4, y1: 8, x2: 4, y2: 8, widthScale: 0.9 });
      break;
    }

    case 'DEP_CURRENT': {
      prims.push({ kind: 'line', x1: 0, y1: -40, x2: 0, y2: -22 });
      prims.push({ kind: 'line', x1: 0, y1: 22, x2: 0, y2: 40 });
      prims.push({
        kind: 'polyline',
        points: [
          { x: 0, y: -22 },
          { x: 22, y: 0 },
          { x: 0, y: 22 },
          { x: -22, y: 0 },
        ],
        close: true,
        fill: 'bg',
      });
      prims.push({ kind: 'line', x1: 0, y1: 11, x2: 0, y2: -8 });
      prims.push(arrowHead(0, -12, 0, 11, 6));
      break;
    }

    case 'GND': {
      prims.push({ kind: 'line', x1: 0, y1: -20, x2: 0, y2: 0 });
      prims.push({ kind: 'line', x1: -14, y1: 0, x2: 14, y2: 0, widthScale: 1.15 });
      prims.push({ kind: 'line', x1: -9, y1: 5.5, x2: 9, y2: 5.5, widthScale: 1.05 });
      prims.push({ kind: 'line', x1: -4, y1: 11, x2: 4, y2: 11, widthScale: 1.0 });
      break;
    }

    case 'GND_CHASSIS': {
      prims.push({ kind: 'line', x1: 0, y1: -20, x2: 0, y2: 0 });
      prims.push({ kind: 'line', x1: -12, y1: 0, x2: 12, y2: 0, widthScale: 1.1 });
      prims.push({ kind: 'line', x1: -12, y1: 0, x2: -17, y2: 10 });
      prims.push({ kind: 'line', x1: 0, y1: 0, x2: -5, y2: 10 });
      prims.push({ kind: 'line', x1: 12, y1: 0, x2: 7, y2: 10 });
      break;
    }

    case 'VCC': {
      const style = comp.props.vccStyle ?? 'bar';
      if (style === 'arrow') {
        prims.push({ kind: 'line', x1: 0, y1: 20, x2: 0, y2: -4 });
        prims.push({
          kind: 'polyline',
          points: [
            { x: -8, y: 2 },
            { x: 0, y: -8 },
            { x: 8, y: 2 },
          ],
        });
      } else if (style === 'circle') {
        prims.push({ kind: 'line', x1: 0, y1: 20, x2: 0, y2: 2 });
        prims.push({ kind: 'circle', cx: 0, cy: -2, r: 4, fill: 'bg' });
      } else {
        prims.push({ kind: 'line', x1: 0, y1: 20, x2: 0, y2: -2 });
        prims.push({ kind: 'line', x1: -12, y1: -2, x2: 12, y2: -2, widthScale: 1.35 });
      }
      break;
    }

    case 'DIODE':
    case 'ZENER_DIODE':
    case 'LED':
    case 'SCHOTTKY_DIODE': {
      prims.push({ kind: 'line', x1: -40, y1: 0, x2: -10, y2: 0 });
      prims.push({ kind: 'line', x1: 10, y1: 0, x2: 40, y2: 0 });
      prims.push({
        kind: 'polyline',
        points: [
          { x: -10, y: -11 },
          { x: 10, y: 0 },
          { x: -10, y: 11 },
        ],
        close: true,
        fill: std === 'ieee' ? 'stroke' : 'bg',
      });
      if (comp.type === 'ZENER_DIODE') {
        prims.push({
          kind: 'polyline',
          points: [
            { x: 5, y: -14 },
            { x: 10, y: -11 },
            { x: 10, y: 11 },
            { x: 15, y: 14 },
          ],
          widthScale: 1.15,
        });
      } else if (comp.type === 'SCHOTTKY_DIODE') {
        prims.push({
          kind: 'polyline',
          points: [
            { x: 6, y: -8 },
            { x: 6, y: -12 },
            { x: 10, y: -12 },
            { x: 10, y: 12 },
            { x: 14, y: 12 },
            { x: 14, y: 8 },
          ],
          widthScale: 1.1,
        });
      } else {
        prims.push({ kind: 'line', x1: 10, y1: -11, x2: 10, y2: 11, widthScale: 1.25 });
      }
      if (comp.type === 'LED') {
        prims.push({ kind: 'line', x1: -1, y1: -14, x2: 8, y2: -23, widthScale: 0.85 });
        prims.push(arrowHead(10, -25, -1, -14, 5));
        prims.push({ kind: 'line', x1: 6, y1: -10, x2: 15, y2: -19, widthScale: 0.85 });
        prims.push(arrowHead(17, -21, 6, -10, 5));
      }
      break;
    }

    case 'BJT_NPN':
    case 'BJT_PNP': {
      // Optional circle envelope for IEC & old JIS
      if (std === 'iec' || std === 'jis-legacy') {
        prims.push({ kind: 'circle', cx: 3, cy: 0, r: 24, fill: 'bg', widthScale: 0.85 });
      }
      // Base lead & bar
      prims.push({ kind: 'line', x1: -40, y1: 0, x2: -8, y2: 0 });
      prims.push({ kind: 'line', x1: -8, y1: -16, x2: -8, y2: 16, widthScale: 1.6 });
      // Collector
      prims.push({ kind: 'line', x1: -8, y1: -7, x2: 20, y2: -24 });
      prims.push({ kind: 'line', x1: 20, y1: -24, x2: 20, y2: -40 });
      // Emitter
      prims.push({ kind: 'line', x1: -8, y1: 7, x2: 20, y2: 24 });
      prims.push({ kind: 'line', x1: 20, y1: 24, x2: 20, y2: 40 });
      if (comp.type === 'BJT_NPN') {
        prims.push(arrowHead(15, 21, -8, 7, 7));
      } else {
        prims.push(arrowHead(-3, 10, 20, 24, 7));
      }
      break;
    }

    case 'MOSFET_N':
    case 'MOSFET_P': {
      if (std === 'iec' || std === 'jis-legacy') {
        prims.push({ kind: 'circle', cx: 4, cy: 0, r: 25, fill: 'bg', widthScale: 0.8 });
      }
      // Gate lead & insulated gate bar
      prims.push({ kind: 'line', x1: -40, y1: 0, x2: -13, y2: 0 });
      prims.push({ kind: 'line', x1: -13, y1: -16, x2: -13, y2: 16, widthScale: 1.25 });
      // Broken 3-segment enhancement channel
      prims.push({ kind: 'line', x1: -6, y1: -18, x2: -6, y2: -9, widthScale: 1.35 });
      prims.push({ kind: 'line', x1: -6, y1: -4.5, x2: -6, y2: 4.5, widthScale: 1.35 });
      prims.push({ kind: 'line', x1: -6, y1: 9, x2: -6, y2: 18, widthScale: 1.35 });
      // Drain
      prims.push({ kind: 'line', x1: -6, y1: -14, x2: 20, y2: -14 });
      prims.push({ kind: 'line', x1: 20, y1: -14, x2: 20, y2: -40 });
      // Source
      prims.push({ kind: 'line', x1: -6, y1: 14, x2: 20, y2: 14 });
      prims.push({ kind: 'line', x1: 20, y1: 14, x2: 20, y2: 40 });
      // Body / substrate tie to source + polarity arrow
      prims.push({ kind: 'line', x1: -6, y1: 0, x2: 20, y2: 0 });
      prims.push({ kind: 'line', x1: 20, y1: 0, x2: 20, y2: 14 });
      prims.push({ kind: 'circle', cx: 20, cy: 14, r: 2, fill: 'stroke' });
      if (comp.type === 'MOSFET_N') {
        prims.push(arrowHead(-5, 0, 14, 0, 6.5));
      } else {
        prims.push(arrowHead(13, 0, -5, 0, 6.5));
      }
      break;
    }

    case 'OPAMP': {
      const swap = Boolean(comp.props.opampSwapInputs);
      // Leads
      prims.push({ kind: 'line', x1: -60, y1: -20, x2: -40, y2: -20 });
      prims.push({ kind: 'line', x1: -60, y1: 20, x2: -40, y2: 20 });
      prims.push({ kind: 'line', x1: 42, y1: 0, x2: 60, y2: 0 });
      if (comp.props.opampPowerPins) {
        prims.push({ kind: 'line', x1: 0, y1: -40, x2: 0, y2: -18 });
        prims.push({ kind: 'line', x1: 0, y1: 18, x2: 0, y2: 40 });
      }
      // Triangle body
      prims.push({
        kind: 'polyline',
        points: [
          { x: -40, y: -36 },
          { x: 42, y: 0 },
          { x: -40, y: 36 },
        ],
        close: true,
        fill: 'bg',
      });
      // Input signs
      const topY = -20;
      const botY = 20;
      const plusY = swap ? topY : botY;
      const minusY = swap ? botY : topY;
      // minus
      prims.push({ kind: 'line', x1: -33, y1: minusY, x2: -23, y2: minusY, widthScale: 1.0 });
      // plus
      prims.push({ kind: 'line', x1: -33, y1: plusY, x2: -23, y2: plusY, widthScale: 1.0 });
      prims.push({ kind: 'line', x1: -28, y1: plusY - 5, x2: -28, y2: plusY + 5, widthScale: 1.0 });
      break;
    }

    case 'VOLTMETER':
    case 'AMMETER': {
      prims.push({ kind: 'line', x1: -40, y1: 0, x2: -18, y2: 0 });
      prims.push({ kind: 'line', x1: 18, y1: 0, x2: 40, y2: 0 });
      prims.push({ kind: 'circle', cx: 0, cy: 0, r: 18, fill: 'bg' });
      prims.push({
        kind: 'text',
        x: 0,
        y: 0,
        text: comp.type === 'VOLTMETER' ? 'V' : 'A',
        fontSize: 16,
        bold: true,
        keepUpright: true,
      });
      break;
    }

    case 'LOGIC_AND':
    case 'LOGIC_OR':
    case 'LOGIC_NAND':
    case 'LOGIC_NOR':
    case 'LOGIC_XOR': {
      const hasBubble = comp.type === 'LOGIC_NAND' || comp.type === 'LOGIC_NOR';
      const outStart = hasBubble ? 38 : 30;
      prims.push({ kind: 'line', x1: 30, y1: 0, x2: 60, y2: 0 });
      if (std === 'iec') {
        prims.push({ kind: 'line', x1: -60, y1: -20, x2: -30, y2: -20 });
        prims.push({ kind: 'line', x1: -60, y1: 20, x2: -30, y2: 20 });
        prims.push({ kind: 'rect', x: -30, y: -30, w: 60, h: 60, fill: 'bg' });
        const sym =
          comp.type === 'LOGIC_AND' || comp.type === 'LOGIC_NAND'
            ? '&'
            : comp.type === 'LOGIC_XOR'
              ? '=1'
              : '≥1';
        prims.push({
          kind: 'text',
          x: 0,
          y: 0,
          text: sym,
          fontSize: 16,
          bold: true,
          keepUpright: true,
        });
      } else {
        if (comp.type === 'LOGIC_AND' || comp.type === 'LOGIC_NAND') {
          prims.push({ kind: 'line', x1: -60, y1: -20, x2: -32, y2: -20 });
          prims.push({ kind: 'line', x1: -60, y1: 20, x2: -32, y2: 20 });
          prims.push({
            kind: 'path',
            d: 'M -32 -28 L 2 -28 A 28 28 0 0 1 2 28 L -32 28 Z',
            fill: 'bg',
          });
        } else {
          // OR / NOR / XOR
          const leadEnd = comp.type === 'LOGIC_XOR' ? -34 : -26;
          prims.push({ kind: 'line', x1: -60, y1: -20, x2: leadEnd, y2: -20 });
          prims.push({ kind: 'line', x1: -60, y1: 20, x2: leadEnd, y2: 20 });
          if (comp.type === 'LOGIC_XOR') {
            prims.push({ kind: 'path', d: 'M -39 -28 Q -25 0 -39 28' });
          }
          prims.push({
            kind: 'path',
            d: 'M -32 -28 Q -18 0 -32 28 L -6 28 Q 18 24 30 0 Q 18 -24 -6 -28 Z',
            fill: 'bg',
          });
        }
      }
      if (hasBubble) {
        prims.push({ kind: 'circle', cx: outStart - 4, cy: 0, r: 4, fill: 'bg' });
      }
      break;
    }

    case 'LOGIC_NOT':
    case 'LOGIC_BUF': {
      const hasBubble = comp.type === 'LOGIC_NOT';
      prims.push({ kind: 'line', x1: -40, y1: 0, x2: -20, y2: 0 });
      prims.push({ kind: 'line', x1: 18, y1: 0, x2: 40, y2: 0 });
      if (std === 'iec') {
        prims.push({ kind: 'rect', x: -20, y: -18, w: 38, h: 36, fill: 'bg' });
        prims.push({
          kind: 'text',
          x: -1,
          y: 0,
          text: '1',
          fontSize: 15,
          bold: true,
          keepUpright: true,
        });
      } else {
        prims.push({
          kind: 'polyline',
          points: [
            { x: -20, y: -18 },
            { x: 18, y: 0 },
            { x: -20, y: 18 },
          ],
          close: true,
          fill: 'bg',
        });
      }
      if (hasBubble) {
        prims.push({ kind: 'circle', cx: 22, cy: 0, r: 4, fill: 'bg' });
      }
      break;
    }

    case 'CTRL_BLOCK': {
      prims.push({ kind: 'line', x1: -60, y1: 0, x2: -44, y2: 0 });
      prims.push({ kind: 'line', x1: 44, y1: 0, x2: 60, y2: 0 });
      prims.push(arrowHead(-44, 0, -60, 0, 5.5));
      prims.push({ kind: 'rect', x: -44, y: -22, w: 88, h: 44, fill: 'bg' });
      break;
    }

    case 'CTRL_GAIN': {
      prims.push({ kind: 'line', x1: -40, y1: 0, x2: -24, y2: 0 });
      prims.push({ kind: 'line', x1: 24, y1: 0, x2: 40, y2: 0 });
      prims.push({
        kind: 'polyline',
        points: [
          { x: -24, y: -22 },
          { x: 24, y: 0 },
          { x: -24, y: 22 },
        ],
        close: true,
        fill: 'bg',
      });
      break;
    }

    case 'CTRL_SUM': {
      prims.push({ kind: 'line', x1: -40, y1: 0, x2: -16, y2: 0 });
      prims.push({ kind: 'line', x1: 16, y1: 0, x2: 40, y2: 0 });
      prims.push({ kind: 'line', x1: 0, y1: -40, x2: 0, y2: -16 });
      prims.push({ kind: 'line', x1: 0, y1: 16, x2: 0, y2: 40 });
      prims.push({ kind: 'circle', cx: 0, cy: 0, r: 16, fill: 'bg' });
      // Diagonal X inside summing junction
      prims.push({ kind: 'line', x1: -11.3, y1: -11.3, x2: 11.3, y2: 11.3, widthScale: 0.75 });
      prims.push({ kind: 'line', x1: 11.3, y1: -11.3, x2: -11.3, y2: 11.3, widthScale: 0.75 });
      const leftSign = comp.props.sumLeftSign ?? '+';
      const topSign = comp.props.sumTopSign ?? 'none';
      const botSign = comp.props.sumBottomSign ?? '-';
      prims.push({
        kind: 'text',
        x: -9.5,
        y: 0,
        text: leftSign,
        fontSize: 10,
        bold: true,
        keepUpright: true,
      });
      if (topSign !== 'none') {
        prims.push({
          kind: 'text',
          x: 0,
          y: -9.5,
          text: topSign,
          fontSize: 10,
          bold: true,
          keepUpright: true,
        });
      }
      if (botSign !== 'none') {
        prims.push({
          kind: 'text',
          x: 0,
          y: 9.5,
          text: botSign,
          fontSize: 10,
          bold: true,
          keepUpright: true,
        });
      }
      break;
    }

    case 'PORT': {
      prims.push({
        kind: 'circle',
        cx: 0,
        cy: 0,
        r: 4.5,
        fill: comp.props.filledPort ? 'stroke' : 'bg',
        widthScale: 1.15,
      });
      break;
    }

    case 'NET_LABEL': {
      prims.push({ kind: 'circle', cx: 0, cy: 0, r: 3, fill: 'stroke' });
      break;
    }

    case 'CURRENT_ARROW': {
      prims.push({ kind: 'line', x1: -22, y1: 0, x2: 18, y2: 0, widthScale: 1.05 });
      prims.push(arrowHead(22, 0, -22, 0, 7));
      break;
    }

    case 'TEXT_LABEL': {
      // Rendered as pure math text in renderer & SVG exporter
      break;
    }
  }

  return prims;
}
