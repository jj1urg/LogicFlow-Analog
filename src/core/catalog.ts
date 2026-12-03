import {
  ComponentCategory,
  ComponentInstance,
  ComponentProps,
  ComponentType,
  PinDef,
  PinSide,
  Point,
  Rect,
  Rotation,
  SymbolStandard,
} from './types';

export const GRID_SIZE = 20;

export function snapToGrid(v: number, gridSize = GRID_SIZE): number {
  return Math.round(v / gridSize) * gridSize;
}

export interface CatalogEntry {
  type: ComponentType;
  name: string;
  shortName: string;
  category: ComponentCategory;
  description: string;
  width: number;
  height: number;
  refPrefix: string;
  defaultValue: string;
  defaultProps: ComponentProps;
  /** Whether this component is a two-terminal bipole that maps directly to CircuiTikZ/Typst bipoles */
  isTwoTerminal?: boolean;
}

export const CATEGORY_LABELS: Record<ComponentCategory, string> = {
  passive: '受動素子 (R / L / C)',
  sources: '電源・接地',
  semiconductors: '半導体 (ダイオード / Tr)',
  analog_ic: 'オペアンプ・計器',
  digital: '論理ゲート (デジタル)',
  control: '制御・ブロック線図',
  annotation: '端子・ラベル・注釈',
};

export const ORDERED_CATEGORIES: ComponentCategory[] = [
  'passive',
  'sources',
  'semiconductors',
  'analog_ic',
  'digital',
  'control',
  'annotation',
];

export const STANDARD_LABELS: Record<SymbolStandard, string> = {
  iec: 'IEC / JIS (現行)',
  ieee: 'IEEE / ANSI',
  'jis-legacy': '旧JIS (慣用)',
};

export const COMPONENT_CATALOG: Record<ComponentType, CatalogEntry> = {
  // --- Passive ---
  RESISTOR: {
    type: 'RESISTOR',
    name: '抵抗 (Resistor)',
    shortName: 'R',
    category: 'passive',
    description: '固定抵抗器 (IEC矩形 / IEEE・旧JISジグザグ)',
    width: 80,
    height: 40,
    refPrefix: 'R',
    defaultValue: '10k\\Omega',
    defaultProps: { showRefDes: true, showValue: true, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  POTENTIOMETER: {
    type: 'POTENTIOMETER',
    name: '可変抵抗 (Potentiometer)',
    shortName: 'VR',
    category: 'passive',
    description: '3端子ポテンショメータ / 半固定抵抗',
    width: 80,
    height: 80,
    refPrefix: 'VR',
    defaultValue: '10k\\Omega',
    defaultProps: { showRefDes: true, showValue: true, labelPosition: 'auto' },
  },
  CAPACITOR: {
    type: 'CAPACITOR',
    name: 'コンデンサ (Capacitor)',
    shortName: 'C',
    category: 'passive',
    description: '無極性コンデンサ',
    width: 80,
    height: 40,
    refPrefix: 'C',
    defaultValue: '100nF',
    defaultProps: { showRefDes: true, showValue: true, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  CAPACITOR_POL: {
    type: 'CAPACITOR_POL',
    name: '電解コンデンサ (Polarized)',
    shortName: 'C+',
    category: 'passive',
    description: '極性ありコンデンサ (+ / -)',
    width: 80,
    height: 40,
    refPrefix: 'C',
    defaultValue: '10\\mu F',
    defaultProps: { showRefDes: true, showValue: true, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  INDUCTOR: {
    type: 'INDUCTOR',
    name: 'インダクタ (Inductor)',
    shortName: 'L',
    category: 'passive',
    description: 'コイル / インダクタ',
    width: 80,
    height: 40,
    refPrefix: 'L',
    defaultValue: '10mH',
    defaultProps: { showRefDes: true, showValue: true, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  TRANSFORMER: {
    type: 'TRANSFORMER',
    name: '変圧器 (Transformer)',
    shortName: 'T',
    category: 'passive',
    description: '鉄心入り2巻線トランス (4端子)',
    width: 80,
    height: 80,
    refPrefix: 'T',
    defaultValue: '1:n',
    defaultProps: { showRefDes: true, showValue: true, labelPosition: 'auto' },
  },
  SWITCH_SPST: {
    type: 'SWITCH_SPST',
    name: 'スイッチ (SPST)',
    shortName: 'SW',
    category: 'passive',
    description: '単極単投スイッチ (開閉切替可)',
    width: 80,
    height: 40,
    refPrefix: 'S',
    defaultValue: '',
    defaultProps: {
      showRefDes: true,
      showValue: false,
      switchClosed: false,
      labelPosition: 'auto',
    },
    isTwoTerminal: true,
  },
  FUSE: {
    type: 'FUSE',
    name: 'ヒューズ (Fuse)',
    shortName: 'F',
    category: 'passive',
    description: '保護ヒューズ',
    width: 80,
    height: 40,
    refPrefix: 'F',
    defaultValue: '1A',
    defaultProps: { showRefDes: true, showValue: true, labelPosition: 'auto' },
    isTwoTerminal: true,
  },

  // --- Sources & Power ---
  DC_VOLTAGE: {
    type: 'DC_VOLTAGE',
    name: '直流電圧源 (DC Voltage)',
    shortName: 'VDC',
    category: 'sources',
    description: '独立直流電圧源 / 電池記号',
    width: 60,
    height: 80,
    refPrefix: 'V',
    defaultValue: '5V',
    defaultProps: { showRefDes: true, showValue: true, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  AC_VOLTAGE: {
    type: 'AC_VOLTAGE',
    name: '交流電圧源 (AC Voltage)',
    shortName: 'VAC',
    category: 'sources',
    description: '独立正弦波交流電圧源',
    width: 60,
    height: 80,
    refPrefix: 'v',
    defaultValue: 'v_{in}',
    defaultProps: { showRefDes: false, showValue: true, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  CURRENT_SOURCE: {
    type: 'CURRENT_SOURCE',
    name: '独立電流源 (Current)',
    shortName: 'IDC',
    category: 'sources',
    description: '独立直流・交流電流源',
    width: 60,
    height: 80,
    refPrefix: 'I',
    defaultValue: '1mA',
    defaultProps: { showRefDes: true, showValue: true, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  DEP_VOLTAGE: {
    type: 'DEP_VOLTAGE',
    name: '従属電圧源 (Controlled V)',
    shortName: 'E/H',
    category: 'sources',
    description: 'ひし形従属電圧源 (VCVS / CCVS)',
    width: 60,
    height: 80,
    refPrefix: 'E',
    defaultValue: 'A v_1',
    defaultProps: { showRefDes: false, showValue: true, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  DEP_CURRENT: {
    type: 'DEP_CURRENT',
    name: '従属電流源 (Controlled I)',
    shortName: 'G/F',
    category: 'sources',
    description: 'ひし形従属電流源 (VCCS / CCCS)',
    width: 60,
    height: 80,
    refPrefix: 'G',
    defaultValue: 'g_m v_{gs}',
    defaultProps: { showRefDes: false, showValue: true, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  GND: {
    type: 'GND',
    name: '接地 (GND)',
    shortName: 'GND',
    category: 'sources',
    description: '基準電位 / アース記号',
    width: 40,
    height: 40,
    refPrefix: 'GND',
    defaultValue: '',
    defaultProps: { showRefDes: false, showValue: false, labelPosition: 'hidden' },
  },
  GND_CHASSIS: {
    type: 'GND_CHASSIS',
    name: 'シャーシ接地 (Chassis)',
    shortName: 'FG',
    category: 'sources',
    description: 'フレームグランド / 筐体接地',
    width: 40,
    height: 40,
    refPrefix: 'FG',
    defaultValue: '',
    defaultProps: { showRefDes: false, showValue: false, labelPosition: 'hidden' },
  },
  VCC: {
    type: 'VCC',
    name: '電源レール (VDD / VCC)',
    shortName: 'VDD',
    category: 'sources',
    description: '正負電源シンボル (V_DD, V_CC など)',
    width: 40,
    height: 40,
    refPrefix: 'V_{DD}',
    defaultValue: '',
    defaultProps: { showRefDes: true, showValue: false, vccStyle: 'bar', labelPosition: 'top' },
  },

  // --- Semiconductors ---
  DIODE: {
    type: 'DIODE',
    name: 'ダイオード (Diode)',
    shortName: 'D',
    category: 'semiconductors',
    description: '一般整流・スイッチングダイオード',
    width: 80,
    height: 40,
    refPrefix: 'D',
    defaultValue: '',
    defaultProps: { showRefDes: true, showValue: false, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  ZENER_DIODE: {
    type: 'ZENER_DIODE',
    name: 'ツェナーダイオード',
    shortName: 'ZD',
    category: 'semiconductors',
    description: '定電圧ダイオード (Zener)',
    width: 80,
    height: 40,
    refPrefix: 'D',
    defaultValue: '5.1V',
    defaultProps: { showRefDes: true, showValue: true, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  LED: {
    type: 'LED',
    name: '発光ダイオード (LED)',
    shortName: 'LED',
    category: 'semiconductors',
    description: '発光ダイオード (光矢印付き)',
    width: 80,
    height: 40,
    refPrefix: 'LED',
    defaultValue: '',
    defaultProps: { showRefDes: true, showValue: false, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  SCHOTTKY_DIODE: {
    type: 'SCHOTTKY_DIODE',
    name: 'ショットキーダイオード',
    shortName: 'SBD',
    category: 'semiconductors',
    description: 'ショットキーバリアダイオード',
    width: 80,
    height: 40,
    refPrefix: 'D',
    defaultValue: '',
    defaultProps: { showRefDes: true, showValue: false, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  BJT_NPN: {
    type: 'BJT_NPN',
    name: 'NPN トランジスタ',
    shortName: 'NPN',
    category: 'semiconductors',
    description: 'バイポーラトランジスタ (NPN: B/C/E)',
    width: 80,
    height: 80,
    refPrefix: 'Q',
    defaultValue: '',
    defaultProps: { showRefDes: true, showValue: false, labelPosition: 'right' },
  },
  BJT_PNP: {
    type: 'BJT_PNP',
    name: 'PNP トランジスタ',
    shortName: 'PNP',
    category: 'semiconductors',
    description: 'バイポーラトランジスタ (PNP: B/C/E)',
    width: 80,
    height: 80,
    refPrefix: 'Q',
    defaultValue: '',
    defaultProps: { showRefDes: true, showValue: false, labelPosition: 'right' },
  },
  MOSFET_N: {
    type: 'MOSFET_N',
    name: 'NMOS トランジスタ',
    shortName: 'NMOS',
    category: 'semiconductors',
    description: 'Nチャネル エンハンスメント型 MOSFET (G/D/S)',
    width: 80,
    height: 80,
    refPrefix: 'M',
    defaultValue: '',
    defaultProps: { showRefDes: true, showValue: false, labelPosition: 'right' },
  },
  MOSFET_P: {
    type: 'MOSFET_P',
    name: 'PMOS トランジスタ',
    shortName: 'PMOS',
    category: 'semiconductors',
    description: 'Pチャネル エンハンスメント型 MOSFET (G/D/S)',
    width: 80,
    height: 80,
    refPrefix: 'M',
    defaultValue: '',
    defaultProps: { showRefDes: true, showValue: false, labelPosition: 'right' },
  },

  // --- Analog IC & Meters ---
  OPAMP: {
    type: 'OPAMP',
    name: 'オペアンプ (Op-Amp)',
    shortName: 'OPA',
    category: 'analog_ic',
    description: '演算増幅器 (±入力入替・電源端子表示対応)',
    width: 120,
    height: 80,
    refPrefix: 'U',
    defaultValue: '',
    defaultProps: {
      showRefDes: true,
      showValue: false,
      opampSwapInputs: false,
      opampPowerPins: false,
      labelPosition: 'top',
    },
  },
  VOLTMETER: {
    type: 'VOLTMETER',
    name: '電圧計 (Voltmeter)',
    shortName: 'V',
    category: 'analog_ic',
    description: 'アナログ/デジタル電圧計記号',
    width: 80,
    height: 40,
    refPrefix: 'V',
    defaultValue: '',
    defaultProps: { showRefDes: false, showValue: false, labelPosition: 'auto' },
    isTwoTerminal: true,
  },
  AMMETER: {
    type: 'AMMETER',
    name: '電流計 (Ammeter)',
    shortName: 'A',
    category: 'analog_ic',
    description: 'アナログ/デジタル電流計記号',
    width: 80,
    height: 40,
    refPrefix: 'A',
    defaultValue: '',
    defaultProps: { showRefDes: false, showValue: false, labelPosition: 'auto' },
    isTwoTerminal: true,
  },

  // --- Digital Logic Gates (Optional) ---
  LOGIC_AND: {
    type: 'LOGIC_AND',
    name: 'AND ゲート',
    shortName: 'AND',
    category: 'digital',
    description: '2入力論理積 (IEC矩形 & / IEEE D字)',
    width: 120,
    height: 60,
    refPrefix: 'U',
    defaultValue: '',
    defaultProps: { showRefDes: false, showValue: false, labelPosition: 'top' },
  },
  LOGIC_OR: {
    type: 'LOGIC_OR',
    name: 'OR ゲート',
    shortName: 'OR',
    category: 'digital',
    description: '2入力論理和 (IEC矩形 ≥1 / IEEE曲線)',
    width: 120,
    height: 60,
    refPrefix: 'U',
    defaultValue: '',
    defaultProps: { showRefDes: false, showValue: false, labelPosition: 'top' },
  },
  LOGIC_NOT: {
    type: 'LOGIC_NOT',
    name: 'NOT ゲート',
    shortName: 'NOT',
    category: 'digital',
    description: '論理否定 / インバータ',
    width: 80,
    height: 40,
    refPrefix: 'U',
    defaultValue: '',
    defaultProps: { showRefDes: false, showValue: false, labelPosition: 'top' },
  },
  LOGIC_NAND: {
    type: 'LOGIC_NAND',
    name: 'NAND ゲート',
    shortName: 'NAND',
    category: 'digital',
    description: '2入力否定論理積',
    width: 120,
    height: 60,
    refPrefix: 'U',
    defaultValue: '',
    defaultProps: { showRefDes: false, showValue: false, labelPosition: 'top' },
  },
  LOGIC_NOR: {
    type: 'LOGIC_NOR',
    name: 'NOR ゲート',
    shortName: 'NOR',
    category: 'digital',
    description: '2入力否定論理和',
    width: 120,
    height: 60,
    refPrefix: 'U',
    defaultValue: '',
    defaultProps: { showRefDes: false, showValue: false, labelPosition: 'top' },
  },
  LOGIC_XOR: {
    type: 'LOGIC_XOR',
    name: 'XOR ゲート',
    shortName: 'XOR',
    category: 'digital',
    description: '2入力排他的論理和',
    width: 120,
    height: 60,
    refPrefix: 'U',
    defaultValue: '',
    defaultProps: { showRefDes: false, showValue: false, labelPosition: 'top' },
  },
  LOGIC_BUF: {
    type: 'LOGIC_BUF',
    name: 'バッファ (BUF)',
    shortName: 'BUF',
    category: 'digital',
    description: '非反転バッファ',
    width: 80,
    height: 40,
    refPrefix: 'U',
    defaultValue: '',
    defaultProps: { showRefDes: false, showValue: false, labelPosition: 'top' },
  },

  // --- Control Theory Block Diagram (Optional) ---
  CTRL_BLOCK: {
    type: 'CTRL_BLOCK',
    name: '伝達関数ブロック',
    shortName: 'G(s)',
    category: 'control',
    description: '制御理論の伝達関数ブロック',
    width: 120,
    height: 60,
    refPrefix: '',
    defaultValue: 'G(s)',
    defaultProps: { showRefDes: false, showValue: true, labelPosition: 'auto' },
  },
  CTRL_SUM: {
    type: 'CTRL_SUM',
    name: '加え合わせ点 (Σ)',
    shortName: 'Σ',
    category: 'control',
    description: 'ブロック線図の加え合わせ点 (+ / - 極性指定可)',
    width: 80,
    height: 80,
    refPrefix: '',
    defaultValue: '',
    defaultProps: {
      showRefDes: false,
      showValue: false,
      sumLeftSign: '+',
      sumBottomSign: '-',
      sumTopSign: 'none',
      labelPosition: 'hidden',
    },
  },
  CTRL_GAIN: {
    type: 'CTRL_GAIN',
    name: 'ゲインブロック (K)',
    shortName: 'K',
    category: 'control',
    description: '比例ゲイン三角形ブロック',
    width: 80,
    height: 60,
    refPrefix: '',
    defaultValue: 'K',
    defaultProps: { showRefDes: false, showValue: true, labelPosition: 'auto' },
  },

  // --- Wiring & Annotations ---
  PORT: {
    type: 'PORT',
    name: '入出力端子 (Port)',
    shortName: 'Port',
    category: 'annotation',
    description: '白丸 / 黒丸の入出力端子 (V_in, V_out など)',
    width: 40,
    height: 40,
    refPrefix: 'V_{in}',
    defaultValue: '',
    defaultProps: { showRefDes: true, showValue: false, filledPort: false, labelPosition: 'left' },
  },
  NET_LABEL: {
    type: 'NET_LABEL',
    name: 'ノードラベル',
    shortName: 'Net',
    category: 'annotation',
    description: '電位名・ノード名ラベル',
    width: 40,
    height: 24,
    refPrefix: 'V_A',
    defaultValue: '',
    defaultProps: { showRefDes: true, showValue: false, labelPosition: 'top' },
  },
  TEXT_LABEL: {
    type: 'TEXT_LABEL',
    name: '数式テキスト注釈',
    shortName: 'Text',
    category: 'annotation',
    description: '回路図上の自由テキスト・数式注記',
    width: 100,
    height: 28,
    refPrefix: '',
    defaultValue: 'V_{out} = -\\frac{R_f}{R_1} V_{in}',
    defaultProps: { showRefDes: false, showValue: true, fontSize: 14, labelPosition: 'auto' },
  },
  CURRENT_ARROW: {
    type: 'CURRENT_ARROW',
    name: '電流矢印 (I)',
    shortName: 'I→',
    category: 'annotation',
    description: '電流の向きと記号を示す注釈矢印',
    width: 60,
    height: 28,
    refPrefix: 'I_1',
    defaultValue: '',
    defaultProps: { showRefDes: true, showValue: false, labelPosition: 'top' },
  },
};

export function getComponentPins(comp: ComponentInstance): PinDef[] {
  switch (comp.type) {
    case 'RESISTOR':
    case 'CAPACITOR':
    case 'INDUCTOR':
    case 'SWITCH_SPST':
    case 'FUSE':
    case 'VOLTMETER':
    case 'AMMETER':
      return [
        { id: '1', name: '1', dx: -40, dy: 0, side: 'left' },
        { id: '2', name: '2', dx: 40, dy: 0, side: 'right' },
      ];
    case 'CAPACITOR_POL':
      return [
        { id: 'pos', name: '+', dx: -40, dy: 0, side: 'left', polarity: '+' },
        { id: 'neg', name: '-', dx: 40, dy: 0, side: 'right', polarity: '-' },
      ];
    case 'POTENTIOMETER':
      return [
        { id: '1', name: '1', dx: -40, dy: 0, side: 'left' },
        { id: '2', name: '2', dx: 40, dy: 0, side: 'right' },
        { id: 'w', name: 'W', dx: 0, dy: -40, side: 'top' },
      ];
    case 'TRANSFORMER':
      return [
        { id: 'p1', name: 'P1', dx: -40, dy: -20, side: 'left' },
        { id: 'p2', name: 'P2', dx: -40, dy: 20, side: 'left' },
        { id: 's1', name: 'S1', dx: 40, dy: -20, side: 'right' },
        { id: 's2', name: 'S2', dx: 40, dy: 20, side: 'right' },
      ];
    case 'DC_VOLTAGE':
    case 'AC_VOLTAGE':
    case 'CURRENT_SOURCE':
    case 'DEP_VOLTAGE':
    case 'DEP_CURRENT':
      return [
        { id: 'pos', name: '+', dx: 0, dy: -40, side: 'top', polarity: '+' },
        { id: 'neg', name: '-', dx: 0, dy: 40, side: 'bottom', polarity: '-' },
      ];
    case 'GND':
    case 'GND_CHASSIS':
      return [{ id: 'gnd', name: 'GND', dx: 0, dy: -20, side: 'top' }];
    case 'VCC':
      return [{ id: 'vcc', name: 'VCC', dx: 0, dy: 20, side: 'bottom' }];
    case 'DIODE':
    case 'ZENER_DIODE':
    case 'LED':
    case 'SCHOTTKY_DIODE':
      return [
        { id: 'a', name: 'A', dx: -40, dy: 0, side: 'left' },
        { id: 'k', name: 'K', dx: 40, dy: 0, side: 'right' },
      ];
    case 'BJT_NPN':
    case 'BJT_PNP':
      return [
        { id: 'b', name: 'B', dx: -40, dy: 0, side: 'left' },
        { id: 'c', name: 'C', dx: 20, dy: -40, side: 'top' },
        { id: 'e', name: 'E', dx: 20, dy: 40, side: 'bottom' },
      ];
    case 'MOSFET_N':
    case 'MOSFET_P':
      return [
        { id: 'g', name: 'G', dx: -40, dy: 0, side: 'left' },
        { id: 'd', name: 'D', dx: 20, dy: -40, side: 'top' },
        { id: 's', name: 'S', dx: 20, dy: 40, side: 'bottom' },
      ];
    case 'OPAMP': {
      const swap = Boolean(comp.props.opampSwapInputs);
      const pins: PinDef[] = [
        {
          id: 'in_top',
          name: swap ? '+' : '-',
          dx: -60,
          dy: -20,
          side: 'left',
          polarity: swap ? '+' : '-',
        },
        {
          id: 'in_bot',
          name: swap ? '-' : '+',
          dx: -60,
          dy: 20,
          side: 'left',
          polarity: swap ? '-' : '+',
        },
        { id: 'out', name: 'OUT', dx: 60, dy: 0, side: 'right' },
      ];
      if (comp.props.opampPowerPins) {
        pins.push(
          { id: 'vp', name: 'V+', dx: 0, dy: -40, side: 'top', polarity: '+' },
          { id: 'vn', name: 'V-', dx: 0, dy: 40, side: 'bottom', polarity: '-' },
        );
      }
      return pins;
    }
    case 'LOGIC_AND':
    case 'LOGIC_OR':
    case 'LOGIC_NAND':
    case 'LOGIC_NOR':
    case 'LOGIC_XOR':
      return [
        { id: 'a', name: 'A', dx: -60, dy: -20, side: 'left' },
        { id: 'b', name: 'B', dx: -60, dy: 20, side: 'left' },
        { id: 'y', name: 'Y', dx: 60, dy: 0, side: 'right' },
      ];
    case 'LOGIC_NOT':
    case 'LOGIC_BUF':
      return [
        { id: 'a', name: 'A', dx: -40, dy: 0, side: 'left' },
        { id: 'y', name: 'Y', dx: 40, dy: 0, side: 'right' },
      ];
    case 'CTRL_BLOCK':
      return [
        { id: 'in', name: 'IN', dx: -60, dy: 0, side: 'left' },
        { id: 'out', name: 'OUT', dx: 60, dy: 0, side: 'right' },
      ];
    case 'CTRL_GAIN':
      return [
        { id: 'in', name: 'IN', dx: -40, dy: 0, side: 'left' },
        { id: 'out', name: 'OUT', dx: 40, dy: 0, side: 'right' },
      ];
    case 'CTRL_SUM':
      return [
        { id: 'left', name: 'L', dx: -40, dy: 0, side: 'left' },
        { id: 'right', name: 'R', dx: 40, dy: 0, side: 'right' },
        { id: 'top', name: 'T', dx: 0, dy: -40, side: 'top' },
        { id: 'bottom', name: 'B', dx: 0, dy: 40, side: 'bottom' },
      ];
    case 'PORT':
    case 'NET_LABEL':
      return [{ id: 'p', name: 'P', dx: 0, dy: 0, side: 'right' }];
    case 'TEXT_LABEL':
    case 'CURRENT_ARROW':
      return [];
  }
}

/** Transform local coordinates (dx, dy) into world coordinates respecting flipX/flipY then rotation */
export function localToWorld(comp: ComponentInstance, lx: number, ly: number): Point {
  const fx = comp.flipX ? -lx : lx;
  const fy = comp.flipY ? -ly : ly;
  const rot = (((comp.rotation % 360) + 360) % 360) as Rotation;
  let rx = fx;
  let ry = fy;
  if (rot === 90) {
    rx = -fy;
    ry = fx;
  } else if (rot === 180) {
    rx = -fx;
    ry = -fy;
  } else if (rot === 270) {
    rx = fy;
    ry = -fx;
  }
  return { x: comp.x + rx, y: comp.y + ry };
}

export function getPinWorldPos(comp: ComponentInstance, pin: PinDef): Point {
  return localToWorld(comp, pin.dx, pin.dy);
}

export function getPinWorldSide(comp: ComponentInstance, pin: PinDef): PinSide {
  let side = pin.side;
  if (comp.flipX) {
    if (side === 'left') side = 'right';
    else if (side === 'right') side = 'left';
  }
  if (comp.flipY) {
    if (side === 'top') side = 'bottom';
    else if (side === 'bottom') side = 'top';
  }
  const steps = Math.round((((comp.rotation % 360) + 360) % 360) / 90) % 4;
  const order: PinSide[] = ['right', 'bottom', 'left', 'top'];
  const idx = order.indexOf(side);
  return order[(idx + steps) % 4];
}

export function getComponentBodySize(comp: ComponentInstance): { width: number; height: number } {
  const entry = COMPONENT_CATALOG[comp.type];
  if (comp.type === 'TEXT_LABEL') {
    const textLen = Math.max(4, (comp.value || comp.refDes || 'Text').length);
    return { width: Math.max(80, Math.min(280, textLen * 9 + 20)), height: 28 };
  }
  return { width: entry.width, height: entry.height };
}

/** World-space bounding box of the component body (for hit testing & A* routing obstacle avoidance) */
export function getComponentBounds(comp: ComponentInstance): Rect {
  const { width, height } = getComponentBodySize(comp);
  const rotated = comp.rotation === 90 || comp.rotation === 270;
  const w = rotated ? height : width;
  const h = rotated ? width : height;
  // Slightly tighter obstacle body box so wires can attach cleanly at outer pin endpoints
  return {
    x: comp.x - w / 2,
    y: comp.y - h / 2,
    width: w,
    height: h,
  };
}

/** Tighter obstacle box used by A* router so pins at the boundary are never blocked */
export function getComponentObstacleBounds(comp: ComponentInstance): Rect | null {
  if (
    comp.type === 'PORT' ||
    comp.type === 'NET_LABEL' ||
    comp.type === 'TEXT_LABEL' ||
    comp.type === 'CURRENT_ARROW'
  ) {
    return null;
  }
  const b = getComponentBounds(comp);
  const insetX = Math.min(12, b.width * 0.2);
  const insetY = Math.min(12, b.height * 0.2);
  return {
    x: b.x + insetX,
    y: b.y + insetY,
    width: Math.max(8, b.width - insetX * 2),
    height: Math.max(8, b.height - insetY * 2),
  };
}

/** Generate next automatic RefDes like R_1, R_2, C_1, U_1 */
export function nextRefDes(type: ComponentType, existing: ComponentInstance[]): string {
  const entry = COMPONENT_CATALOG[type];
  const prefix = entry.refPrefix;
  if (!prefix) return '';
  if (
    type === 'GND' ||
    type === 'GND_CHASSIS' ||
    type === 'VCC' ||
    type === 'PORT' ||
    type === 'NET_LABEL' ||
    type === 'TEXT_LABEL' ||
    type === 'VOLTMETER' ||
    type === 'AMMETER'
  ) {
    return prefix;
  }
  if (type === 'CURRENT_ARROW') {
    let n = 1;
    const used = new Set(existing.map((c) => c.refDes));
    while (used.has(`I_${n}`)) n++;
    return `I_${n}`;
  }
  const used = new Set(existing.map((c) => c.refDes));
  let n = 1;
  while (used.has(`${prefix}_${n}`) || used.has(`${prefix}${n}`)) {
    n++;
  }
  return `${prefix}_${n}`;
}

export function getCompatibleReplacementTypes(type: ComponentType): ComponentType[] {
  const entry = COMPONENT_CATALOG[type];
  if (entry.isTwoTerminal) {
    return (Object.keys(COMPONENT_CATALOG) as ComponentType[]).filter(
      (t) => t !== type && Boolean(COMPONENT_CATALOG[t].isTwoTerminal),
    );
  }
  if (type === 'BJT_NPN' || type === 'BJT_PNP' || type === 'MOSFET_N' || type === 'MOSFET_P') {
    return (['BJT_NPN', 'BJT_PNP', 'MOSFET_N', 'MOSFET_P'] as ComponentType[]).filter(
      (t) => t !== type,
    );
  }
  if (
    type === 'LOGIC_AND' ||
    type === 'LOGIC_OR' ||
    type === 'LOGIC_NAND' ||
    type === 'LOGIC_NOR' ||
    type === 'LOGIC_XOR'
  ) {
    return (
      ['LOGIC_AND', 'LOGIC_OR', 'LOGIC_NAND', 'LOGIC_NOR', 'LOGIC_XOR'] as ComponentType[]
    ).filter((t) => t !== type);
  }
  if (type === 'LOGIC_NOT' || type === 'LOGIC_BUF') {
    return [type === 'LOGIC_NOT' ? 'LOGIC_BUF' : 'LOGIC_NOT'];
  }
  if (type === 'GND' || type === 'GND_CHASSIS') {
    return [type === 'GND' ? 'GND_CHASSIS' : 'GND'];
  }
  return [];
}
