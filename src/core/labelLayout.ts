import { getComponentBounds } from './catalog';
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

/**
 * Compute deterministic world-space label placements (RefDes & Value)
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

  if (comp.type === 'CTRL_BLOCK' || comp.type === 'CTRL_GAIN') {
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
  } else if (comp.type === 'VCC') {
    resolvedPos = 'top';
  } else if (comp.type === 'PORT') {
    resolvedPos = 'left';
  } else if (comp.type === 'NET_LABEL' || comp.type === 'CURRENT_ARROW') {
    resolvedPos = 'top';
  } else if (
    comp.type === 'DC_VOLTAGE' ||
    comp.type === 'AC_VOLTAGE' ||
    comp.type === 'CURRENT_SOURCE' ||
    comp.type === 'DEP_VOLTAGE' ||
    comp.type === 'DEP_CURRENT'
  ) {
    resolvedPos = isVertical ? 'top' : 'left';
  } else if (
    comp.type === 'BJT_NPN' ||
    comp.type === 'BJT_PNP' ||
    comp.type === 'MOSFET_N' ||
    comp.type === 'MOSFET_P'
  ) {
    resolvedPos = comp.flipX ? 'left' : 'right';
  } else {
    resolvedPos = isVertical ? 'right' : 'top';
  }

  // Tight offsets around visual symbol edges
  const padX =
    comp.type === 'PORT' || comp.type === 'NET_LABEL'
      ? 10
      : comp.type === 'DC_VOLTAGE' ||
          comp.type === 'AC_VOLTAGE' ||
          comp.type === 'CURRENT_SOURCE' ||
          comp.type === 'DEP_VOLTAGE' ||
          comp.type === 'DEP_CURRENT'
        ? 28
        : bounds.width / 2 + 6;
  const padY =
    comp.type === 'PORT' || comp.type === 'NET_LABEL'
      ? 14
      : comp.type === 'VCC'
        ? 14
        : comp.type === 'CURRENT_ARROW'
          ? 12
          : bounds.height / 2 + 4;

  const lineGap = 14;
  const out: PlacedText[] = [];

  if (resolvedPos === 'top') {
    const baseY = comp.y - padY - (lines.length - 1) * lineGap;
    lines.forEach((l, idx) => {
      out.push({
        text: l.text,
        x: comp.x,
        y: baseY + idx * lineGap,
        align: 'center',
        fontSize: 12.5,
        italic: l.italic,
        bold: false,
      });
    });
  } else if (resolvedPos === 'bottom') {
    const baseY = comp.y + padY + 8;
    lines.forEach((l, idx) => {
      out.push({
        text: l.text,
        x: comp.x,
        y: baseY + idx * lineGap,
        align: 'center',
        fontSize: 12.5,
        italic: l.italic,
        bold: false,
      });
    });
  } else if (resolvedPos === 'right') {
    const startY = comp.y - ((lines.length - 1) * lineGap) / 2;
    lines.forEach((l, idx) => {
      out.push({
        text: l.text,
        x: comp.x + padX,
        y: startY + idx * lineGap,
        align: 'left',
        fontSize: 12.5,
        italic: l.italic,
        bold: false,
      });
    });
  } else {
    // left
    const startY = comp.y - ((lines.length - 1) * lineGap) / 2;
    lines.forEach((l, idx) => {
      out.push({
        text: l.text,
        x: comp.x - padX,
        y: startY + idx * lineGap,
        align: 'right',
        fontSize: 12.5,
        italic: l.italic,
        bold: false,
      });
    });
  }

  return out;
}
