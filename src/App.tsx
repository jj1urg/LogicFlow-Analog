import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Layers, PanelLeft, PanelRight, Plus } from 'lucide-react';
import { Viewport } from './canvas/hitTest';
import { renderComponentDragPreview } from './canvas/renderer';
import { ComponentPalette, DragComponentPayload } from './components/ComponentPalette';
import { ContextMenu, ContextMenuState } from './components/ContextMenu';
import { InspectorPanel } from './components/InspectorPanel';
import { ExportModal, ShortcutsModal } from './components/Modals';
import { SchematicCanvas } from './components/SchematicCanvas';
import { TopBar } from './components/TopBar';
import { COMPONENT_CATALOG, GRID_SIZE, snapToGrid } from './core/catalog';
import { CanvasTheme, ComponentInstance, ComponentType, SymbolStandard, Wire } from './core/types';
import { useSchematicStore } from './store/useSchematicStore';

const LEFT_MIN_W = 248;
const RIGHT_MIN_W = 272;
const SIDEBAR_MAX_W = 520;
const LEFT_W_KEY = 'logicflow-analog:leftSidebarW';
const RIGHT_W_KEY = 'logicflow-analog:rightSidebarW';

function loadWidth(key: string, minW: number): number {
  if (typeof window === 'undefined') return minW;
  try {
    const n = Number(localStorage.getItem(key));
    if (Number.isFinite(n) && n >= minW) return Math.min(SIDEBAR_MAX_W, Math.round(n));
  } catch {
    // ignore
  }
  return minW;
}

const DragOverlay: React.FC<{
  payload: DragComponentPayload;
  clientX: number;
  clientY: number;
  standard: SymbolStandard;
  theme: CanvasTheme;
  zoom: number;
}> = ({ payload, clientX, clientY, standard, theme, zoom }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ cssWidth: 100, cssHeight: 72 });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const entry = COMPONENT_CATALOG[payload.type];
    const dummy: ComponentInstance = {
      id: '__drag__',
      type: payload.type,
      x: 0,
      y: 0,
      rotation: 0,
      refDes: entry.refPrefix,
      value: entry.defaultValue,
      props: { ...entry.defaultProps },
    };
    setSize(renderComponentDragPreview(canvas, dummy, standard, theme, zoom));
  }, [payload, standard, theme, zoom]);

  return (
    <canvas
      ref={ref}
      style={{
        position: 'fixed',
        left: clientX - size.cssWidth / 2,
        top: clientY - size.cssHeight / 2,
        width: size.cssWidth,
        height: size.cssHeight,
        pointerEvents: 'none',
        zIndex: 999,
        filter: 'drop-shadow(0 6px 16px rgba(0,0,0,0.45))',
      }}
    />
  );
};

export const App: React.FC = () => {
  const store = useSchematicStore();
  const { project, activeSheet, selectedComponentIds, selectedWireIds } = store;

  const viewportRef = useRef<Viewport>({ x: 60, y: 40, zoom: 1.15 });
  const [fitTrigger, setFitTrigger] = useState(0);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  const [draggingComp, setDraggingComp] = useState<DragComponentPayload | null>(null);
  const [dragCursor, setDragCursor] = useState<{ x: number; y: number } | null>(null);
  const quickPlaceCountRef = useRef(0);

  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 900 : true,
  );
  const [rightOpen, setRightOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 900 : true,
  );
  const [leftW, setLeftW] = useState(() => loadWidth(LEFT_W_KEY, LEFT_MIN_W));
  const [rightW, setRightW] = useState(() => loadWidth(RIGHT_W_KEY, RIGHT_MIN_W));
  const [resizingSide, setResizingSide] = useState<'left' | 'right' | null>(null);
  const resizeRef = useRef<{ side: 'left' | 'right'; startX: number; startW: number } | null>(null);

  useEffect(() => {
    if (resizingSide) return;
    try {
      localStorage.setItem(LEFT_W_KEY, String(leftW));
      localStorage.setItem(RIGHT_W_KEY, String(rightW));
    } catch {
      // ignore
    }
  }, [leftW, rightW, resizingSide]);

  useEffect(() => {
    if (!resizingSide) return;
    const onMove = (e: MouseEvent) => {
      const r = resizeRef.current;
      if (!r) return;
      const minW = r.side === 'left' ? LEFT_MIN_W : RIGHT_MIN_W;
      const delta = r.side === 'left' ? e.clientX - r.startX : r.startX - e.clientX;
      const next = Math.max(minW, Math.min(SIDEBAR_MAX_W, Math.round(r.startW + delta)));
      if (r.side === 'left') setLeftW(next);
      else setRightW(next);
    };
    const onUp = () => {
      resizeRef.current = null;
      setResizingSide(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizingSide]);

  const handleQuickAdd = useCallback(
    (type: ComponentType) => {
      if (!activeSheet) return;
      const vp = viewportRef.current;
      const step = (quickPlaceCountRef.current++ % 6) * GRID_SIZE;
      const centerWorldX = (360 - vp.x) / vp.zoom + step;
      const centerWorldY = (240 - vp.y) / vp.zoom + step;
      store.addComponentAt(type, snapToGrid(centerWorldX), snapToGrid(centerWorldY));
    },
    [activeSheet, store],
  );

  const handleQuickEditWireLabel = useCallback(
    (wire: Wire) => {
      const current = wire.netLabel ?? '';
      const next = window.prompt('配線のネットラベルを入力（空で削除）:', current);
      if (next !== null) {
        store.updateWire(wire.id, { netLabel: next.trim() || undefined });
      }
    },
    [store],
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        store.undo();
      } else if ((mod && key === 'y') || (mod && e.shiftKey && key === 'z')) {
        e.preventDefault();
        store.redo();
      } else if (mod && key === 'c') {
        e.preventDefault();
        store.copySelection();
      } else if (mod && key === 'v') {
        e.preventDefault();
        store.pasteSelection();
      } else if (mod && key === 'd') {
        e.preventDefault();
        store.duplicateSelection();
      } else if (mod && key === 'a') {
        e.preventDefault();
        store.selectAll();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        store.deleteSelection();
      } else if (!mod && key === 'r') {
        e.preventDefault();
        store.rotateSelected();
      } else if (!mod && key === 'h') {
        e.preventDefault();
        store.flipSelected('x');
      } else if (!mod && key === 'v') {
        e.preventDefault();
        store.flipSelected('y');
      } else if (!mod && key === 'g') {
        e.preventDefault();
        store.updateSettings({
          routeMode: project.settings.routeMode === 'grid' ? 'free' : 'grid',
        });
      } else if (!mod && key === 'f') {
        e.preventDefault();
        setFitTrigger((n) => n + 1);
      } else if (!mod && key === 'e') {
        e.preventDefault();
        if (activeSheet) setShowExportModal(true);
      } else if (!mod && key === 'l' && activeSheet && selectedWireIds.size === 1) {
        e.preventDefault();
        const wid = Array.from(selectedWireIds)[0];
        const w = activeSheet.wires.find((x) => x.id === wid);
        if (w) handleQuickEditWireLabel(w);
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
      } else if (e.key === 'Escape') {
        setShowExportModal(false);
        setShowShortcutsModal(false);
        setContextMenu(null);
        store.setSelectedComponentIds(new Set());
        store.setSelectedWireIds(new Set());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSheet, handleQuickEditWireLabel, project.settings.routeMode, selectedWireIds, store]);

  return (
    <div className="app-shell">
      <TopBar
        project={project}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        onRenameProject={store.renameProject}
        onRenameSheet={store.renameSheet}
        onSelectSheet={store.selectSheet}
        onNewSheet={store.addSheet}
        onCloseTab={store.closeSheetTab}
        onReorderTabs={store.reorderTabs}
        onUndo={store.undo}
        onRedo={store.redo}
        onChangeStandard={(standard) => store.updateSettings({ standard })}
        onToggleCanvasTheme={() =>
          store.updateSettings({
            canvasTheme: project.settings.canvasTheme === 'paper' ? 'dark' : 'paper',
          })
        }
        onToggleRouteMode={() =>
          store.updateSettings({
            routeMode: project.settings.routeMode === 'grid' ? 'free' : 'grid',
          })
        }
        onToggleCrossingStyle={(crossingStyle) => store.updateSettings({ crossingStyle })}
        onToggleGrid={() => store.updateSettings({ showGrid: !project.settings.showGrid })}
        onSaveProject={store.saveProjectToFile}
        onLoadProjectFile={store.loadProjectFromFile}
        onOpenExport={() => {
          if (activeSheet) setShowExportModal(true);
        }}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        onLoadSamples={store.loadSamples}
      />

      <div className="workspace-body">
        {/* Left Palette */}
        <div
          className={`sidebar-slot left ${leftOpen ? 'open' : 'closed'}`}
          style={{ width: leftOpen ? leftW : 0 }}
        >
          <div className="sidebar-inner" style={{ width: leftW }}>
            <ComponentPalette
              standard={project.settings.standard}
              onCloseSidebar={() => setLeftOpen(false)}
              onQuickAdd={handleQuickAdd}
              onDragStartComponent={(payload, x, y) => {
                setDraggingComp(payload);
                setDragCursor({ x, y });
              }}
              onDragMoveComponent={(x, y) => setDragCursor({ x, y })}
              onDragEndComponent={() => {
                setDraggingComp(null);
                setDragCursor(null);
              }}
            />
          </div>
          {leftOpen && (
            <div
              className="sidebar-resizer"
              onMouseDown={(e) => {
                e.preventDefault();
                resizeRef.current = { side: 'left', startX: e.clientX, startW: leftW };
                setResizingSide('left');
              }}
              onDoubleClick={() => setLeftW(LEFT_MIN_W)}
              title="ドラッグで幅調整 / ダブルクリックでリセット"
            />
          )}
        </div>

        {/* Center Canvas */}
        <main className="center-stage">
          {!leftOpen && (
            <button
              className="floating-sidebar-btn left"
              onClick={() => setLeftOpen(true)}
              title="回路素子ライブラリを開く"
            >
              <PanelLeft size={15} />
              <span>素子</span>
            </button>
          )}
          {!rightOpen && (
            <button
              className="floating-sidebar-btn right"
              onClick={() => setRightOpen(true)}
              title="プロパティを開く"
            >
              <span>プロパティ</span>
              <PanelRight size={15} />
            </button>
          )}

          {activeSheet ? (
            <SchematicCanvas
              project={project}
              sheet={activeSheet}
              selectedComponentIds={selectedComponentIds}
              selectedWireIds={selectedWireIds}
              onSelect={(c, w) => {
                store.setSelectedComponentIds(c);
                store.setSelectedWireIds(w);
              }}
              onAddComponentAt={store.addComponentAt}
              onReplaceComponent={store.replaceComponent}
              onMoveComponents={store.moveComponents}
              onAddWire={store.addWire}
              onExtendFloatingWire={store.extendFloatingWire}
              onUpdateWirePoints={store.updateWirePoints}
              onQuickEditWireLabel={handleQuickEditWireLabel}
              onOpenContextMenu={setContextMenu}
              onChangeInputMode={(inputMode) => store.updateSettings({ inputMode })}
              draggingComponent={draggingComp}
              dragCursor={dragCursor}
              onDropComplete={() => {
                setDraggingComp(null);
                setDragCursor(null);
              }}
              viewportRef={viewportRef}
              fitTrigger={fitTrigger}
            />
          ) : (
            <div className="empty-stage">
              <Activity size={40} className="accent-amber" />
              <h2>開いている回路図シートがありません</h2>
              <p>新規シートを作成するか、既存のシートを開いて編集を再開してください。</p>
              <div className="empty-actions">
                <button className="pill-btn primary-export-btn" onClick={store.addSheet}>
                  <Plus size={15} /> 新規シートを作成
                </button>
                {Object.values(project.sheets).map((s) => (
                  <button key={s.id} className="pill-btn" onClick={() => store.selectSheet(s.id)}>
                    <Layers size={14} /> {s.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </main>

        {/* Right Inspector */}
        <div
          className={`sidebar-slot right ${rightOpen ? 'open' : 'closed'}`}
          style={{ width: rightOpen ? rightW : 0 }}
        >
          {rightOpen && (
            <div
              className="sidebar-resizer"
              onMouseDown={(e) => {
                e.preventDefault();
                resizeRef.current = { side: 'right', startX: e.clientX, startW: rightW };
                setResizingSide('right');
              }}
              onDoubleClick={() => setRightW(RIGHT_MIN_W)}
              title="ドラッグで幅調整 / ダブルクリックでリセット"
            />
          )}
          <div className="sidebar-inner" style={{ width: rightW }}>
            <InspectorPanel
              project={project}
              sheet={activeSheet}
              selectedComponentIds={selectedComponentIds}
              selectedWireIds={selectedWireIds}
              onCloseSidebar={() => setRightOpen(false)}
              onUpdateComponent={store.updateComponent}
              onReplaceComponent={store.replaceComponent}
              onRotateSelected={() => store.rotateSelected()}
              onFlipSelected={(axis) => store.flipSelected(axis)}
              onUpdateWire={store.updateWire}
              onRerouteWire={store.rerouteWire}
              onDeleteSelection={(keepWires) =>
                store.deleteSelection(undefined, undefined, keepWires)
              }
              onRenameSheet={store.renameSheet}
              onToggleShowPinDots={() =>
                store.updateSettings({ showPinDots: !project.settings.showPinDots })
              }
            />
          </div>
        </div>
      </div>

      {/* Drag symbol ghost overlay */}
      {draggingComp && dragCursor && (
        <DragOverlay
          payload={draggingComp}
          clientX={dragCursor.x}
          clientY={dragCursor.y}
          standard={project.settings.standard}
          theme={project.settings.canvasTheme}
          zoom={viewportRef.current.zoom}
        />
      )}

      {/* Context Menu */}
      {contextMenu && (
        <ContextMenu
          menu={contextMenu}
          onClose={() => setContextMenu(null)}
          onRotate={() => store.rotateSelected()}
          onFlipX={() => store.flipSelected('x')}
          onFlipY={() => store.flipSelected('y')}
          onDuplicate={store.duplicateSelection}
          onCopy={store.copySelection}
          onPaste={() => store.pasteSelection()}
          onDelete={(keepWires) => store.deleteSelection(undefined, undefined, keepWires)}
          onReplaceComponent={store.replaceComponent}
          onEditWireLabel={handleQuickEditWireLabel}
          onRerouteWire={store.rerouteWire}
          onAlignToGrid={store.alignToGrid}
          onFitView={() => setFitTrigger((n) => n + 1)}
        />
      )}

      {/* Modals */}
      {showExportModal && activeSheet && (
        <ExportModal
          sheet={activeSheet}
          settings={project.settings}
          onClose={() => setShowExportModal(false)}
          onNotify={store.showToast}
        />
      )}
      {showShortcutsModal && <ShortcutsModal onClose={() => setShowShortcutsModal(false)} />}

      {/* Toast */}
      {store.toast && <div className="toast-pill">{store.toast}</div>}
    </div>
  );
};
