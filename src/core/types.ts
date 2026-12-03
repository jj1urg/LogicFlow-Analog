export type SymbolStandard = 'iec' | 'ieee' | 'jis-legacy';
export type CanvasTheme = 'paper' | 'dark';
export type CrossingStyle = 'straight' | 'bridge';
export type RouteMode = 'grid' | 'free';
export type InputMode = 'auto' | 'trackpad' | 'mouse';
export type PinSide = 'left' | 'right' | 'top' | 'bottom';
export type LabelPosition = 'auto' | 'top' | 'bottom' | 'left' | 'right' | 'hidden';
export type Rotation = 0 | 90 | 180 | 270;

export type ComponentCategory =
  | 'passive'
  | 'sources'
  | 'semiconductors'
  | 'analog_ic'
  | 'digital'
  | 'control'
  | 'annotation';

export type ComponentType =
  // Passive
  | 'RESISTOR'
  | 'POTENTIOMETER'
  | 'CAPACITOR'
  | 'CAPACITOR_POL'
  | 'INDUCTOR'
  | 'TRANSFORMER'
  | 'SWITCH_SPST'
  | 'FUSE'
  // Sources & Power
  | 'DC_VOLTAGE'
  | 'AC_VOLTAGE'
  | 'CURRENT_SOURCE'
  | 'DEP_VOLTAGE'
  | 'DEP_CURRENT'
  | 'GND'
  | 'GND_CHASSIS'
  | 'VCC'
  // Semiconductors
  | 'DIODE'
  | 'ZENER_DIODE'
  | 'LED'
  | 'SCHOTTKY_DIODE'
  | 'BJT_NPN'
  | 'BJT_PNP'
  | 'MOSFET_N'
  | 'MOSFET_P'
  // Analog ICs & Meters
  | 'OPAMP'
  | 'VOLTMETER'
  | 'AMMETER'
  // Digital Logic Gates (Optional)
  | 'LOGIC_AND'
  | 'LOGIC_OR'
  | 'LOGIC_NOT'
  | 'LOGIC_NAND'
  | 'LOGIC_NOR'
  | 'LOGIC_XOR'
  | 'LOGIC_BUF'
  // Control Theory Block Diagram (Optional)
  | 'CTRL_BLOCK'
  | 'CTRL_SUM'
  | 'CTRL_GAIN'
  // Wiring & Annotations
  | 'PORT'
  | 'NET_LABEL'
  | 'TEXT_LABEL'
  | 'CURRENT_ARROW';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PinDef {
  id: string;
  name: string;
  /** Local offset from component center BEFORE flip/rotation */
  dx: number;
  dy: number;
  /** Outward direction in local coords BEFORE flip/rotation */
  side: PinSide;
  /** Optional polarity hint for rendering/export */
  polarity?: '+' | '-' | 'none';
}

export interface PinRef {
  componentId: string;
  pinId: string;
}

export interface ComponentProps {
  labelPosition?: LabelPosition;
  showRefDes?: boolean;
  showValue?: boolean;
  standardOverride?: SymbolStandard;
  opampSwapInputs?: boolean;
  opampPowerPins?: boolean;
  switchClosed?: boolean;
  sumLeftSign?: '+' | '-';
  sumTopSign?: '+' | '-' | 'none';
  sumBottomSign?: '+' | '-' | 'none';
  fontSize?: number;
  filledPort?: boolean;
  vccStyle?: 'bar' | 'arrow' | 'circle';
  mosfetShowBulk?: boolean;
}

export interface ComponentInstance {
  id: string;
  type: ComponentType;
  x: number;
  y: number;
  rotation: Rotation;
  flipX?: boolean;
  flipY?: boolean;
  /** Designator / Symbol name, e.g. R_1, C_1, U_1, V_{DD} */
  refDes: string;
  /** Engineering value or expression, e.g. 10k\Omega, 100\mu F, G(s) */
  value: string;
  props: ComponentProps;
}

export interface Wire {
  id: string;
  from?: PinRef;
  to?: PinRef;
  points: Point[];
  netLabel?: string;
  manual?: boolean;
  arrow?: 'none' | 'forward' | 'backward';
}

export interface SheetDocument {
  id: string;
  name: string;
  components: ComponentInstance[];
  wires: Wire[];
}

export interface ProjectSettings {
  standard: SymbolStandard;
  canvasTheme: CanvasTheme;
  routeMode: RouteMode;
  crossingStyle: CrossingStyle;
  gridSize: number;
  showGrid: boolean;
  showPinDots: boolean;
  inputMode: InputMode;
}

export interface ProjectDocument {
  version: number;
  name: string;
  activeSheetId: string | null;
  openTabIds?: string[];
  sheets: Record<string, SheetDocument>;
  settings: ProjectSettings;
}

export interface SvgExportOptions {
  standard: SymbolStandard;
  transparentBackground: boolean;
  backgroundColor: string;
  strokeColor: string;
  strokeWidth: number;
  padding: number;
  crossingStyle: CrossingStyle;
  fontFamily: 'serif' | 'sans';
  scale: number;
}

export interface CodeExportOptions {
  standard: SymbolStandard;
  standalone: boolean;
  crossingStyle: CrossingStyle;
  unitScaleCm: number;
}
