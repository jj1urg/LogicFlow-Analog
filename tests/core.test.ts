import { describe, expect, it } from 'vitest';
import {
  computeTouchPanVelocity,
  computeWheelPanVelocity,
  stepInertiaVelocity,
} from '../src/canvas/hitTest';
import {
  CATEGORY_SUBCATEGORIES,
  COMPONENT_CATALOG,
  getComponentPins,
  getPinWorldPos,
  getPinWorldSide,
  GRID_SIZE,
  nextRefDes,
  ORDERED_CATEGORIES,
} from '../src/core/catalog';
import { exportSheetToCircuiTikz } from '../src/core/exporters/circuitikz';
import {
  applyCropPreviewDrag,
  computeExportPreviewSize,
  computeExportViewBox,
  exportSheetToCropPreviewSvg,
  exportSheetToSvg,
  resolveExportModalViewport,
} from '../src/core/exporters/svg';
import { exportSheetToTypst } from '../src/core/exporters/typst';
import { buildFeedbackIssueUrl } from '../src/core/feedback';
import { computeComponentLabels } from '../src/core/labelLayout';
import {
  formatLabelForLatex,
  formatLabelForTypst,
  formatPlainMathLabel,
  layoutMathLabel,
  measureMathLabelBox,
  parseMathAst,
  parseMathLabel,
} from '../src/core/mathLabel';
import {
  dragWireSegment,
  findWireCrossings,
  findWireJunctions,
  routeWire,
} from '../src/core/routing';
import { createSampleProject } from '../src/core/samples';
import {
  buildConnectedPinMap,
  buildSymbolPrimitives,
  computeSymbolVisualExtents,
} from '../src/core/symbols';
import { ComponentInstance, ComponentType, LabelPosition, SheetDocument } from '../src/core/types';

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

  it('places annotation category first and maps every component to a valid subcategory', () => {
    expect(ORDERED_CATEGORIES[0]).toBe('annotation');
    for (const entry of Object.values(COMPONENT_CATALOG)) {
      expect(CATEGORY_SUBCATEGORIES[entry.category]).toContain(entry.subcategory);
    }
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
    // Explicit parallel-line cell/battery style works even under IEC standard
    const vdcCell: ComponentInstance = { ...vdc, props: { dcSourceStyle: 'cell' } };
    expect(buildSymbolPrimitives(vdcCell, 'iec').some((p) => p.kind === 'circle')).toBe(false);
    const bat: ComponentInstance = {
      id: 'b1',
      type: 'BATTERY',
      x: 0,
      y: 0,
      rotation: 0,
      refDes: 'E_1',
      value: '9V',
      props: { batteryStyle: 'multi' },
    };
    expect(
      buildSymbolPrimitives(bat, 'iec').filter((p) => p.kind === 'line').length,
    ).toBeGreaterThanOrEqual(7);
  });

  it('renders equilateral triangle Op-Amp by default and rectangular JIS/IEC Op-Amp on demand', () => {
    const opamp: ComponentInstance = {
      id: 'u1',
      type: 'OPAMP',
      x: 0,
      y: 0,
      rotation: 0,
      refDes: 'U_1',
      value: '',
      props: { opampShape: 'triangle' },
    };
    const triPrims = buildSymbolPrimitives(opamp, 'iec');
    const poly = triPrims.find((p) => p.kind === 'polyline' && p.close);
    expect(poly).toBeDefined();
    if (poly && poly.kind === 'polyline') {
      const side = Math.hypot(
        poly.points[2].x - poly.points[0].x,
        poly.points[2].y - poly.points[0].y,
      );
      const height = poly.points[1].x - poly.points[0].x;
      expect(Math.abs(height - (side * Math.sqrt(3)) / 2)).toBeLessThan(0.5);
    }

    const rectOpamp: ComponentInstance = { ...opamp, props: { opampShape: 'iec-rect' } };
    const rectPrims = buildSymbolPrimitives(rectOpamp, 'iec');
    expect(rectPrims.some((p) => p.kind === 'rect')).toBe(true);
    expect(rectPrims.some((p) => p.kind === 'text' && p.text === '∞')).toBe(true);
  });

  it('hides unconnected leads on CTRL_SUM and supports compact circle, crisp vector +/- signs, and shaded negative-quadrant style', () => {
    const proj = createSampleProject();
    const ctrlSheet = proj.sheets['sheet_ctrl'];
    const connected = buildConnectedPinMap(ctrlSheet);
    const sumComp = ctrlSheet.components.find((c) => c.id === 'sum')!;
    const sumPins = connected.get('sum')!;

    expect(sumPins.has('left')).toBe(true);
    expect(sumPins.has('right')).toBe(true);
    expect(sumPins.has('bottom')).toBe(true);
    expect(sumPins.has('top')).toBe(false);

    const prims = buildSymbolPrimitives(sumComp, 'iec', sumPins);
    // Compact circle (r = 9.5)
    const circle = prims.find((p) => p.kind === 'circle');
    expect(circle && circle.kind === 'circle' ? circle.r : 0).toBeLessThanOrEqual(10);
    // Top lead (0, -40) must NOT be drawn when top pin is disconnected
    expect(prims.some((p) => p.kind === 'line' && p.x1 === 0 && p.y1 === -40)).toBe(false);
    // Left and bottom leads ARE drawn along with crisp vector '+' (2 crossing lines) and '−' (full-width bar)
    expect(prims.some((p) => p.kind === 'line' && p.x1 === -40 && p.y1 === 0)).toBe(true);
    expect(prims.some((p) => p.kind === 'line' && p.x1 === 0 && p.y1 === 40)).toBe(true);
    expect(
      prims.some(
        (p) => p.kind === 'line' && p.y1 === p.y2 && p.x2 - p.x1 >= 8 && p.x1 < -12 && p.y1 < -5,
      ),
    ).toBe(true);
    expect(
      prims.some(
        (p) => p.kind === 'line' && p.y1 === p.y2 && p.x2 - p.x1 >= 8 && p.x1 > 4 && p.y1 > 12,
      ),
    ).toBe(true);

    // Shaded negative-quadrant style fills a 90° sector path for '-' inputs
    const shadedPrims = buildSymbolPrimitives(
      { ...sumComp, props: { ...sumComp.props, sumStyle: 'shaded' } },
      'iec',
      sumPins,
    );
    expect(shadedPrims.some((p) => p.kind === 'path' && p.fill === 'stroke')).toBe(true);
  });

  it('supports VOLTAGE_ARROW with curved, straight, double styles and polarity marks', () => {
    const va: ComponentInstance = {
      id: 'va1',
      type: 'VOLTAGE_ARROW',
      x: 100,
      y: 100,
      rotation: 0,
      refDes: 'V_1',
      value: '',
      props: { arrowStyle: 'curved', arrowLength: 80, voltageArrowPolarity: true },
    };
    const curved = buildSymbolPrimitives(va, 'iec');
    expect(curved.some((p) => p.kind === 'path')).toBe(true);
    expect(curved.some((p) => p.kind === 'text' && p.text === '+')).toBe(true);
    expect(curved.some((p) => p.kind === 'text' && p.text === '−')).toBe(true);

    const dbl = buildSymbolPrimitives({ ...va, props: { arrowStyle: 'double' } }, 'iec');
    expect(dbl.filter((p) => p.kind === 'polyline' && p.close).length).toBe(2);
  });

  it('supports IC MOSFET styles (4-pin independent bulk, 3-pin no-bulk, digital CMOS, circle toggle) and VCC bar+circle', () => {
    const nmos4: ComponentInstance = {
      id: 'm1',
      type: 'MOSFET_N',
      x: 200,
      y: 200,
      rotation: 0,
      refDes: 'M_1',
      value: '',
      props: { mosfetStyle: 'ic-4pin' },
    };
    const pins4 = getComponentPins(nmos4);
    expect(pins4.map((p) => p.id)).toEqual(['g', 'd', 's', 'b']);
    const bulkPin = pins4.find((p) => p.id === 'b')!;
    const bulkPos = getPinWorldPos(nmos4, bulkPin);
    expect(bulkPos).toEqual({ x: 240, y: 200 });
    expect(bulkPos.x % GRID_SIZE).toBe(0);
    expect(bulkPos.y % GRID_SIZE).toBe(0);

    const prims4 = buildSymbolPrimitives(nmos4, 'iec');
    // Outer circle omitted by default for IC style
    expect(prims4.some((p) => p.kind === 'circle' && p.r >= 20)).toBe(false);
    // Continuous S-B-D channel line + independent bulk terminal extending to x=40
    expect(
      prims4.some((p) => p.kind === 'line' && p.x1 === -6 && p.y1 === -16 && p.y2 === 16),
    ).toBe(true);
    expect(prims4.some((p) => p.kind === 'line' && p.x1 === -6 && p.y1 === 0 && p.x2 === 40)).toBe(
      true,
    );

    // CircuiTikZ outputs `bulk` option for 4-pin IC MOSFET
    const tex4 = exportSheetToCircuiTikz(
      { id: 's_ic', name: 'IC', components: [nmos4], wires: [] },
      { standard: 'iec' },
    );
    expect(tex4).toContain('nmos, bulk');

    // IC 3-pin (no bulk, continuous channel, source arrow, no outer circle)
    const nmos3: ComponentInstance = { ...nmos4, props: { mosfetStyle: 'ic-3pin' } };
    expect(getComponentPins(nmos3).map((p) => p.id)).toEqual(['g', 'd', 's']);
    const prims3 = buildSymbolPrimitives(nmos3, 'iec');
    expect(prims3.some((p) => p.kind === 'circle' && p.r >= 20)).toBe(false);
    expect(
      prims3.some((p) => p.kind === 'line' && p.x1 === -6 && p.y1 === -16 && p.y2 === 16),
    ).toBe(true);
    // No bulk lead at y=0 starting at x=-6
    expect(prims3.some((p) => p.kind === 'line' && p.x1 === -6 && p.y1 === 0)).toBe(false);
    // Source arrow sits on source leg y=14
    expect(prims3.some((p) => p.kind === 'polyline' && p.close && p.points[0].y === 14)).toBe(true);

    // Digital CMOS PMOS: gate inversion bubble, no outer circle, 3 pins
    const pmosDig: ComponentInstance = {
      ...nmos4,
      type: 'MOSFET_P',
      props: { mosfetStyle: 'ic-digital' },
    };
    const primsDig = buildSymbolPrimitives(pmosDig, 'iec');
    expect(primsDig.some((p) => p.kind === 'circle' && p.cx === -17 && p.r === 4)).toBe(true);
    expect(primsDig.some((p) => p.kind === 'circle' && p.r >= 20)).toBe(false);

    // Explicit circle mode overrides
    const discreteNoCircle = buildSymbolPrimitives(
      { ...nmos4, props: { mosfetStyle: 'discrete', mosfetCircle: 'hide' } },
      'iec',
    );
    expect(discreteNoCircle.some((p) => p.kind === 'circle' && p.r >= 20)).toBe(false);
    const icWithCircle = buildSymbolPrimitives(
      { ...nmos4, props: { mosfetStyle: 'ic-3pin', mosfetCircle: 'show' } },
      'iec',
    );
    expect(icWithCircle.some((p) => p.kind === 'circle' && p.r >= 20)).toBe(true);

    // VCC bar + circle combined power rail
    const vcc: ComponentInstance = {
      id: 'vdd1',
      type: 'VCC',
      x: 200,
      y: 100,
      rotation: 0,
      refDes: 'V_{DD}',
      value: '',
      props: { vccStyle: 'bar-circle' },
    };
    const vccPrims = buildSymbolPrimitives(vcc, 'iec');
    expect(
      vccPrims.some((p) => p.kind === 'circle' && p.cx === 0 && p.cy === -2 && p.r === 4),
    ).toBe(true);
    expect(
      vccPrims.some((p) => p.kind === 'line' && p.y1 === -2 && p.y2 === -2 && p.x1 === -13),
    ).toBe(true);
    expect(
      vccPrims.some((p) => p.kind === 'line' && p.y1 === -2 && p.y2 === -2 && p.x2 === 13),
    ).toBe(true);
  });

  it('supports DSP & RTL datapath components (adder, multiplier, delay, down/upsampler, 2:1/4:1 MUX, REG/D-FF)', () => {
    // DSP Adder (⊕) hides unconnected top lead, draws centered '+' and optional '-' bar
    const adder: ComponentInstance = {
      id: 'add1',
      type: 'DSP_ADDER',
      x: 200,
      y: 200,
      rotation: 0,
      refDes: '',
      value: '',
      props: { sumLeftSign: '+', sumBottomSign: '-', sumRightSign: 'out', sumTopSign: 'none' },
    };
    const addPrims = buildSymbolPrimitives(adder, 'iec', new Set(['left']));
    // Unconnected top/bottom inputs are hidden, while configured output lead ('right') stays visible
    expect(addPrims.some((p) => p.kind === 'line' && p.x1 === 0 && p.y1 === -40)).toBe(false);
    expect(addPrims.some((p) => p.kind === 'line' && p.x1 === 40 && p.y1 === 0)).toBe(true);
    expect(addPrims.some((p) => p.kind === 'circle' && p.r === 14)).toBe(true);
    // Full-diameter '+' cross reaching the circle rim (-14..+14)
    expect(
      addPrims.some(
        (p) => p.kind === 'line' && p.y1 === 0 && p.y2 === 0 && p.x1 === -14 && p.x2 === 14,
      ),
    ).toBe(true);
    expect(
      addPrims.some(
        (p) => p.kind === 'line' && p.x1 === 0 && p.x2 === 0 && p.y1 === -14 && p.y2 === 14,
      ),
    ).toBe(true);

    // DSP Multiplier (⊗) draws diagonal cross and respects arrow toggle
    const mul: ComponentInstance = {
      id: 'mul1',
      type: 'DSP_MULTIPLIER',
      x: 200,
      y: 200,
      rotation: 0,
      refDes: '',
      value: '',
      props: { sumShowArrows: false },
    };
    const mulPrims = buildSymbolPrimitives(mul, 'iec');
    expect(mulPrims.some((p) => p.kind === 'polyline' && p.close)).toBe(false);
    expect(mulPrims.some((p) => p.kind === 'circle' && p.r === 14)).toBe(true);

    // DSP Delay [z^{-1}] renders centered math label inside square block
    const delay: ComponentInstance = {
      id: 'dly1',
      type: 'DSP_DELAY',
      x: 200,
      y: 200,
      rotation: 0,
      refDes: '',
      value: 'z^{-1}',
      props: { showValue: true },
    };
    const delayLabels = computeComponentLabels(delay, 'iec');
    expect(delayLabels).toHaveLength(1);
    expect(delayLabels[0].x).toBe(200);
    expect(delayLabels[0].y).toBe(200);
    expect(delayLabels[0].text).toBe('z^{-1}');

    // Downsampler & Upsampler render directional arrow + factor text inside block
    const ds: ComponentInstance = {
      id: 'ds1',
      type: 'DSP_DOWNSAMPLE',
      x: 200,
      y: 200,
      rotation: 0,
      refDes: '',
      value: '4',
      props: {},
    };
    const us: ComponentInstance = { ...ds, id: 'us1', type: 'DSP_UPSAMPLE', value: 'L' };
    expect(buildSymbolPrimitives(ds, 'iec').some((p) => p.kind === 'text' && p.text === '4')).toBe(
      true,
    );
    expect(buildSymbolPrimitives(us, 'iec').some((p) => p.kind === 'text' && p.text === 'L')).toBe(
      true,
    );

    // RTL 4:1 MUX with top selector has all 6 pins on 20px grid
    const mux4: ComponentInstance = {
      id: 'mux1',
      type: 'RTL_MUX',
      x: 200,
      y: 200,
      rotation: 0,
      refDes: '',
      value: '',
      props: { muxInputs: 4, muxSelSide: 'top' },
    };
    const muxPins = getComponentPins(mux4);
    expect(muxPins).toHaveLength(6);
    for (const pin of muxPins) {
      const pos = getPinWorldPos(mux4, pin);
      expect(pos.x % GRID_SIZE).toBe(0);
      expect(pos.y % GRID_SIZE).toBe(0);
    }

    // RTL REG / D-FF with optional Qn, Reset, Enable pins all aligned to 20px grid
    const regFull: ComponentInstance = {
      id: 'reg1',
      type: 'RTL_REG',
      x: 200,
      y: 200,
      rotation: 0,
      refDes: 'R_1',
      value: '',
      props: { regShowQn: true, regShowReset: true, regShowEnable: true },
    };
    const regPins = getComponentPins(regFull);
    expect(regPins.map((p) => p.id)).toEqual(['d', 'clk', 'q', 'qn', 'rst', 'en']);
    for (const pin of regPins) {
      const pos = getPinWorldPos(regFull, pin);
      expect(pos.x % GRID_SIZE).toBe(0);
      expect(pos.y % GRID_SIZE).toBe(0);
    }

    // SVG / CircuiTikZ / Typst export cleanly for a sheet with all 7 DSP/RTL components
    const dspSheet: SheetDocument = {
      id: 's_dsp',
      name: 'DSP/RTL',
      components: [adder, mul, delay, ds, us, mux4, regFull],
      wires: [],
    };
    expect(exportSheetToSvg(dspSheet)).toContain('<svg ');
    const tex = exportSheetToCircuiTikz(dspSheet);
    expect(tex).toContain('node[adder]');
    expect(tex).toContain('node[mixer]');
    expect(tex).toContain('node[flipflop D]');
    const typ = exportSheetToTypst(dspSheet);
    expect(typ).toContain('plus.circle');
    expect(typ).toContain('times.circle');
  });
});

describe('8-Neighbor Label Layout', () => {
  it('places labels in all 8 compass directions around a component', () => {
    const base: ComponentInstance = {
      id: 'r1',
      type: 'RESISTOR',
      x: 200,
      y: 200,
      rotation: 0,
      refDes: 'R_1',
      value: '10k\\Omega',
      props: { showRefDes: true, showValue: false },
    };
    const dirs: Exclude<LabelPosition, 'auto' | 'hidden'>[] = [
      'top',
      'top-right',
      'right',
      'bottom-right',
      'bottom',
      'bottom-left',
      'left',
      'top-left',
    ];
    for (const dir of dirs) {
      const placed = computeComponentLabels({
        ...base,
        props: { ...base.props, labelPosition: dir },
      });
      expect(placed.length).toBe(1);
      const p = placed[0];
      if (dir.includes('top')) expect(p.y).toBeLessThan(200);
      if (dir.includes('bottom')) expect(p.y).toBeGreaterThan(200);
      if (dir.includes('left')) {
        expect(p.x).toBeLessThan(200);
        expect(p.align).toBe('right');
      }
      if (dir.includes('right')) {
        expect(p.x).toBeGreaterThan(200);
        expect(p.align).toBe('left');
      }
    }
  });

  it('clears the side arrow on CURRENT_SOURCE across styles, flips, and rotations', () => {
    const base: ComponentInstance = {
      id: 'i1',
      type: 'CURRENT_SOURCE',
      x: 200,
      y: 200,
      rotation: 0,
      refDes: 'I_1',
      value: '1mA',
      props: { showRefDes: true, showValue: true, labelPosition: 'right' },
    };

    // IEC bar style has side arrow extending to x ≈ +29 (+stroke pad)
    const iecExt = computeSymbolVisualExtents(base, 'iec');
    const iecLabels = computeComponentLabels(base, 'iec');
    expect(iecExt.right).toBeGreaterThan(28);
    expect(iecLabels[0].x).toBeGreaterThanOrEqual(200 + iecExt.right + 5);

    // Double-circle style also has side arrow on right
    const dblComp: ComponentInstance = {
      ...base,
      props: { ...base.props, currentSourceStyle: 'double-circle' },
    };
    const dblExt = computeSymbolVisualExtents(dblComp, 'iec');
    const dblLabels = computeComponentLabels(dblComp, 'iec');
    expect(dblLabels[0].x).toBeGreaterThanOrEqual(200 + dblExt.right + 5);

    // Flipped horizontally: arrow moves to left, so left label clears it
    const flipped: ComponentInstance = {
      ...base,
      flipX: true,
      props: { ...base.props, labelPosition: 'left' },
    };
    const flipExt = computeSymbolVisualExtents(flipped, 'iec');
    const flipLabels = computeComponentLabels(flipped, 'iec');
    expect(flipExt.left).toBeGreaterThan(28);
    expect(flipLabels[0].x).toBeLessThanOrEqual(200 - flipExt.left - 5);

    // Rotated 90°: arrow rotates to bottom, so bottom label clears it
    const rot90: ComponentInstance = {
      ...base,
      rotation: 90,
      props: { ...base.props, labelPosition: 'bottom' },
    };
    const rotExt = computeSymbolVisualExtents(rot90, 'iec');
    const rotLabels = computeComponentLabels(rot90, 'iec');
    const m = measureMathLabelBox(rotLabels[0].text, rotLabels[0].fontSize, {
      italic: rotLabels[0].italic,
    });
    expect(rotExt.bottom).toBeGreaterThan(28);
    expect(rotLabels[0].y - m.ascent).toBeGreaterThanOrEqual(200 + rotExt.bottom + 4);
  });

  it('never overlaps symbol visual primitives across all catalog components, standards, and cardinal/diagonal positions', () => {
    const insideLabelTypes = new Set<ComponentType>([
      'TEXT_LABEL',
      'CTRL_BLOCK',
      'CTRL_INTEGRATOR',
      'CTRL_GAIN',
      'DSP_DELAY',
    ]);
    const standards = ['iec', 'ieee', 'jis-legacy'] as const;
    const dirs: Exclude<LabelPosition, 'auto' | 'hidden'>[] = [
      'top',
      'bottom',
      'left',
      'right',
      'top-left',
      'top-right',
      'bottom-left',
      'bottom-right',
    ];

    for (const type of Object.keys(COMPONENT_CATALOG) as ComponentType[]) {
      if (insideLabelTypes.has(type)) continue;
      const entry = COMPONENT_CATALOG[type];
      for (const std of standards) {
        for (const dir of dirs) {
          const comp: ComponentInstance = {
            id: `c_${type}`,
            type,
            x: 200,
            y: 200,
            rotation: 0,
            refDes: 'X_1',
            value: '10',
            props: {
              ...entry.defaultProps,
              showRefDes: true,
              showValue: true,
              labelPosition: dir,
              ...(type === 'VOLTAGE_ARROW' ? { voltageArrowPolarity: true } : {}),
            },
          };
          const ext = computeSymbolVisualExtents(comp, std);
          const placed = computeComponentLabels(comp, std);
          for (const lbl of placed) {
            const m = measureMathLabelBox(lbl.text, lbl.fontSize, { italic: lbl.italic });
            const lMinX =
              lbl.align === 'left'
                ? lbl.x - 200
                : lbl.align === 'right'
                  ? lbl.x - 200 - m.width
                  : lbl.x - 200 - m.width / 2;
            const lMaxX = lMinX + m.width;
            const lMinY = lbl.y - 200 - m.ascent;
            const lMaxY = lbl.y - 200 + m.descent;

            for (const b of ext.boxes) {
              const overlapX = lMinX < b.maxX && lMaxX > b.minX;
              const overlapY = lMinY < b.maxY && lMaxY > b.minY;
              expect(
                overlapX && overlapY,
                `Label overlap on ${type} (${std}, ${dir}): label [${lMinX.toFixed(1)}..${lMaxX.toFixed(1)}, ${lMinY.toFixed(1)}..${lMaxY.toFixed(1)}] vs prim [${b.minX.toFixed(1)}..${b.maxX.toFixed(1)}, ${b.minY.toFixed(1)}..${b.maxY.toFixed(1)}]`,
              ).toBe(false);
            }
          }
        }
      }
    }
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

  it('supports extended TeX syntax: radicals, fractions, nested scripts, accents, functions, and symbols', () => {
    // Radicals: \sqrt{2}, 100\sqrt{2}\sin(\omega t), \sqrt[3]{2}
    const sqrtAst = parseMathAst('\\sqrt{2}');
    expect(sqrtAst[0].kind).toBe('sqrt');
    const sqrtBox = layoutMathLabel('100\\sqrt{2}\\sin(\\omega t)', { fontSize: 14 });
    expect(sqrtBox.ops.some((op) => op.kind === 'polyline')).toBe(true);
    expect(sqrtBox.ops.some((op) => op.kind === 'text' && op.text === 'sin' && !op.italic)).toBe(
      true,
    );
    expect(sqrtBox.ops.some((op) => op.kind === 'text' && op.text === 'ω')).toBe(true);
    expect(formatLabelForLatex('100\\sqrt{2}\\sin(\\omega t)')).toBe(
      '$100\\sqrt{2}\\sin(\\omega t)$',
    );
    expect(formatLabelForTypst('100\\sqrt{2}\\sin(\\omega t)')).toBe(
      '$100 sqrt(2) sin ( omega t )$',
    );
    expect(formatLabelForLatex('\\sqrt[3]{2}')).toBe('$\\sqrt[3]{2}$');
    expect(formatLabelForTypst('\\sqrt[3]{2}')).toBe('$root(3, 2)$');

    // Fractions with nested radicals & Greek symbols
    const fracExpr = '\\frac{1}{2\\pi\\sqrt{LC}}';
    const fracBox = layoutMathLabel(fracExpr, { fontSize: 14 });
    expect(fracBox.ops.some((op) => op.kind === 'line')).toBe(true);
    expect(fracBox.ops.some((op) => op.kind === 'polyline')).toBe(true);
    expect(fracBox.ascent + fracBox.descent).toBeGreaterThan(20);
    expect(formatLabelForLatex(fracExpr)).toBe('$\\frac{1}{2\\pi\\sqrt{LC}}$');
    expect(formatLabelForTypst(fracExpr)).toBe('$frac(1, 2 pi sqrt("LC"))$');

    // Simultaneous sub & sup + nested braces + optional outer $...$
    expect(formatLabelForLatex('$V_{DD}^+$')).toBe('$V_{\\mathrm{DD}}^{+}$');
    expect(formatLabelForTypst('V_{DD}^+')).toBe('$V_("DD")^(+)$');
    expect(formatLabelForLatex('V_{\\mathrm{in}}')).toBe('$V_{\\mathrm{in}}$');
    expect(formatLabelForLatex('e^{-j\\omega t}')).toBe('$e^{-j\\omega t}$');

    // Accents (\overline, \hat, \vec, \dot, \ddot, \tilde, \underline)
    const accentBox = layoutMathLabel('\\vec{E} + \\hat{v} + \\ddot{x}', { fontSize: 14 });
    expect(accentBox.ops.some((op) => op.kind === 'circle')).toBe(true);
    expect(accentBox.ops.some((op) => op.kind === 'polyline')).toBe(true);
    expect(formatLabelForLatex('\\vec{E}')).toBe('$\\vec{E}$');
    expect(formatLabelForTypst('\\vec{E}')).toBe('$arrow(E)$');
    expect(formatLabelForTypst('\\ddot{x}')).toBe('$dot.double(x)$');
    expect(formatLabelForTypst('\\overline{RST}')).toBe('$overline("RST")$');

    // Engineering symbols (\parallel, \angle, \approx, \neq)
    expect(formatPlainMathLabel('R_1 \\parallel R_2')).toContain('∥');
    expect(formatLabelForLatex('R_1 \\parallel R_2')).toContain('\\parallel');
    expect(formatLabelForTypst('R_1 \\parallel R_2')).toContain('parallel');
  });

  it('renders TeX radicals and fractions as crisp vector geometry in SVG and adjusts stacked label spacing', () => {
    const comp: ComponentInstance = {
      id: 'v1',
      type: 'AC_VOLTAGE',
      x: 200,
      y: 200,
      rotation: 0,
      refDes: '\\hat{V}_{\\mathrm{rms}}',
      value: '\\frac{100\\sqrt{2}}{\\pi}\\,\\mathrm{V}',
      props: { showRefDes: true, showValue: true, labelPosition: 'top' },
    };
    const placed = computeComponentLabels(comp);
    expect(placed.length).toBe(2);
    // Fraction value should push the stacked line spacing wider than default 14px
    expect(placed[1].y - placed[0].y).toBeGreaterThan(14);

    const sheet: SheetDocument = {
      id: 's_math',
      name: 'Math',
      components: [comp],
      wires: [],
    };
    const svg = exportSheetToSvg(sheet, { standard: 'iec' });
    expect(svg).toContain('class="math-label"');
    expect(svg).toContain('<polyline');
    expect(svg).toContain('<line');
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

  it('computes auto-fit, contain, and crop aspect ratios accurately with non-clipping initial crop frame', () => {
    const proj = createSampleProject();
    const sheet = proj.sheets['sheet_inv_amp'];

    const autoFrame = computeExportViewBox(sheet, { aspectRatio: 'auto' });
    expect(autoFrame.clipped).toBe(false);
    expect(autoFrame.exportBox).toEqual(autoFrame.contentBox);

    const containSquare = computeExportViewBox(sheet, {
      aspectRatio: '1:1',
      aspectFitMode: 'contain',
    });
    expect(containSquare.clipped).toBe(false);
    expect(Math.abs(containSquare.exportBox.width - containSquare.exportBox.height)).toBeLessThan(
      0.5,
    );

    // At initial cropZoom = 1, crop mode fits the full schematic cleanly inside the chosen aspect ratio
    for (const ratio of ['1:1', '16:9', '3:4'] as const) {
      const initialCrop = computeExportViewBox(sheet, {
        aspectRatio: ratio,
        aspectFitMode: 'crop',
        cropZoom: 1,
      });
      expect(initialCrop.clipped).toBe(false);
      expect(initialCrop.exportBox.x).toBeLessThanOrEqual(initialCrop.contentBox.x + 0.5);
      expect(initialCrop.exportBox.y).toBeLessThanOrEqual(initialCrop.contentBox.y + 0.5);
      expect(initialCrop.exportBox.x + initialCrop.exportBox.width).toBeGreaterThanOrEqual(
        initialCrop.contentBox.x + initialCrop.contentBox.width - 0.5,
      );
      expect(initialCrop.exportBox.y + initialCrop.exportBox.height).toBeGreaterThanOrEqual(
        initialCrop.contentBox.y + initialCrop.contentBox.height - 0.5,
      );
    }

    // Zooming in or panning in crop mode clips as expected and renders the crop overlay mask
    const zoomedCrop = computeExportViewBox(sheet, {
      aspectRatio: '1:1',
      aspectFitMode: 'crop',
      cropZoom: 1.6,
    });
    expect(zoomedCrop.clipped).toBe(true);
    expect(Math.abs(zoomedCrop.exportBox.width - zoomedCrop.exportBox.height)).toBeLessThan(0.5);

    const preview = exportSheetToCropPreviewSvg(sheet, {
      aspectRatio: '1:1',
      aspectFitMode: 'crop',
      cropZoom: 1.6,
    });
    expect(preview.framing.clipped).toBe(true);
    expect(preview.svg).toContain('id="export-frame-overlay"');
    expect(preview.svg).toContain('fill-rule="evenodd"');
  });

  it('renders export boundary overlay and previewViewBox even in auto aspect mode', () => {
    const proj = createSampleProject();
    const sheet = proj.sheets['sheet_inv_amp'];

    const autoPreview = exportSheetToCropPreviewSvg(sheet, {
      aspectRatio: 'auto',
      padding: 24,
    });
    expect(autoPreview.framing.clipped).toBe(false);
    expect(autoPreview.svg).toContain('id="export-frame-overlay"');
    expect(autoPreview.svg).toContain('fill-rule="evenodd"');
    expect(autoPreview.svg).toContain('stroke="#0284c7"');
    expect(autoPreview.svg).toContain('vector-effect="non-scaling-stroke"');
    expect(autoPreview.previewViewBox.x).toBeLessThan(autoPreview.framing.exportBox.x);
    expect(autoPreview.previewViewBox.y).toBeLessThan(autoPreview.framing.exportBox.y);
    expect(autoPreview.previewViewBox.width).toBeGreaterThan(autoPreview.framing.exportBox.width);
    expect(autoPreview.previewViewBox.height).toBeGreaterThan(autoPreview.framing.exportBox.height);

    // Increasing padding expands both exportBox and previewViewBox accordingly
    const widePadPreview = exportSheetToCropPreviewSvg(sheet, {
      aspectRatio: 'auto',
      padding: 48,
    });
    expect(widePadPreview.framing.exportBox.width).toBeCloseTo(
      autoPreview.framing.exportBox.width + 48,
      1,
    );
    expect(widePadPreview.previewViewBox.width).toBeGreaterThan(autoPreview.previewViewBox.width);

    // Final exported SVG must remain clean without the preview overlay
    const finalSvg = exportSheetToSvg(sheet, { aspectRatio: 'auto', padding: 24 });
    expect(finalSvg).not.toContain('id="export-frame-overlay"');
  });

  it('fits export preview dimensions proportionally inside dynamic modal bounds', () => {
    // Fits natively without upscaling when smaller than bounds
    const small = computeExportPreviewSize(420, 260, 850, 560);
    expect(small.scale).toBe(1);
    expect(small.width).toBe(420);
    expect(small.height).toBe(260);

    // Scales down tall preview (e.g. 3:4 aspect) to fit vertical budget without overflow
    const tall = computeExportPreviewSize(600, 800, 850, 500);
    expect(tall.scale).toBeCloseTo(500 / 800, 4);
    expect(tall.width).toBeLessThanOrEqual(850);
    expect(tall.height).toBeLessThanOrEqual(500);
    expect(Math.abs(tall.width / tall.height - 600 / 800)).toBeLessThan(0.02);

    // Scales down wide preview (e.g. wide schematic) to fit horizontal budget without overflow
    const wide = computeExportPreviewSize(1600, 500, 800, 600);
    expect(wide.scale).toBeCloseTo(0.5, 4);
    expect(wide.width).toBeLessThanOrEqual(800);
    expect(wide.height).toBeLessThanOrEqual(600);
    expect(wide.height).toBe(250);

    // Handles degenerate inputs safely
    const safe = computeExportPreviewSize(0, -10, 0, 100);
    expect(Number.isFinite(safe.width)).toBe(true);
    expect(Number.isFinite(safe.height)).toBe(true);
    expect(safe.width).toBeGreaterThanOrEqual(1);
    expect(safe.height).toBeGreaterThanOrEqual(1);
  });

  it('uses unzoomed layout viewport dimensions so pinch-zoom preserves pre-zoom modal sizing', () => {
    // Layout viewport remains unchanged during pinch-zoom even when visualViewport shrinks
    const layout = resolveExportModalViewport({
      innerWidth: 1280,
      innerHeight: 800,
      clientWidth: 1280,
      clientHeight: 800,
    });
    expect(layout).toEqual({ width: 1280, height: 800 });

    // Falls back to innerWidth / innerHeight when documentElement dimensions are unavailable
    const fallback = resolveExportModalViewport({
      innerWidth: 1024,
      innerHeight: 768,
      clientWidth: 0,
      clientHeight: 0,
    });
    expect(fallback).toEqual({ width: 1024, height: 768 });
  });

  it('moves the crop frame in the same direction as pointer drag inside the preview', () => {
    const proj = createSampleProject();
    const sheet = proj.sheets['sheet_inv_amp'];

    const before = computeExportViewBox(sheet, {
      aspectRatio: '1:1',
      aspectFitMode: 'crop',
      cropZoom: 1.5,
      cropOffsetX: 0,
      cropOffsetY: 0,
    });

    // Dragging right (+40px) and down (+20px) at scalePerPx=1.5 shifts the crop frame
    // right (+60) and down (+30) across the schematic
    const nextOffset = applyCropPreviewDrag({ x: 0, y: 0 }, 40, 20, 1.5);
    expect(nextOffset).toEqual({ x: 60, y: 30 });

    const after = computeExportViewBox(sheet, {
      aspectRatio: '1:1',
      aspectFitMode: 'crop',
      cropZoom: 1.5,
      cropOffsetX: nextOffset.x,
      cropOffsetY: nextOffset.y,
    });

    expect(after.exportBox.x - before.exportBox.x).toBeCloseTo(60, 1);
    expect(after.exportBox.y - before.exportBox.y).toBeCloseTo(30, 1);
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

  it('exports dashed and dotted wire line styles consistently to SVG, CircuiTikZ, and Typst', () => {
    const sheet: SheetDocument = {
      id: 'sheet_dashed',
      name: 'Dashed Wires',
      components: [],
      wires: [
        {
          id: 'w_solid',
          points: [
            { x: 0, y: 0 },
            { x: 80, y: 0 },
          ],
        },
        {
          id: 'w_dashed',
          lineStyle: 'dashed',
          points: [
            { x: 0, y: 40 },
            { x: 80, y: 40 },
          ],
        },
        {
          id: 'w_dotted',
          lineStyle: 'dotted',
          points: [
            { x: 0, y: 80 },
            { x: 80, y: 80 },
          ],
        },
      ],
    };

    const svg = exportSheetToSvg(sheet, { standard: 'iec' });
    expect(svg).toContain('stroke-linecap="square" />');
    expect(svg).toContain('stroke-linecap="butt" stroke-dasharray="6 5" />');
    expect(svg).toContain('stroke-linecap="round" stroke-dasharray="0.5 5.5" />');

    const tex = exportSheetToCircuiTikz(sheet, { standard: 'iec' });
    expect(tex).toContain('\\draw (0, 2) -- (2, 2);');
    expect(tex).toContain('\\draw[dashed] (0, 1) -- (2, 1);');
    expect(tex).toContain('\\draw[dotted] (0, 0) -- (2, 0);');

    const typ = exportSheetToTypst(sheet, { standard: 'iec' });
    expect(typ).toContain('wire((0, 2), (2, 2))');
    expect(typ).toContain('wire((0, 1), (2, 1), stroke: (dash: "dashed"))');
    expect(typ).toContain('wire((0, 0), (2, 0), stroke: (dash: "dotted"))');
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

describe('Feedback Issue Link', () => {
  it('builds a prefilled SchaltFlow-Analog GitHub Issue URL with iPadOS/portrait/PWA detection and no PII', () => {
    const urlStr = buildFeedbackIssueUrl('v0.8-r0.0', {
      viewportWidth: 820,
      viewportHeight: 1180,
      devicePixelRatio: 2,
      isTouchUi: true,
      coarsePointer: true,
      maxTouchPoints: 5,
      isStandalone: true,
      inputMode: 'auto',
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
      settingsSummary: 'standard=iec, theme=paper, route=grid',
    });
    const url = new URL(urlStr);
    expect(url.origin + url.pathname).toBe(
      'https://github.com/jj1urg/SchaltFlow-Analog/issues/new',
    );
    const body = url.searchParams.get('body') ?? '';
    expect(body).toContain('SchaltFlow Analog (v0.8-r0.0)');
    expect(body).toContain('OS / Browser: iPadOS / Safari');
    expect(body).toContain('820x1180 (portrait, DPR 2x)');
    expect(body).toContain('standalone (PWA) / touch-ui');
    expect(body).toContain('coarse pointer (touch: 5pt) / mode: auto');
    expect(body).toContain('standard=iec, theme=paper, route=grid');
    expect(body).not.toContain('605.1.15');
  });
});
