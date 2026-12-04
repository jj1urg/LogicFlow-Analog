import { describe, expect, it } from 'vitest';
import {
  computeTouchPanVelocity,
  computeWheelPanVelocity,
  stepInertiaVelocity,
} from '../src/canvas/hitTest';
import {
  COMPONENT_CATALOG,
  getComponentPins,
  getPinWorldPos,
  getPinWorldSide,
  GRID_SIZE,
  nextRefDes,
} from '../src/core/catalog';
import { exportSheetToCircuiTikz } from '../src/core/exporters/circuitikz';
import { exportSheetToSvg } from '../src/core/exporters/svg';
import { exportSheetToTypst } from '../src/core/exporters/typst';
import { formatLabelForLatex, formatLabelForTypst, parseMathLabel } from '../src/core/mathLabel';
import {
  dragWireSegment,
  findWireCrossings,
  findWireJunctions,
  routeWire,
} from '../src/core/routing';
import { createSampleProject } from '../src/core/samples';
import { buildSymbolPrimitives } from '../src/core/symbols';
import { ComponentInstance, ComponentType, SheetDocument } from '../src/core/types';

describe('Component Catalog & Transformations', () => {
  it('aligns every catalog component pin to the 20px grid at default origin', () => {
    for (const type of Object.keys(COMPONENT_CATALOG) as ComponentType[]) {
      const entry = COMPONENT_CATALOG[type];
      const comp: ComponentInstance = {
        id: 't1',
        type,
        x: 200,
        y: 200,
        rotation: 0,
        refDes: entry.refPrefix,
        value: entry.defaultValue,
        props: { ...entry.defaultProps },
      };
      for (const pin of getComponentPins(comp)) {
        const pos = getPinWorldPos(comp, pin);
        expect(pos.x % GRID_SIZE).toBe(0);
        expect(pos.y % GRID_SIZE).toBe(0);
      }
    }
  });

  it('transforms pin positions and outward sides under rotation and flip', () => {
    const comp: ComponentInstance = {
      id: 'm1',
      type: 'MOSFET_P',
      x: 100,
      y: 100,
      rotation: 0,
      flipY: true,
      refDes: 'M_p',
      value: '',
      props: {},
    };
    const pins = getComponentPins(comp);
    const drain = pins.find((p) => p.id === 'd')!;
    const source = pins.find((p) => p.id === 's')!;
    expect(getPinWorldPos(comp, drain)).toEqual({ x: 120, y: 140 });
    expect(getPinWorldSide(comp, drain)).toBe('bottom');
    expect(getPinWorldPos(comp, source)).toEqual({ x: 120, y: 60 });
    expect(getPinWorldSide(comp, source)).toBe('top');

    const rot90: ComponentInstance = {
      id: 'r1',
      type: 'RESISTOR',
      x: 200,
      y: 200,
      rotation: 90,
      refDes: 'R_1',
      value: '',
      props: {},
    };
    const rPins = getComponentPins(rot90);
    expect(getPinWorldPos(rot90, rPins[0])).toEqual({ x: 200, y: 160 });
    expect(getPinWorldSide(rot90, rPins[0])).toBe('top');
  });

  it('auto-numbers RefDes sequentially without collisions', () => {
    const existing: ComponentInstance[] = [
      { id: '1', type: 'RESISTOR', x: 0, y: 0, rotation: 0, refDes: 'R_1', value: '', props: {} },
      { id: '2', type: 'RESISTOR', x: 0, y: 0, rotation: 0, refDes: 'R_2', value: '', props: {} },
    ];
    expect(nextRefDes('RESISTOR', existing)).toBe('R_3');
    expect(nextRefDes('CAPACITOR', existing)).toBe('C_1');
  });
});

describe('Symbol Standards (IEC / IEEE / JIS-legacy)', () => {
  it('renders rectangular resistor for IEC and zigzag polyline for IEEE / JIS-legacy', () => {
    const comp: ComponentInstance = {
      id: 'r1',
      type: 'RESISTOR',
      x: 0,
      y: 0,
      rotation: 0,
      refDes: 'R_1',
      value: '10k\\Omega',
      props: {},
    };
    const iecPrims = buildSymbolPrimitives(comp, 'iec');
    const ieeePrims = buildSymbolPrimitives(comp, 'ieee');
    const jisPrims = buildSymbolPrimitives(comp, 'jis-legacy');

    expect(iecPrims.some((p) => p.kind === 'rect')).toBe(true);
    expect(ieeePrims.some((p) => p.kind === 'polyline')).toBe(true);
    expect(jisPrims.some((p) => p.kind === 'polyline')).toBe(true);
  });

  it('distinguishes IEC current source bar from IEEE arrow and old-JIS battery cell', () => {
    const vdc: ComponentInstance = {
      id: 'v1',
      type: 'DC_VOLTAGE',
      x: 0,
      y: 0,
      rotation: 0,
      refDes: 'V_1',
      value: '5V',
      props: {},
    };
    expect(buildSymbolPrimitives(vdc, 'iec').some((p) => p.kind === 'circle')).toBe(true);
    expect(buildSymbolPrimitives(vdc, 'jis-legacy').some((p) => p.kind === 'circle')).toBe(false);
  });
});

describe('Math Labels & Engineering Formatting', () => {
  it('parses subscripts, superscripts, Greek symbols, and overbars', () => {
    const segs = parseMathLabel('V_{DD} 10k\\Omega ~{RST}');
    expect(segs.some((s) => s.script === 'sub' && s.text === 'DD')).toBe(true);
    expect(segs.some((s) => s.text.includes('Ω'))).toBe(true);
    expect(segs.some((s) => s.overbar && s.text === 'RST')).toBe(true);
  });

  it('formats labels cleanly for LaTeX and Typst', () => {
    expect(formatLabelForLatex('R_1')).toBe('$R_{1}$');
    expect(formatLabelForLatex('10k\\Omega')).toContain('\\Omega');
    expect(formatLabelForTypst('V_{DD}')).toBe('$V_("DD")$');
    expect(formatLabelForTypst('10k\\Omega')).toContain('Omega');
  });
});

describe('A* Orthogonal Router, Junctions & Crossings', () => {
  it('routes orthogonally around a blocking component with crisp 90-degree segments', () => {
    const sheet: SheetDocument = {
      id: 's1',
      name: 'Test',
      components: [
        {
          id: 'obs',
          type: 'OPAMP',
          x: 200,
          y: 200,
          rotation: 0,
          refDes: 'U_1',
          value: '',
          props: {},
        },
      ],
      wires: [],
    };
    const pts = routeWire({ x: 100, y: 200 }, { x: 300, y: 200 }, sheet, {
      startSide: 'right',
      endSide: 'left',
      routeMode: 'grid',
    });
    expect(pts.length).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      expect(a.x === b.x || a.y === b.y).toBe(true);
    }
  });

  it('detects T-junctions and non-connected orthogonal crossings accurately', () => {
    const wires = [
      {
        id: 'w1',
        points: [
          { x: 0, y: 100 },
          { x: 200, y: 100 },
        ],
      },
      {
        id: 'w2',
        points: [
          { x: 100, y: 100 },
          { x: 100, y: 200 },
        ],
      },
      {
        id: 'w3',
        points: [
          { x: 160, y: 40 },
          { x: 160, y: 160 },
        ],
      },
    ];
    const junctions = findWireJunctions(wires);
    expect(junctions.some((j) => j.x === 100 && j.y === 100)).toBe(true);
    const crossings = findWireCrossings(wires);
    expect(crossings.some((c) => c.x === 160 && c.y === 100)).toBe(true);
  });

  it('keeps endpoints fixed when manually dragging a horizontal wire segment', () => {
    const orig = [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
    ];
    const moved = dragWireSegment(orig, 0, { x: 150, y: 140 }, 'grid');
    expect(moved[0]).toEqual({ x: 100, y: 100 });
    expect(moved[moved.length - 1]).toEqual({ x: 200, y: 100 });
    expect(moved.some((p) => p.y === 140)).toBe(true);
  });
});

describe('Publication Exporters (SVG / CircuiTikZ / Typst)', () => {
  it('exports valid SVG with white or transparent background and black crisp strokes', () => {
    const proj = createSampleProject();
    const sheet = proj.sheets['sheet_inv_amp'];

    const whiteSvg = exportSheetToSvg(sheet, { transparentBackground: false, standard: 'iec' });
    expect(whiteSvg).toContain('<svg ');
    expect(whiteSvg).toContain('fill="#ffffff"');
    expect(whiteSvg).toContain('stroke="#000000"');
    expect(whiteSvg).toContain('stroke-linejoin="miter"');

    const transSvg = exportSheetToSvg(sheet, { transparentBackground: true, standard: 'ieee' });
    expect(transSvg).toContain('<svg ');
    expect(transSvg).not.toContain('fill="#ffffff"');
  });

  it('exports compilable CircuiTikZ and Typst zap code for all sample sheets', () => {
    const proj = createSampleProject();
    for (const sheet of Object.values(proj.sheets)) {
      const tex = exportSheetToCircuiTikz(sheet, { standard: 'iec', standalone: true });
      expect(tex).toContain('\\begin{circuitikz}[european]');
      expect(tex).toContain('\\end{circuitikz}');

      const typ = exportSheetToTypst(sheet, { standard: 'ieee', standalone: true });
      expect(typ).toContain('#import "@preview/zap:0.4.0"');
      expect(typ).toContain('variant: "ieee"');
    }
  });
});

describe('Touch & Trackpad Inertia Kinematics', () => {
  it('computes touch throw velocity and decays smoothly via exponential inertia', () => {
    const vel = computeTouchPanVelocity(
      [
        { x: 100, y: 100, t: 0 },
        { x: 130, y: 110, t: 20 },
        { x: 170, y: 120, t: 40 },
      ],
      45,
    );
    expect(vel.x).toBeGreaterThan(1.0);
    const step = stepInertiaVelocity(vel.x, vel.y, 16);
    expect(step.dx).toBeGreaterThan(0);
    expect(step.vx).toBeLessThan(vel.x);
    expect(step.active).toBe(true);
  });

  it('returns zero inertia velocity when native OS momentum already decayed near zero', () => {
    const vel = computeWheelPanVelocity(
      [
        { dx: 15, dy: 0, t: 0 },
        { dx: 8, dy: 0, t: 16 },
        { dx: 1, dy: 0, t: 32 },
      ],
      35,
    );
    expect(vel).toEqual({ x: 0, y: 0 });
  });
});
