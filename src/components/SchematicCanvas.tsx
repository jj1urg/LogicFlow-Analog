import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Mouse, Sparkles, Touchpad, ZoomIn, ZoomOut } from 'lucide-react';
import {
  componentsInRect,
  computeWheelPanVelocity,
  FloatingWireEndHit,
  hitTestComponent,
  hitTestFloatingWireEnd,
  hitTestPin,
  hitTestWire,
  hitTestWireHandle,
  PinHit,
  projectPointToSegment,
  screenToWorld,
  stepInertiaVelocity,
  Viewport,
  WheelPanSample,
  WireHandleHit,
  WireHit,
  wiresInRect,
} from '../canvas/hitTest';
import { renderSchematicCanvas } from '../canvas/renderer';
import {
  COMPONENT_CATALOG,
  getComponentBounds,
  getPinWorldSide,
  GRID_SIZE,
  snapToGrid,
} from '../core/catalog';
import {
  dragWireSegment,
  dragWireWaypoint,
  inferWireEndOutwardSide,
  routeWire,
  simplifyPolyline,
} from '../core/routing';
import {
  ComponentInstance,
  ComponentType,
  InputMode,
  PinRef,
  PinSide,
  Point,
  ProjectDocument,
  SheetDocument,
  Wire,
} from '../core/types';
import { DragComponentPayload } from './ComponentPalette';
import { ContextMenuState } from './ContextMenu';

interface SchematicCanvasProps {
  project: ProjectDocument;
  sheet: SheetDocument;
  selectedComponentIds: Set<string>;
  selectedWireIds: Set<string>;
  onSelect: (comps: Set<string>, wires: Set<string>) => void;
  onAddComponentAt: (type: ComponentType, x: number, y: number) => void;
  onReplaceComponent: (id: string, type: ComponentType) => void;
  onMoveComponents: (positions: Map<string, Point>, recordHistory: boolean) => void;
  onAddWire: (
    startPt: Point,
    endPt: Point,
    from?: PinRef,
    to?: PinRef,
    startSide?: PinSide,
    endSide?: PinSide,
    customPoints?: Point[],
  ) => void;
  onExtendFloatingWire: (
    wireId: string,
    end: 'start' | 'end',
    targetPt: Point,
    targetPin?: PinRef,
    targetSide?: PinSide,
    customPoints?: Point[],
    targetFloatingEnd?: { wireId: string; end: 'start' | 'end' },
  ) => void;
  onUpdateWirePoints: (wireId: string, points: Point[], recordHistory: boolean) => void;
  onQuickEditWireLabel: (wire: Wire) => void;
  onOpenContextMenu: (menu: ContextMenuState) => void;
  onChangeInputMode: (mode: InputMode) => void;
  draggingComponent: DragComponentPayload | null;
  dragCursor: { x: number; y: number } | null;
  onDropComplete: () => void;
  viewportRef: React.MutableRefObject<Viewport>;
  fitTrigger: number;
}

interface WiringSession {
  startPt: Point;
  fromPin?: PinRef;
  startSide?: PinSide;
  extendingWire?: { wireId: string; end: 'start' | 'end' };
  waypoints: Point[];
}

export const SchematicCanvas: React.FC<SchematicCanvasProps> = ({
  project,
  sheet,
  selectedComponentIds,
  selectedWireIds,
  onSelect,
  onAddComponentAt,
  onReplaceComponent,
  onMoveComponents,
  onAddWire,
  onExtendFloatingWire,
  onUpdateWirePoints,
  onQuickEditWireLabel,
  onOpenContextMenu,
  onChangeInputMode,
  draggingComponent,
  dragCursor,
  onDropComplete,
  viewportRef,
  fitTrigger,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [vp, setVp] = useState<Viewport>({ x: 60, y: 40, zoom: 1.15 });
  const vpRef = useRef(vp);
  vpRef.current = vp;
  viewportRef.current = vp;

  const [hoveredPin, setHoveredPin] = useState<PinHit | null>(null);
  const [hoveredFloatingEnd, setHoveredFloatingEnd] = useState<FloatingWireEndHit | null>(null);
  const [hoveredCompId, setHoveredCompId] = useState<string | null>(null);
  const [hoveredWire, setHoveredWire] = useState<WireHit | null>(null);
  const [hoveredWireHandle, setHoveredWireHandle] = useState<WireHandleHit | null>(null);
  const [wiring, setWiring] = useState<WiringSession | null>(null);
  const [cursorWorld, setCursorWorld] = useState<Point>({ x: 0, y: 0 });
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(
    null,
  );
  const [spaceDown, setSpaceDown] = useState(false);
  const [dragGhostWorld, setDragGhostWorld] = useState<Point | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 600 });

  const coordsRef = useRef<HTMLSpanElement>(null);
  const sheetViewportsRef = useRef<Map<string, Viewport>>(new Map());

  // Pan/drag interaction refs
  const panDragRef = useRef<{ startScreen: Point; startVp: Viewport } | null>(null);
  const compDragRef = useRef<{
    startWorld: Point;
    origPositions: Map<string, Point>;
    moved: boolean;
  } | null>(null);
  const wireDragRef = useRef<{
    wireId: string;
    kind: 'vertex' | 'segment';
    index: number;
    origPoints: Point[];
    moved: boolean;
  } | null>(null);
  const marqueeRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  // Wheel inertial panning refs
  const wheelSamplesRef = useRef<WheelPanSample[]>([]);
  const wheelInertiaTimerRef = useRef<number | null>(null);
  const inertiaVelRef = useRef<Point>({ x: 0, y: 0 });
  const inertiaRafRef = useRef<number | null>(null);

  const stopInertia = useCallback(() => {
    inertiaVelRef.current = { x: 0, y: 0 };
    if (inertiaRafRef.current !== null) {
      cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = null;
    }
    if (wheelInertiaTimerRef.current !== null) {
      window.clearTimeout(wheelInertiaTimerRef.current);
      wheelInertiaTimerRef.current = null;
    }
  }, []);

  const startInertia = useCallback(
    (vx: number, vy: number) => {
      stopInertia();
      inertiaVelRef.current = { x: vx, y: vy };
      let lastT = performance.now();
      const tick = (now: number) => {
        const dt = now - lastT;
        lastT = now;
        const step = stepInertiaVelocity(inertiaVelRef.current.x, inertiaVelRef.current.y, dt);
        inertiaVelRef.current = { x: step.vx, y: step.vy };
        if (Math.abs(step.dx) > 0.01 || Math.abs(step.dy) > 0.01) {
          setVp((cur) => ({ ...cur, x: cur.x + step.dx, y: cur.y + step.dy }));
        }
        if (step.active) {
          inertiaRafRef.current = requestAnimationFrame(tick);
        } else {
          inertiaRafRef.current = null;
        }
      };
      inertiaRafRef.current = requestAnimationFrame(tick);
    },
    [stopInertia],
  );

  // Fit circuit to viewport
  const fitToView = useCallback(() => {
    stopInertia();
    const container = containerRef.current;
    if (!container) return;
    const w = container.clientWidth || 800;
    const h = container.clientHeight || 600;
    if (sheet.components.length === 0 && sheet.wires.length === 0) {
      setVp({ x: 80, y: 60, zoom: 1.15 });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of sheet.components) {
      const b = getComponentBounds(c);
      minX = Math.min(minX, b.x - 24);
      minY = Math.min(minY, b.y - 24);
      maxX = Math.max(maxX, b.x + b.width + 24);
      maxY = Math.max(maxY, b.y + b.height + 24);
    }
    for (const wire of sheet.wires) {
      for (const p of wire.points) {
        minX = Math.min(minX, p.x - 16);
        minY = Math.min(minY, p.y - 16);
        maxX = Math.max(maxX, p.x + 16);
        maxY = Math.max(maxY, p.y + 16);
      }
    }
    const contentW = Math.max(120, maxX - minX);
    const contentH = Math.max(120, maxY - minY);
    const pad = 72;
    const zoom = Math.max(
      0.35,
      Math.min(1.6, Math.min((w - pad * 2) / contentW, (h - pad * 2) / contentH)),
    );
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setVp({ x: w / 2 - cx * zoom, y: h / 2 - cy * zoom, zoom });
  }, [sheet, stopInertia]);

  // Fit on trigger or first time visiting a sheet
  const prevSheetIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevSheetIdRef.current && prevSheetIdRef.current !== sheet.id) {
      sheetViewportsRef.current.set(prevSheetIdRef.current, vpRef.current);
      setWiring(null);
    }
    if (prevSheetIdRef.current !== sheet.id) {
      prevSheetIdRef.current = sheet.id;
      const saved = sheetViewportsRef.current.get(sheet.id);
      if (saved) setVp(saved);
      else fitToView();
    }
  }, [sheet.id, fitToView]);

  const prevFitRef = useRef(fitTrigger);
  useEffect(() => {
    if (fitTrigger !== prevFitRef.current) {
      prevFitRef.current = fitTrigger;
      fitToView();
    }
  }, [fitTrigger, fitToView]);

  // Observe container resize
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      setCanvasSize({ width: el.clientWidth || 800, height: el.clientHeight || 600 });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Spacebar pan + Escape cancel wiring
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSpaceDown(true);
      } else if (e.key === 'Escape') {
        setWiring(null);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Track palette drag cursor into canvas ghost
  useEffect(() => {
    if (!draggingComponent || !dragCursor) {
      setDragGhostWorld(null);
      setReplaceTargetId(null);
      return;
    }
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const inside =
      dragCursor.x >= rect.left &&
      dragCursor.x <= rect.right &&
      dragCursor.y >= rect.top &&
      dragCursor.y <= rect.bottom;
    if (!inside) {
      setDragGhostWorld(null);
      setReplaceTargetId(null);
      return;
    }
    const wPt = screenToWorld(
      { x: dragCursor.x - rect.left, y: dragCursor.y - rect.top },
      vpRef.current,
    );
    const hit = hitTestComponent(wPt, sheet);
    setReplaceTargetId(hit && hit.type !== draggingComponent.type ? hit.id : null);
    setDragGhostWorld(wPt);
  }, [draggingComponent, dragCursor, sheet]);

  const ghostComponent: ComponentInstance | null = useMemo(() => {
    if (!draggingComponent || !dragGhostWorld) return null;
    const entry = COMPONENT_CATALOG[draggingComponent.type];
    const gs = project.settings.gridSize || GRID_SIZE;
    const x =
      project.settings.routeMode === 'grid'
        ? snapToGrid(dragGhostWorld.x, gs)
        : Math.round(dragGhostWorld.x);
    const y =
      project.settings.routeMode === 'grid'
        ? snapToGrid(dragGhostWorld.y, gs)
        : Math.round(dragGhostWorld.y);
    return {
      id: '__ghost__',
      type: draggingComponent.type,
      x,
      y,
      rotation: 0,
      refDes: entry.refPrefix,
      value: entry.defaultValue,
      props: { ...entry.defaultProps },
    };
  }, [draggingComponent, dragGhostWorld, project.settings.gridSize, project.settings.routeMode]);

  // Compute interactive wiring preview polyline
  const wiringPreview: Point[] | null = useMemo(() => {
    if (!wiring) return null;
    const gs = project.settings.gridSize || GRID_SIZE;
    let targetPt = cursorWorld;
    let endSide: PinSide | undefined;
    let toPin: PinRef | undefined;

    if (hoveredPin) {
      targetPt = hoveredPin.pos;
      endSide = getPinWorldSide(hoveredPin.component, hoveredPin.pin);
      toPin = { componentId: hoveredPin.component.id, pinId: hoveredPin.pin.id };
    } else if (hoveredFloatingEnd) {
      targetPt = hoveredFloatingEnd.pos;
    } else if (hoveredWire) {
      const segA = hoveredWire.wire.points[hoveredWire.segIndex];
      const segB = hoveredWire.wire.points[hoveredWire.segIndex + 1];
      const proj = projectPointToSegment(cursorWorld, segA, segB);
      targetPt =
        project.settings.routeMode === 'grid'
          ? { x: snapToGrid(proj.x, gs), y: snapToGrid(proj.y, gs) }
          : proj;
    } else if (project.settings.routeMode === 'grid') {
      targetPt = { x: snapToGrid(cursorWorld.x, gs), y: snapToGrid(cursorWorld.y, gs) };
    }

    if (project.settings.routeMode === 'free') {
      return simplifyPolyline([wiring.startPt, ...wiring.waypoints, targetPt]);
    }

    return routeWire(wiring.startPt, targetPt, sheet, {
      startSide: wiring.startSide,
      endSide,
      routeMode: 'grid',
      fromPin: wiring.fromPin,
      toPin,
      ignoreWireId: wiring.extendingWire?.wireId,
      gridSize: gs,
    });
  }, [wiring, cursorWorld, hoveredPin, hoveredFloatingEnd, hoveredWire, project.settings, sheet]);

  // Render canvas whenever state changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(canvasSize.width * dpr);
    canvas.height = Math.round(canvasSize.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderSchematicCanvas(ctx, canvasSize.width, canvasSize.height, {
      project,
      sheet,
      vp,
      selectedComponentIds,
      selectedWireIds,
      hoveredComponentId: hoveredCompId,
      hoveredPin,
      hoveredWire,
      hoveredWireHandle,
      hoveredFloatingEnd,
      wiringPreview,
      marquee,
      ghostComponent,
      replaceTargetId,
    });
  }, [
    canvasSize,
    project,
    sheet,
    vp,
    selectedComponentIds,
    selectedWireIds,
    hoveredCompId,
    hoveredPin,
    hoveredWire,
    hoveredWireHandle,
    hoveredFloatingEnd,
    wiringPreview,
    marquee,
    ghostComponent,
    replaceTargetId,
  ]);

  // Non-passive wheel listener for smooth trackpad pan / pinch zoom / mouse wheel zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stopInertia();
      const rect = el.getBoundingClientRect();
      const localPt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const mode = project.settings.inputMode;

      const looksLikeTrackpad =
        Math.abs(e.deltaX) > 0 ||
        (e.deltaMode === 0 && Math.abs(e.deltaY) < 40 && !Number.isInteger(e.deltaY / 100));
      const isZoom =
        e.ctrlKey || e.metaKey || mode === 'mouse' || (mode === 'auto' && !looksLikeTrackpad);

      if (isZoom) {
        const factor = e.ctrlKey ? Math.exp(-e.deltaY * 0.01) : e.deltaY < 0 ? 1.12 : 1 / 1.12;
        setVp((cur) => {
          const nextZoom = Math.max(0.2, Math.min(4.5, cur.zoom * factor));
          const ratio = nextZoom / cur.zoom;
          return {
            x: localPt.x - (localPt.x - cur.x) * ratio,
            y: localPt.y - (localPt.y - cur.y) * ratio,
            zoom: nextZoom,
          };
        });
      } else {
        const dx = -e.deltaX;
        const dy = -e.deltaY;
        const now = performance.now();
        wheelSamplesRef.current.push({ dx, dy, t: now });
        if (wheelSamplesRef.current.length > 10) wheelSamplesRef.current.shift();
        setVp((cur) => ({ ...cur, x: cur.x + dx, y: cur.y + dy }));

        wheelInertiaTimerRef.current = window.setTimeout(() => {
          const vel = computeWheelPanVelocity(wheelSamplesRef.current, performance.now());
          wheelSamplesRef.current = [];
          if (Math.hypot(vel.x, vel.y) > 0.05) {
            startInertia(vel.x, vel.y);
          }
        }, 42);
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [project.settings.inputMode, stopInertia, startInertia]);

  const getLocalScreenPt = (clientX: number, clientY: number): Point => {
    const rect = containerRef.current!.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    stopInertia();
    const screenPt = getLocalScreenPt(e.clientX, e.clientY);
    const worldPt = screenToWorld(screenPt, vp);

    // Middle click or Space+Left click => Pan
    if (e.button === 1 || (e.button === 0 && spaceDown)) {
      e.preventDefault();
      panDragRef.current = { startScreen: screenPt, startVp: { ...vp } };
      return;
    }

    if (e.button !== 0) return;

    const gs = project.settings.gridSize || GRID_SIZE;
    const pinHit = hitTestPin(worldPt, sheet, 11 / Math.sqrt(vp.zoom));
    const floatHit = !pinHit
      ? hitTestFloatingWireEnd(worldPt, sheet, 11 / Math.sqrt(vp.zoom))
      : null;

    // 1. Active wiring session completion or waypoint
    if (wiring) {
      if (pinHit) {
        const toPin: PinRef = { componentId: pinHit.component.id, pinId: pinHit.pin.id };
        const endSide = getPinWorldSide(pinHit.component, pinHit.pin);
        if (wiring.extendingWire) {
          onExtendFloatingWire(
            wiring.extendingWire.wireId,
            wiring.extendingWire.end,
            pinHit.pos,
            toPin,
            endSide,
            project.settings.routeMode === 'free' ? [...wiring.waypoints, pinHit.pos] : undefined,
          );
        } else {
          onAddWire(
            wiring.startPt,
            pinHit.pos,
            wiring.fromPin,
            toPin,
            wiring.startSide,
            endSide,
            project.settings.routeMode === 'free'
              ? [wiring.startPt, ...wiring.waypoints, pinHit.pos]
              : undefined,
          );
        }
        setWiring(null);
        return;
      }

      if (floatHit) {
        if (wiring.extendingWire) {
          onExtendFloatingWire(
            wiring.extendingWire.wireId,
            wiring.extendingWire.end,
            floatHit.pos,
            undefined,
            undefined,
            project.settings.routeMode === 'free'
              ? [wiring.startPt, ...wiring.waypoints, floatHit.pos]
              : undefined,
            { wireId: floatHit.wire.id, end: floatHit.end },
          );
        } else {
          onExtendFloatingWire(
            floatHit.wire.id,
            floatHit.end,
            wiring.startPt,
            wiring.fromPin,
            wiring.startSide,
          );
        }
        setWiring(null);
        return;
      }

      const wireHit = hitTestWire(worldPt, sheet, 8 / Math.sqrt(vp.zoom));
      if (wireHit && wireHit.wire.id !== wiring.extendingWire?.wireId) {
        const segA = wireHit.wire.points[wireHit.segIndex];
        const segB = wireHit.wire.points[wireHit.segIndex + 1];
        const proj = projectPointToSegment(worldPt, segA, segB);
        const target =
          project.settings.routeMode === 'grid'
            ? { x: snapToGrid(proj.x, gs), y: snapToGrid(proj.y, gs) }
            : proj;
        if (wiring.extendingWire) {
          onExtendFloatingWire(wiring.extendingWire.wireId, wiring.extendingWire.end, target);
        } else {
          onAddWire(
            wiring.startPt,
            target,
            wiring.fromPin,
            undefined,
            wiring.startSide,
            undefined,
            project.settings.routeMode === 'free'
              ? [wiring.startPt, ...wiring.waypoints, target]
              : undefined,
          );
        }
        setWiring(null);
        return;
      }

      if (project.settings.routeMode === 'free') {
        setWiring({ ...wiring, waypoints: [...wiring.waypoints, worldPt] });
        return;
      }

      // Clicking empty canvas in grid mode finishes as a floating wire endpoint
      const snapEnd = { x: snapToGrid(worldPt.x, gs), y: snapToGrid(worldPt.y, gs) };
      if (wiring.extendingWire) {
        onExtendFloatingWire(wiring.extendingWire.wireId, wiring.extendingWire.end, snapEnd);
      } else {
        onAddWire(wiring.startPt, snapEnd, wiring.fromPin, undefined, wiring.startSide);
      }
      setWiring(null);
      return;
    }

    // 2. Start wiring from pin
    if (pinHit) {
      setWiring({
        startPt: pinHit.pos,
        fromPin: { componentId: pinHit.component.id, pinId: pinHit.pin.id },
        startSide: getPinWorldSide(pinHit.component, pinHit.pin),
        waypoints: [],
      });
      return;
    }

    // 3. Extend floating wire end
    if (floatHit) {
      setWiring({
        startPt: floatHit.pos,
        startSide: inferWireEndOutwardSide(floatHit.wire.points, floatHit.end),
        extendingWire: { wireId: floatHit.wire.id, end: floatHit.end },
        waypoints: [],
      });
      return;
    }

    // 4. Drag handle on selected wire
    const handleHit = hitTestWireHandle(worldPt, sheet, selectedWireIds, 9 / Math.sqrt(vp.zoom));
    if (handleHit) {
      wireDragRef.current = {
        wireId: handleHit.wire.id,
        kind: handleHit.kind,
        index: handleHit.index,
        origPoints: handleHit.wire.points.map((p) => ({ ...p })),
        moved: false,
      };
      return;
    }

    // 5. Hit component -> select & start drag
    const compHit = hitTestComponent(worldPt, sheet);
    if (compHit) {
      let nextComps = new Set(selectedComponentIds);
      let nextWires = e.shiftKey ? new Set(selectedWireIds) : new Set<string>();
      if (e.shiftKey) {
        if (nextComps.has(compHit.id)) nextComps.delete(compHit.id);
        else nextComps.add(compHit.id);
      } else if (!nextComps.has(compHit.id)) {
        nextComps = new Set([compHit.id]);
        nextWires = new Set();
      }
      onSelect(nextComps, nextWires);

      const origPositions = new Map<string, Point>();
      for (const c of sheet.components) {
        if (nextComps.has(c.id)) origPositions.set(c.id, { x: c.x, y: c.y });
      }
      compDragRef.current = { startWorld: worldPt, origPositions, moved: false };
      return;
    }

    // 6. Hit wire -> select & allow direct segment drag
    const wireHit = hitTestWire(worldPt, sheet, 7 / Math.sqrt(vp.zoom));
    if (wireHit) {
      const nextComps = e.shiftKey ? new Set(selectedComponentIds) : new Set<string>();
      const nextWires = e.shiftKey ? new Set(selectedWireIds) : new Set<string>();
      if (e.shiftKey && nextWires.has(wireHit.wire.id)) nextWires.delete(wireHit.wire.id);
      else nextWires.add(wireHit.wire.id);
      onSelect(nextComps, nextWires);

      wireDragRef.current = {
        wireId: wireHit.wire.id,
        kind: 'segment',
        index: wireHit.segIndex,
        origPoints: wireHit.wire.points.map((p) => ({ ...p })),
        moved: false,
      };
      return;
    }

    // 7. Empty canvas -> start marquee selection
    if (!e.shiftKey) onSelect(new Set(), new Set());
    marqueeRef.current = { x1: worldPt.x, y1: worldPt.y, x2: worldPt.x, y2: worldPt.y };
    setMarquee(marqueeRef.current);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const screenPt = getLocalScreenPt(e.clientX, e.clientY);
    const worldPt = screenToWorld(screenPt, vp);
    setCursorWorld(worldPt);
    if (coordsRef.current) {
      coordsRef.current.textContent = `X: ${Math.round(worldPt.x)}, Y: ${Math.round(worldPt.y)}`;
    }

    if (panDragRef.current) {
      const dx = screenPt.x - panDragRef.current.startScreen.x;
      const dy = screenPt.y - panDragRef.current.startScreen.y;
      setVp({
        ...panDragRef.current.startVp,
        x: panDragRef.current.startVp.x + dx,
        y: panDragRef.current.startVp.y + dy,
      });
      return;
    }

    if (compDragRef.current) {
      const dx = worldPt.x - compDragRef.current.startWorld.x;
      const dy = worldPt.y - compDragRef.current.startWorld.y;
      if (Math.hypot(dx, dy) > 2) compDragRef.current.moved = true;
      if (compDragRef.current.moved) {
        const gs = project.settings.gridSize || GRID_SIZE;
        const snap = project.settings.routeMode === 'grid';
        const nextPos = new Map<string, Point>();
        for (const [id, orig] of compDragRef.current.origPositions.entries()) {
          nextPos.set(id, {
            x: snap ? snapToGrid(orig.x + dx, gs) : Math.round(orig.x + dx),
            y: snap ? snapToGrid(orig.y + dy, gs) : Math.round(orig.y + dy),
          });
        }
        onMoveComponents(nextPos, false);
      }
      return;
    }

    if (wireDragRef.current) {
      const drag = wireDragRef.current;
      const gs = project.settings.gridSize || GRID_SIZE;
      const nextPts =
        drag.kind === 'vertex'
          ? dragWireWaypoint(drag.origPoints, drag.index, worldPt, project.settings.routeMode, gs)
          : dragWireSegment(drag.origPoints, drag.index, worldPt, project.settings.routeMode, gs);
      drag.moved = true;
      onUpdateWirePoints(drag.wireId, nextPts, false);
      return;
    }

    if (marqueeRef.current) {
      marqueeRef.current = { ...marqueeRef.current, x2: worldPt.x, y2: worldPt.y };
      setMarquee({ ...marqueeRef.current });
      return;
    }

    // Hover feedback
    const tol = 11 / Math.sqrt(vp.zoom);
    const pHit = hitTestPin(worldPt, sheet, tol);
    setHoveredPin(pHit);
    const fHit = !pHit ? hitTestFloatingWireEnd(worldPt, sheet, tol) : null;
    setHoveredFloatingEnd(fHit);
    const hHit =
      !pHit && !fHit
        ? hitTestWireHandle(worldPt, sheet, selectedWireIds, 9 / Math.sqrt(vp.zoom))
        : null;
    setHoveredWireHandle(hHit);
    const cHit = !pHit && !fHit && !hHit ? hitTestComponent(worldPt, sheet) : null;
    setHoveredCompId(cHit?.id ?? null);
    const wHit =
      !pHit && !fHit && !hHit && !cHit ? hitTestWire(worldPt, sheet, 7 / Math.sqrt(vp.zoom)) : null;
    setHoveredWire(wHit);
  };

  const handleMouseUp = () => {
    if (panDragRef.current) {
      panDragRef.current = null;
      return;
    }
    if (compDragRef.current) {
      if (compDragRef.current.moved) {
        const finalPos = new Map<string, Point>();
        for (const id of compDragRef.current.origPositions.keys()) {
          const cur = sheet.components.find((c) => c.id === id);
          if (cur) finalPos.set(id, { x: cur.x, y: cur.y });
        }
        onMoveComponents(finalPos, true);
      }
      compDragRef.current = null;
      return;
    }
    if (wireDragRef.current) {
      if (wireDragRef.current.moved) {
        const w = sheet.wires.find((x) => x.id === wireDragRef.current!.wireId);
        if (w) onUpdateWirePoints(w.id, w.points, true);
      }
      wireDragRef.current = null;
      return;
    }
    if (marqueeRef.current) {
      const rect = marqueeRef.current;
      marqueeRef.current = null;
      setMarquee(null);
      if (Math.hypot(rect.x2 - rect.x1, rect.y2 - rect.y1) > 4) {
        const cIds = new Set(componentsInRect(rect, sheet));
        const wIds = new Set(wiresInRect(rect, sheet));
        onSelect(cIds, wIds);
      }
    }
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    const worldPt = screenToWorld(getLocalScreenPt(e.clientX, e.clientY), vp);
    const wHit = hitTestWire(worldPt, sheet, 8 / Math.sqrt(vp.zoom));
    if (wHit) {
      onQuickEditWireLabel(wHit.wire);
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (wiring) {
      setWiring(null);
      return;
    }
    const worldPt = screenToWorld(getLocalScreenPt(e.clientX, e.clientY), vp);
    const cHit = hitTestComponent(worldPt, sheet);
    if (cHit) {
      if (!selectedComponentIds.has(cHit.id)) {
        onSelect(new Set([cHit.id]), new Set());
      }
      onOpenContextMenu({
        x: e.clientX,
        y: e.clientY,
        target: { kind: 'component', component: cHit },
      });
      return;
    }
    const wHit = hitTestWire(worldPt, sheet, 8 / Math.sqrt(vp.zoom));
    if (wHit) {
      if (!selectedWireIds.has(wHit.wire.id)) {
        onSelect(new Set(), new Set([wHit.wire.id]));
      }
      onOpenContextMenu({ x: e.clientX, y: e.clientY, target: { kind: 'wire', wire: wHit.wire } });
      return;
    }
    onOpenContextMenu({ x: e.clientX, y: e.clientY, target: { kind: 'canvas' } });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const rawType = e.dataTransfer.getData('application/x-logicflow-analog') as ComponentType | '';
    const compType = rawType || draggingComponent?.type;
    if (!compType) return;
    const worldPt = screenToWorld(getLocalScreenPt(e.clientX, e.clientY), vp);
    const hit = hitTestComponent(worldPt, sheet);
    if (hit && hit.type !== compType) {
      onReplaceComponent(hit.id, compType);
    } else {
      onAddComponentAt(compType, worldPt.x, worldPt.y);
    }
    setDragGhostWorld(null);
    setReplaceTargetId(null);
    onDropComplete();
  };

  const cursorClass =
    spaceDown || panDragRef.current
      ? 'cursor-grab'
      : wiring || hoveredPin || hoveredFloatingEnd
        ? 'cursor-crosshair'
        : hoveredWireHandle
          ? 'cursor-move'
          : 'cursor-default';

  const zoomStep = (factor: number) => {
    setVp((cur) => {
      const nextZoom = Math.max(0.2, Math.min(4.5, cur.zoom * factor));
      const cx = canvasSize.width / 2;
      const cy = canvasSize.height / 2;
      const ratio = nextZoom / cur.zoom;
      return { x: cx - (cx - cur.x) * ratio, y: cy - (cy - cur.y) * ratio, zoom: nextZoom };
    });
  };

  return (
    <div
      ref={containerRef}
      className={`canvas-host ${cursorClass}`}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onDoubleClick={handleDoubleClick}
      onContextMenu={handleContextMenu}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        const wPt = screenToWorld(getLocalScreenPt(e.clientX, e.clientY), vp);
        setDragGhostWorld(wPt);
        const hit = hitTestComponent(wPt, sheet);
        setReplaceTargetId(
          hit && draggingComponent && hit.type !== draggingComponent.type ? hit.id : null,
        );
      }}
      onDragLeave={() => {
        setDragGhostWorld(null);
        setReplaceTargetId(null);
      }}
      onDrop={handleDrop}
    >
      <canvas ref={canvasRef} className="schematic-canvas" />

      {wiring && (
        <div className="canvas-banner">
          配線中 — 接続先の端子・配線をクリック（右クリック / Esc でキャンセル）
        </div>
      )}

      {replaceTargetId && (
        <div className="canvas-banner amber">ドロップでパーツ差し替え（接続配線を維持）</div>
      )}

      {/* Bottom HUD Controls (matches LogicFlow) */}
      <div className="canvas-hud">
        <div className="hud-pill">
          <button className="hud-btn" onClick={() => zoomStep(1 / 1.2)} title="縮小">
            <ZoomOut size={14} />
          </button>
          <span className="hud-zoom">{Math.round(vp.zoom * 100)}%</span>
          <button className="hud-btn" onClick={() => zoomStep(1.2)} title="拡大">
            <ZoomIn size={14} />
          </button>
          <button className="hud-btn" onClick={fitToView} title="全体表示 (F)">
            <Maximize2 size={14} />
          </button>
        </div>

        <div className="hud-pill input-mode-pill" title="パン・ズーム操作モード切替">
          {(['auto', 'trackpad', 'mouse'] as InputMode[]).map((m) => (
            <button
              key={m}
              className={`hud-mode-btn ${project.settings.inputMode === m ? 'active' : ''}`}
              onClick={() => onChangeInputMode(m)}
            >
              {m === 'auto' && <Sparkles size={12} />}
              {m === 'trackpad' && <Touchpad size={12} />}
              {m === 'mouse' && <Mouse size={12} />}
              <span>{m === 'auto' ? '自動' : m === 'trackpad' ? 'トラックパッド' : 'マウス'}</span>
            </button>
          ))}
        </div>

        <div className="hud-pill coords-pill">
          <span ref={coordsRef}>X: 0, Y: 0</span>
        </div>
      </div>
    </div>
  );
};
