import {
  getComponentObstacleBounds,
  getComponentPins,
  getPinWorldPos,
  getPinWorldSide,
  GRID_SIZE,
  snapToGrid,
} from './catalog';
import { ComponentInstance, PinRef, PinSide, Point, RouteMode, SheetDocument, Wire } from './types';

function pinRefKey(ref?: PinRef): string | null {
  return ref ? `${ref.componentId}:${ref.pinId}` : null;
}

export function getSegmentOrientation(a: Point, b: Point): 'h' | 'v' | 'diag' {
  if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) >= 0.5) return 'h';
  if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) >= 0.5) return 'v';
  return 'diag';
}

export function simplifyPolyline(pts: Point[]): Point[] {
  if (pts.length <= 2) return pts.slice();
  const dedup: Point[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = dedup[dedup.length - 1];
    if (Math.hypot(pts[i].x - prev.x, pts[i].y - prev.y) >= 0.5) {
      dedup.push({ x: pts[i].x, y: pts[i].y });
    }
  }
  if (dedup.length <= 2) return dedup;
  const out: Point[] = [dedup[0]];
  for (let i = 1; i < dedup.length - 1; i++) {
    const a = out[out.length - 1];
    const b = dedup[i];
    const c = dedup[i + 1];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) > 1e-3) {
      out.push(b);
    }
  }
  out.push(dedup[dedup.length - 1]);
  return out;
}

function pointOnWireSegments(pt: Point, wire: Wire, tol = 1.0): boolean {
  const pts = wire.points;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const minX = Math.min(a.x, b.x) - tol;
    const maxX = Math.max(a.x, b.x) + tol;
    const minY = Math.min(a.y, b.y) - tol;
    const maxY = Math.max(a.y, b.y) + tol;
    if (pt.x < minX || pt.x > maxX || pt.y < minY || pt.y > maxY) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) {
      if (Math.hypot(pt.x - a.x, pt.y - a.y) <= tol) return true;
      continue;
    }
    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
    if (Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy)) <= tol) return true;
  }
  return false;
}

function wiresShareJunction(a: Wire, b: Wire): boolean {
  if (a.points.length < 2 || b.points.length < 2) return false;
  if (
    pointOnWireSegments(a.points[0], b) ||
    pointOnWireSegments(a.points[a.points.length - 1], b)
  ) {
    return true;
  }
  return (
    pointOnWireSegments(b.points[0], a) || pointOnWireSegments(b.points[b.points.length - 1], a)
  );
}

function collectSameNetWireIds(
  wires: Wire[],
  from?: PinRef,
  to?: PinRef,
  netLabel?: string,
  ignoreWireId?: string,
): Set<string> {
  const sameIds = new Set<string>();
  const sameWires: Wire[] = [];
  const targetPins = new Set<string>();
  const targetLabels = new Set<string>();
  const fk = pinRefKey(from);
  const tk = pinRefKey(to);
  if (fk) targetPins.add(fk);
  if (tk) targetPins.add(tk);
  const normLabel = netLabel?.trim();
  if (normLabel) targetLabels.add(normLabel);
  if (targetPins.size === 0 && targetLabels.size === 0) return sameIds;

  let changed = true;
  while (changed) {
    changed = false;
    for (const w of wires) {
      if (w.id === ignoreWireId || sameIds.has(w.id)) continue;
      const wfk = pinRefKey(w.from);
      const wtk = pinRefKey(w.to);
      const wl = w.netLabel?.trim();
      let matches =
        (wfk !== null && targetPins.has(wfk)) ||
        (wtk !== null && targetPins.has(wtk)) ||
        (Boolean(wl) && targetLabels.has(wl!));
      if (!matches && sameWires.length > 0) {
        for (const sw of sameWires) {
          if (wiresShareJunction(w, sw)) {
            matches = true;
            break;
          }
        }
      }
      if (matches) {
        sameIds.add(w.id);
        sameWires.push(w);
        if (wfk) targetPins.add(wfk);
        if (wtk) targetPins.add(wtk);
        if (wl) targetLabels.add(wl);
        changed = true;
      }
    }
  }
  return sameIds;
}

function sideToOutDir(side?: PinSide): number {
  switch (side) {
    case 'right':
      return 0;
    case 'left':
      return 1;
    case 'bottom':
      return 2;
    case 'top':
      return 3;
    default:
      return 4;
  }
}

function sideToInDir(side?: PinSide): number {
  switch (side) {
    case 'left':
      return 0;
    case 'right':
      return 1;
    case 'top':
      return 2;
    case 'bottom':
      return 3;
    default:
      return 4;
  }
}

const SAME_NET_STEP_COST = 1.0;
const PARALLEL_ADJ_STEP_COST = 1.25;
const EMPTY_STEP_COST = 1.35;
const BEND_PENALTY = 2.4;
const FOREIGN_CROSSING_PENALTY = 2.2;
const FOREIGN_OVERLAP_PENALTY = 85;

export interface RouteOptions {
  startSide?: PinSide;
  endSide?: PinSide;
  routeMode: RouteMode;
  fromPin?: PinRef;
  toPin?: PinRef;
  netLabel?: string;
  ignoreWireId?: string;
  gridSize?: number;
}

/**
 * Obstacle-avoiding and wire-overlap-avoiding orthogonal A* router (ported from LogicFlow).
 * Produces crisp, minimum-bend right-angle schematic paths.
 */
export function routeWire(
  start: Point,
  end: Point,
  sheet: SheetDocument,
  options: RouteOptions,
): Point[] {
  const {
    startSide,
    endSide,
    routeMode,
    fromPin,
    toPin,
    netLabel,
    ignoreWireId,
    gridSize = GRID_SIZE,
  } = options;

  if (routeMode === 'free') {
    return simplifyPolyline([start, end]);
  }

  const g = gridSize;
  const gx0 = Math.round(start.x / g);
  const gy0 = Math.round(start.y / g);
  const gx1 = Math.round(end.x / g);
  const gy1 = Math.round(end.y / g);

  if (gx0 === gx1 && gy0 === gy1) {
    return simplifyPolyline([start, end]);
  }

  const margin = 8;
  let minGx = Math.min(gx0, gx1) - margin;
  let maxGx = Math.max(gx0, gx1) + margin;
  let minGy = Math.min(gy0, gy1) - margin;
  let maxGy = Math.max(gy0, gy1) + margin;

  // Include nearby component bounds so A* can cleanly route around them
  for (const comp of sheet.components) {
    const ob = getComponentObstacleBounds(comp);
    if (!ob) continue;
    const cx0 = Math.floor(ob.x / g);
    const cx1 = Math.ceil((ob.x + ob.width) / g);
    const cy0 = Math.floor(ob.y / g);
    const cy1 = Math.ceil((ob.y + ob.height) / g);
    if (cx1 >= minGx - 2 && cx0 <= maxGx + 2 && cy1 >= minGy - 2 && cy0 <= maxGy + 2) {
      minGx = Math.min(minGx, cx0 - 3);
      maxGx = Math.max(maxGx, cx1 + 3);
      minGy = Math.min(minGy, cy0 - 3);
      maxGy = Math.max(maxGy, cy1 + 3);
    }
  }

  const gridW = maxGx - minGx + 1;
  const gridH = maxGy - minGy + 1;
  if (gridW * gridH > 12000) {
    const midX = Math.round((gx0 + gx1) / 2) * g;
    return simplifyPolyline([start, { x: midX, y: start.y }, { x: midX, y: end.y }, end]);
  }

  const cellCount = gridW * gridH;
  const blockedArr = new Uint8Array(cellCount);
  const usedNodeArr = new Uint8Array(cellCount);
  const usedHorizArr = new Uint8Array(cellCount);
  const usedVertArr = new Uint8Array(cellCount);

  for (const comp of sheet.components) {
    const ob = getComponentObstacleBounds(comp);
    if (!ob) continue;
    const x0 = Math.max(minGx, Math.floor(ob.x / g));
    const x1 = Math.min(maxGx, Math.ceil((ob.x + ob.width) / g));
    const y0 = Math.max(minGy, Math.floor(ob.y / g));
    const y1 = Math.min(maxGy, Math.ceil((ob.y + ob.height) / g));
    for (let y = y0; y <= y1; y++) {
      const row = (y - minGy) * gridW;
      for (let x = x0; x <= x1; x++) {
        blockedArr[row + (x - minGx)] = 1;
      }
    }
  }

  // Never block start or end cells
  blockedArr[(gy0 - minGy) * gridW + (gx0 - minGx)] = 0;
  blockedArr[(gy1 - minGy) * gridW + (gx1 - minGx)] = 0;

  const sameNetWireIds = collectSameNetWireIds(sheet.wires, fromPin, toPin, netLabel, ignoreWireId);

  for (const wire of sheet.wires) {
    if (wire.id === ignoreWireId) continue;
    const flag = sameNetWireIds.has(wire.id) ? 2 : 1;
    for (let i = 0; i < wire.points.length - 1; i++) {
      const a = wire.points[i];
      const b = wire.points[i + 1];
      const ax = Math.round(a.x / g);
      const ay = Math.round(a.y / g);
      const bx = Math.round(b.x / g);
      const by = Math.round(b.y / g);
      if (ax === bx && ax >= minGx && ax <= maxGx) {
        const yMin = Math.max(minGy, Math.min(ay, by));
        const yMax = Math.min(maxGy, Math.max(ay, by));
        const lx = ax - minGx;
        for (let y = yMin; y < yMax; y++) {
          const idx = (y - minGy) * gridW + lx;
          usedVertArr[idx] |= flag;
          usedNodeArr[idx] |= flag;
        }
      } else if (ay === by && ay >= minGy && ay <= maxGy) {
        const xMin = Math.max(minGx, Math.min(ax, bx));
        const xMax = Math.min(maxGx, Math.max(ax, bx));
        const row = (ay - minGy) * gridW;
        for (let x = xMin; x < xMax; x++) {
          const idx = row + (x - minGx);
          usedHorizArr[idx] |= flag;
          usedNodeArr[idx] |= flag;
        }
      }
    }
  }

  const totalStates = cellCount * 5;
  const bestCost = new Float64Array(totalStates);
  bestCost.fill(Infinity);
  const parentState = new Int32Array(totalStates);
  parentState.fill(-1);

  const heapState: number[] = [];
  const heapF: number[] = [];
  const heapG: number[] = [];

  const heapPush = (st: number, gCost: number, fCost: number) => {
    let i = heapState.length;
    heapState.push(st);
    heapG.push(gCost);
    heapF.push(fCost);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapF[p] <= fCost) break;
      heapState[i] = heapState[p];
      heapG[i] = heapG[p];
      heapF[i] = heapF[p];
      i = p;
    }
    heapState[i] = st;
    heapG[i] = gCost;
    heapF[i] = fCost;
  };

  const heapPop = (): { st: number; gCost: number } => {
    const topSt = heapState[0];
    const topG = heapG[0];
    const lastIdx = heapState.length - 1;
    const lastSt = heapState.pop()!;
    const lastG = heapG.pop()!;
    const lastF = heapF.pop()!;
    if (lastIdx > 0) {
      let i = 0;
      const len = heapState.length;
      while (true) {
        const l = (i << 1) + 1;
        const r = l + 1;
        let smallest = i;
        if (l < len && heapF[l] < (smallest === i ? lastF : heapF[smallest])) smallest = l;
        if (r < len && heapF[r] < (smallest === i ? lastF : heapF[smallest])) smallest = r;
        if (smallest === i) break;
        heapState[i] = heapState[smallest];
        heapG[i] = heapG[smallest];
        heapF[i] = heapF[smallest];
        i = smallest;
      }
      heapState[i] = lastSt;
      heapG[i] = lastG;
      heapF[i] = lastF;
    }
    return { st: topSt, gCost: topG };
  };

  const dxArr = [1, -1, 0, 0];
  const dyArr = [0, 0, 1, -1];
  const startCell = (gy0 - minGy) * gridW + (gx0 - minGx);
  const goalCell = (gy1 - minGy) * gridW + (gx1 - minGx);
  const initDir = sideToOutDir(startSide);
  const endArrivalDir = sideToInDir(endSide);
  const startState = startCell * 5 + initDir;
  bestCost[startState] = 0;
  heapPush(startState, 0, Math.abs(gx1 - gx0) + Math.abs(gy1 - gy0));

  let foundState = -1;
  let expanded = 0;
  const MAX_EXPAND = 8000;

  while (heapState.length > 0 && expanded < MAX_EXPAND) {
    const { st, gCost } = heapPop();
    if (gCost > bestCost[st]) continue;
    expanded++;

    const cell = Math.trunc(st / 5);
    if (cell === goalCell) {
      foundState = st;
      break;
    }
    const curDir = st - cell * 5;
    const ly = Math.trunc(cell / gridW);
    const lx = cell - ly * gridW;

    for (let d = 0; d < 4; d++) {
      const nlx = lx + dxArr[d];
      const nly = ly + dyArr[d];
      if (nlx < 0 || nlx >= gridW || nly < 0 || nly >= gridH) continue;

      const nCell = nly * gridW + nlx;
      const isHorizStep = d === 0 || d === 1;
      const segIdx = d === 0 || d === 2 ? cell : nCell;
      const segFlag = isHorizStep ? usedHorizArr[segIdx] : usedVertArr[segIdx];
      const sameNetSeg = segFlag === 2;
      const foreignSeg = (segFlag & 1) !== 0;

      let stepCost: number;
      if (sameNetSeg) {
        stepCost = SAME_NET_STEP_COST;
      } else if (!foreignSeg) {
        let adjForeign = false;
        if (isHorizStep) {
          if (ly > 0 && (usedHorizArr[segIdx - gridW] & 1) !== 0) adjForeign = true;
          else if (ly + 1 < gridH && (usedHorizArr[segIdx + gridW] & 1) !== 0) adjForeign = true;
        } else {
          if (lx > 0 && (usedVertArr[segIdx - 1] & 1) !== 0) adjForeign = true;
          else if (lx + 1 < gridW && (usedVertArr[segIdx + 1] & 1) !== 0) adjForeign = true;
        }
        stepCost = adjForeign ? PARALLEL_ADJ_STEP_COST : EMPTY_STEP_COST;
      } else {
        stepCost = EMPTY_STEP_COST;
      }

      if (curDir !== 4 && curDir !== d) {
        stepCost += d === (curDir ^ 1) ? BEND_PENALTY * 2 : BEND_PENALTY;
      }
      if (nCell === goalCell && endArrivalDir !== 4 && d !== endArrivalDir) {
        stepCost += d === (endArrivalDir ^ 1) ? BEND_PENALTY * 2 : BEND_PENALTY;
      }
      if (blockedArr[nCell]) stepCost += 240;
      if (foreignSeg) stepCost += FOREIGN_OVERLAP_PENALTY;
      else if (!sameNetSeg && (usedNodeArr[nCell] & 1) !== 0) stepCost += FOREIGN_CROSSING_PENALTY;

      const ng = gCost + stepCost;
      const nState = nCell * 5 + d;
      if (bestCost[nState] <= ng) continue;
      bestCost[nState] = ng;
      parentState[nState] = st;
      const h = Math.abs(gx1 - (nlx + minGx)) + Math.abs(gy1 - (nly + minGy));
      heapPush(nState, ng, ng + h);
    }
  }

  if (foundState !== -1) {
    const gridPts: Point[] = [];
    let curSt = foundState;
    while (curSt !== -1) {
      const cell = Math.trunc(curSt / 5);
      const ly = Math.trunc(cell / gridW);
      const lx = cell - ly * gridW;
      gridPts.push({ x: (lx + minGx) * g, y: (ly + minGy) * g });
      curSt = parentState[curSt];
    }
    gridPts.reverse();
    return simplifyPolyline([start, ...gridPts, end]);
  }

  const midX = Math.round((gx0 + gx1) / 2) * g;
  return simplifyPolyline([start, { x: midX, y: start.y }, { x: midX, y: end.y }, end]);
}

function findPinInfo(
  components: ComponentInstance[],
  ref?: PinRef,
): { pos: Point; side: PinSide } | null {
  if (!ref) return null;
  const comp = components.find((c) => c.id === ref.componentId);
  if (!comp) return null;
  const pin = getComponentPins(comp).find((p) => p.id === ref.pinId);
  if (!pin) return null;
  return { pos: getPinWorldPos(comp, pin), side: getPinWorldSide(comp, pin) };
}

/** Reroute all wires connected to any of `movedComponentIds` */
export function rerouteWiresForComponents(
  sheet: SheetDocument,
  movedComponentIds: Set<string>,
  routeMode: RouteMode,
  gridSize = GRID_SIZE,
): Wire[] {
  let workingWires = sheet.wires.map((w) => ({ ...w, points: w.points.map((p) => ({ ...p })) }));

  for (let i = 0; i < workingWires.length; i++) {
    const w = workingWires[i];
    const touchesFrom = Boolean(w.from && movedComponentIds.has(w.from.componentId));
    const touchesTo = Boolean(w.to && movedComponentIds.has(w.to.componentId));
    if (!touchesFrom && !touchesTo) continue;

    const fromInfo = findPinInfo(sheet.components, w.from);
    const toInfo = findPinInfo(sheet.components, w.to);
    const startPt = fromInfo?.pos ?? w.points[0];
    const endPt = toInfo?.pos ?? w.points[w.points.length - 1];

    const newPts = routeWire(
      startPt,
      endPt,
      { ...sheet, wires: workingWires },
      {
        startSide: fromInfo?.side,
        endSide: toInfo?.side,
        routeMode,
        fromPin: w.from,
        toPin: w.to,
        netLabel: w.netLabel,
        ignoreWireId: w.id,
        gridSize,
      },
    );
    workingWires[i] = { ...w, points: newPts, manual: false };
  }
  return workingWires;
}

/**
 * Find electrical junction solder dots where 3+ wire branches meet (T-junctions & cross-junctions).
 */
export function findWireJunctions(wires: Wire[]): { x: number; y: number; wireId: string }[] {
  const junctions: { x: number; y: number; wireId: string }[] = [];
  const seen = new Set<string>();
  const EPS = 3;

  const isEndpoint = (pt: Point, wire: Wire): boolean =>
    Math.hypot(pt.x - wire.points[0].x, pt.y - wire.points[0].y) <= EPS ||
    Math.hypot(
      pt.x - wire.points[wire.points.length - 1].x,
      pt.y - wire.points[wire.points.length - 1].y,
    ) <= EPS;

  const checkCandidate = (pt: Point, wireId: string) => {
    const key = `${Math.round(pt.x)},${Math.round(pt.y)}`;
    if (seen.has(key)) return;
    let branches = 0;
    for (const w of wires) {
      if (w.points.length < 2) continue;
      if (isEndpoint(pt, w)) {
        branches += 1;
      } else if (pointOnWireSegments(pt, w, EPS)) {
        branches += 2;
      }
      if (branches >= 3) break;
    }
    if (branches >= 3) {
      seen.add(key);
      junctions.push({ x: pt.x, y: pt.y, wireId });
    }
  };

  for (const w of wires) {
    if (w.points.length < 2) continue;
    checkCandidate(w.points[0], w.id);
    checkCandidate(w.points[w.points.length - 1], w.id);
    for (let vi = 1; vi < w.points.length - 1; vi++) {
      checkCandidate(w.points[vi], w.id);
    }
  }
  return junctions;
}

export interface WireCrossing {
  x: number;
  y: number;
  horizWireId: string;
  vertWireId: string;
}

/**
 * Find non-connected orthogonal wire crossings (for optional semicircular bridge hops).
 */
export function findWireCrossings(wires: Wire[]): WireCrossing[] {
  const crossings: WireCrossing[] = [];
  const junctionSet = new Set(
    findWireJunctions(wires).map((j) => `${Math.round(j.x)},${Math.round(j.y)}`),
  );

  const hSegs: { wireId: string; y: number; xMin: number; xMax: number }[] = [];
  const vSegs: { wireId: string; x: number; yMin: number; yMax: number }[] = [];

  for (const w of wires) {
    for (let i = 0; i < w.points.length - 1; i++) {
      const a = w.points[i];
      const b = w.points[i + 1];
      if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) >= 4) {
        hSegs.push({ wireId: w.id, y: a.y, xMin: Math.min(a.x, b.x), xMax: Math.max(a.x, b.x) });
      } else if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) >= 4) {
        vSegs.push({ wireId: w.id, x: a.x, yMin: Math.min(a.y, b.y), yMax: Math.max(a.y, b.y) });
      }
    }
  }

  const seen = new Set<string>();
  const MARGIN = 4;
  for (const h of hSegs) {
    for (const v of vSegs) {
      if (h.wireId === v.wireId) continue;
      if (
        v.x > h.xMin + MARGIN &&
        v.x < h.xMax - MARGIN &&
        h.y > v.yMin + MARGIN &&
        h.y < v.yMax - MARGIN
      ) {
        const key = `${Math.round(v.x)},${Math.round(h.y)}`;
        if (junctionSet.has(key) || seen.has(key)) continue;
        seen.add(key);
        crossings.push({ x: v.x, y: h.y, horizWireId: h.wireId, vertWireId: v.wireId });
      }
    }
  }
  return crossings;
}

export function inferWireEndOutwardSide(
  points: Point[],
  end: 'start' | 'end',
): PinSide | undefined {
  if (points.length < 2) return undefined;
  const tip = end === 'start' ? points[0] : points[points.length - 1];
  const neighbor = end === 'start' ? points[1] : points[points.length - 2];
  const dx = tip.x - neighbor.x;
  const dy = tip.y - neighbor.y;
  if (Math.hypot(dx, dy) < 0.5) return undefined;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'bottom' : 'top';
}

export function dragWireSegment(
  origPoints: Point[],
  segIndex: number,
  targetWorld: Point,
  routeMode: RouteMode,
  gridSize = GRID_SIZE,
): Point[] {
  if (origPoints.length < 2 || segIndex < 0 || segIndex >= origPoints.length - 1) {
    return origPoints.slice();
  }
  const pts = origPoints.map((p) => ({ x: p.x, y: p.y }));
  const a = pts[segIndex];
  const b = pts[segIndex + 1];
  const orient = getSegmentOrientation(a, b);
  const snap = routeMode === 'grid';

  if (orient === 'h') {
    const newY = snap ? snapToGrid(targetWorld.y, gridSize) : Math.round(targetWorld.y);
    const touchesStart = segIndex === 0;
    const touchesEnd = segIndex === pts.length - 2;
    const result: Point[] = [];
    for (let i = 0; i < pts.length; i++) {
      if (i === segIndex) {
        if (touchesStart) {
          result.push({ x: a.x, y: a.y });
          result.push({ x: a.x, y: newY });
        } else {
          result.push({ x: a.x, y: newY });
        }
      } else if (i === segIndex + 1) {
        if (touchesEnd) {
          result.push({ x: b.x, y: newY });
          result.push({ x: b.x, y: b.y });
        } else {
          result.push({ x: b.x, y: newY });
        }
      } else {
        result.push(pts[i]);
      }
    }
    return result;
  }

  if (orient === 'v') {
    const newX = snap ? snapToGrid(targetWorld.x, gridSize) : Math.round(targetWorld.x);
    const touchesStart = segIndex === 0;
    const touchesEnd = segIndex === pts.length - 2;
    const result: Point[] = [];
    for (let i = 0; i < pts.length; i++) {
      if (i === segIndex) {
        if (touchesStart) {
          result.push({ x: a.x, y: a.y });
          result.push({ x: newX, y: a.y });
        } else {
          result.push({ x: newX, y: a.y });
        }
      } else if (i === segIndex + 1) {
        if (touchesEnd) {
          result.push({ x: newX, y: b.y });
          result.push({ x: b.x, y: b.y });
        } else {
          result.push({ x: newX, y: b.y });
        }
      } else {
        result.push(pts[i]);
      }
    }
    return result;
  }

  const bend: Point = {
    x: snap ? snapToGrid(targetWorld.x, gridSize) : Math.round(targetWorld.x),
    y: snap ? snapToGrid(targetWorld.y, gridSize) : Math.round(targetWorld.y),
  };
  pts.splice(segIndex + 1, 0, bend);
  return pts;
}

export function dragWireWaypoint(
  origPoints: Point[],
  pointIndex: number,
  targetWorld: Point,
  routeMode: RouteMode,
  gridSize = GRID_SIZE,
): Point[] {
  if (pointIndex <= 0 || pointIndex >= origPoints.length - 1) {
    return origPoints.slice();
  }
  const pts = origPoints.map((p) => ({ x: p.x, y: p.y }));
  const nx = routeMode === 'grid' ? snapToGrid(targetWorld.x, gridSize) : Math.round(targetWorld.x);
  const ny = routeMode === 'grid' ? snapToGrid(targetWorld.y, gridSize) : Math.round(targetWorld.y);

  if (routeMode === 'free') {
    pts[pointIndex] = { x: nx, y: ny };
    return pts;
  }

  const prev = pts[pointIndex - 1];
  const cur = pts[pointIndex];
  const next = pts[pointIndex + 1];
  const prevOrient = getSegmentOrientation(prev, cur);
  const nextOrient = getSegmentOrientation(cur, next);

  const result: Point[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (i === pointIndex - 1) {
      if (i === 0) {
        result.push(prev);
        if (prevOrient === 'h') result.push({ x: prev.x, y: ny });
        else if (prevOrient === 'v') result.push({ x: nx, y: prev.y });
      } else {
        if (prevOrient === 'h') result.push({ x: prev.x, y: ny });
        else if (prevOrient === 'v') result.push({ x: nx, y: prev.y });
        else result.push(prev);
      }
    } else if (i === pointIndex) {
      result.push({ x: nx, y: ny });
    } else if (i === pointIndex + 1) {
      if (i === pts.length - 1) {
        if (nextOrient === 'h') result.push({ x: next.x, y: ny });
        else if (nextOrient === 'v') result.push({ x: nx, y: next.y });
        result.push(next);
      } else {
        if (nextOrient === 'h') result.push({ x: next.x, y: ny });
        else if (nextOrient === 'v') result.push({ x: nx, y: next.y });
        else result.push(next);
      }
    } else {
      result.push(pts[i]);
    }
  }
  return result;
}
