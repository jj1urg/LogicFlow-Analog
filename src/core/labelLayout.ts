import { getComponentBounds } from './catalog';
import { measureMathLabelBox } from './mathLabel';
import { ComponentInstance, LabelPosition } from './types';

export interface PlacedText {
  text: string;
  x: number;
  y: number;
  align: 'left' | 'center' | 'right';
  fontSize: number;
  italic: boolean;
  bold: boolean;
}

const SOURCE_TYPES = new Set([
  'DC_VOLTAGE',
  'BATTERY',
  'AC_VOLTAGE',
  'PULSE_SOURCE',
  'CURRENT_SOURCE',
  'DEP_VOLTAGE',
  'DEP_CURRENT',
]);

const TRANSISTOR_TYPES = new Set([
  'BJT_NPN',
  'BJT_PNP',
  'MOSFET_N',
  'MOSFET_P',
  'JFET_N',
  'JFET_P',
]);

/**
 * Compute deterministic world-space label placements (RefDes & Value)
 * supporting all 8 compass neighbors around a component,
 * shared identically by Canvas 2D rendering and publication SVG export.
 */
export function computeComponentLabels(comp: ComponentInstance): PlacedText[] {
  const pos: LabelPosition = comp.props.labelPosition ?? 'auto';
  if (pos === 'hidden') return [];

  // Special inside-body components
  if (comp.type === 'TEXT_LABEL') {
    const txt = comp.value || comp.refDes;
    if (!txt) return [];
    return [
      {
        text: txt,
        x: comp.x,
        y: comp.y,
        align: 'center',
        fontSize: comp.props.fontSize ?? 14,
        italic: false,
        bold: false,
      },
    ];
  }

  if (comp.type === 'CTRL_BLOCK' || comp.type === 'CTRL_INTEGRATOR' || comp.type === 'CTRL_GAIN') {
    const txt = comp.value || comp.refDes;
    if (!txt) return [];
    return [
      {
        text: txt,
        x: comp.type === 'CTRL_GAIN' ? comp.x - 4 : comp.x,
        y: comp.y,
        align: 'center',
        fontSize: 13.5,
        italic: true,
        bold: false,
      },
    ];
  }

  const lines: { text: string; italic: boolean }[] = [];
  if ((comp.props.showRefDes ?? true) && comp.refDes.trim()) {
    lines.push({ text: comp.refDes.trim(), italic: true });
  }
  if ((comp.props.showValue ?? true) && comp.value.trim()) {
    lines.push({ text: comp.value.trim(), italic: false });
  }
  if (lines.length === 0) return [];

  const bounds = getComponentBounds(comp);
  const isVertical = comp.rotation === 90 || comp.rotation === 270;

  let resolvedPos: Exclude<LabelPosition, 'auto' | 'hidden'>;
  if (pos !== 'auto') {
    resolvedPos = pos;
  } else if (comp.type === 'VCC' || comp.type === 'TEST_POINT') {
    resolvedPos = 'top';
  } else if (comp.type === 'PORT') {
    resolvedPos = 'left';
  } else if (comp.type === 'NET_LABEL' || comp.type === 'CURRENT_ARROW') {
    resolvedPos = 'top';
  } else if (comp.type === 'VOLTAGE_ARROW') {
    resolvedPos = isVertical ? 'top' : 'right';
  } else if (SOURCE_TYPES.has(comp.type)) {
    resolvedPos = isVertical ? 'top' : 'left';
  } else if (TRANSISTOR_TYPES.has(comp.type)) {
    resolvedPos = comp.flipX ? 'left' : 'right';
  } else {
    resolvedPos = isVertical ? 'right' : 'top';
  }

  // Tight offsets around visual symbol edges
  const padX =
    comp.type === 'PORT' || comp.type === 'NET_LABEL' || comp.type === 'TEST_POINT'
      ? 10
      : comp.type === 'VOLTAGE_ARROW'
        ? bounds.width / 2 + 4
        : SOURCE_TYPES.has(comp.type)
          ? 28
          : bounds.width / 2 + 6;
  const padY =
    comp.type === 'PORT' || comp.type === 'NET_LABEL'
      ? 14
      : comp.type === 'TEST_POINT'
        ? 24
        : comp.type === 'VCC'
          ? 14
          : comp.type === 'CURRENT_ARROW'
            ? 12
            : comp.type === 'VOLTAGE_ARROW'
              ? bounds.height / 2 + 4
              : bounds.height / 2 + 4;

  // Compact diagonal anchor near symbol corners so labels hug the body without overlapping leads
  const diagX =
    comp.type === 'PORT' || comp.type === 'NET_LABEL' || comp.type === 'TEST_POINT'
      ? 8
      : Math.max(12, Math.min(padX - 4, bounds.width * 0.36 + 6));
  const diagY = Math.max(12, padY - 2);

  const fontSize = 12.5;
  const metrics = lines.map((l) => measureMathLabelBox(l.text, fontSize, { italic: l.italic }));
  const lineGap = lines.length >= 2 ? Math.max(14, metrics[0].descent + metrics[1].ascent + 3) : 14;
  const extraTopDescent =
    lines.length >= 1 ? Math.max(0, metrics[lines.length - 1].descent - fontSize * 0.55) : 0;
  const extraBotAscent = lines.length >= 1 ? Math.max(0, metrics[0].ascent - fontSize * 0.55) : 0;
  const out: PlacedText[] = [];

  const pushLines = (x: number, baseY: number, align: 'left' | 'center' | 'right') => {
    lines.forEach((l, idx) => {
      out.push({
        text: l.text,
        x,
        y: baseY + idx * lineGap,
        align,
        fontSize,
        italic: l.italic,
        bold: false,
      });
    });
  };

  switch (resolvedPos) {
    case 'top':
      pushLines(comp.x, comp.y - padY - extraTopDescent - (lines.length - 1) * lineGap, 'center');
      break;
    case 'bottom':
      pushLines(comp.x, comp.y + padY + 8 + extraBotAscent, 'center');
      break;
    case 'right':
      pushLines(comp.x + padX, comp.y - ((lines.length - 1) * lineGap) / 2, 'left');
      break;
    case 'left':
      pushLines(comp.x - padX, comp.y - ((lines.length - 1) * lineGap) / 2, 'right');
      break;
    case 'top-right':
      pushLines(
        comp.x + diagX,
        comp.y - diagY - extraTopDescent - (lines.length - 1) * lineGap,
        'left',
      );
      break;
    case 'top-left':
      pushLines(
        comp.x - diagX,
        comp.y - diagY - extraTopDescent - (lines.length - 1) * lineGap,
        'right',
      );
      break;
    case 'bottom-right':
      pushLines(comp.x + diagX, comp.y + diagY + 8 + extraBotAscent, 'left');
      break;
    case 'bottom-left':
      pushLines(comp.x - diagX, comp.y + diagY + 8 + extraBotAscent, 'right');
      break;
  }

  return out;
}
