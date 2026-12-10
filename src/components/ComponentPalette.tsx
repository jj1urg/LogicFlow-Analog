import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, PanelLeft, Search } from 'lucide-react';
import {
  CATEGORY_LABELS,
  CATEGORY_SUBCATEGORIES,
  COMPONENT_CATALOG,
  ORDERED_CATEGORIES,
  SUBCATEGORY_LABELS,
} from '../core/catalog';
import { buildPaletteIconSvg } from '../core/exporters/svg';
import { ComponentType, SymbolStandard } from '../core/types';

export interface DragComponentPayload {
  type: ComponentType;
}

interface ComponentPaletteProps {
  standard: SymbolStandard;
  isMobile?: boolean;
  hasActiveCanvas?: boolean;
  onCloseSidebar?: () => void;
  onQuickAdd: (type: ComponentType) => void;
  onDragStartComponent: (payload: DragComponentPayload, clientX: number, clientY: number) => void;
  onDragMoveComponent: (clientX: number, clientY: number) => void;
  onTouchDropComponent?: (payload: DragComponentPayload, clientX: number, clientY: number) => void;
  onDragEndComponent: () => void;
}

let transparentDragImg: HTMLCanvasElement | null = null;
function getTransparentDragImg(): HTMLCanvasElement {
  if (!transparentDragImg) {
    transparentDragImg = document.createElement('canvas');
    transparentDragImg.width = 1;
    transparentDragImg.height = 1;
  }
  return transparentDragImg;
}

export const ComponentPalette: React.FC<ComponentPaletteProps> = ({
  standard,
  isMobile = false,
  hasActiveCanvas = true,
  onCloseSidebar,
  onQuickAdd,
  onDragStartComponent,
  onDragMoveComponent,
  onTouchDropComponent,
  onDragEndComponent,
}) => {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [collapsedSub, setCollapsedSub] = useState<Record<string, boolean>>({});
  const suppressClickRef = useRef(false);

  const q = query.trim().toLowerCase();

  const grouped = useMemo(() => {
    const entries = Object.values(COMPONENT_CATALOG);
    return ORDERED_CATEGORIES.map((cat) => {
      const catLabel = CATEGORY_LABELS[cat];
      const subcats = CATEGORY_SUBCATEGORIES[cat]
        .map((sub) => {
          const subLabel = SUBCATEGORY_LABELS[sub];
          const items = entries.filter(
            (e) =>
              e.category === cat &&
              e.subcategory === sub &&
              (!q ||
                e.name.toLowerCase().includes(q) ||
                e.shortName.toLowerCase().includes(q) ||
                e.description.toLowerCase().includes(q) ||
                subLabel.toLowerCase().includes(q) ||
                catLabel.toLowerCase().includes(q)),
          );
          return { sub, label: subLabel, items };
        })
        .filter((s) => s.items.length > 0);
      const totalCount = subcats.reduce((acc, s) => acc + s.items.length, 0);
      return { cat, label: catLabel, subcats, totalCount };
    }).filter((g) => g.totalCount > 0);
  }, [q]);

  const iconMap = useMemo(() => {
    const m: Partial<Record<ComponentType, string>> = {};
    for (const key of Object.keys(COMPONENT_CATALOG) as ComponentType[]) {
      m[key] = buildPaletteIconSvg(key, standard);
    }
    return m;
  }, [standard]);

  /**
   * Mobile / tablet touch drag-and-drop:
   * - Swiping rightward out of the catalog (or holding 260ms) initiates a live drag,
   *   auto-closing the drawer so the user can drop directly onto the canvas.
   * - Normal vertical scrolling or quick tapping keeps the drawer open for consecutive placement.
   */
  const handleTouchStartItem = (e: React.TouchEvent, type: ComponentType) => {
    if (!hasActiveCanvas || e.touches.length !== 1) return;
    const t0 = e.touches[0];
    const startX = t0.clientX;
    const startY = t0.clientY;
    const payload: DragComponentPayload = { type };
    let dragging = false;
    let cancelled = false;
    let lastX = startX;
    let lastY = startY;

    const blockContextMenu = (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
    };

    const holdTimer = window.setTimeout(() => {
      if (!cancelled && !dragging) {
        dragging = true;
        suppressClickRef.current = true;
        onDragStartComponent(payload, lastX, lastY);
        try {
          navigator.vibrate?.(14);
        } catch {
          // ignore unsupported vibrate
        }
      }
    }, 260);

    const onMove = (ev: TouchEvent) => {
      if (ev.touches.length !== 1) return;
      const t = ev.touches[0];
      lastX = t.clientX;
      lastY = t.clientY;
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;

      if (!dragging) {
        if (dx > 14 && dx > Math.abs(dy) * 1.15) {
          window.clearTimeout(holdTimer);
          dragging = true;
          suppressClickRef.current = true;
          onDragStartComponent(payload, t.clientX, t.clientY);
          ev.preventDefault();
        } else if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
          cancelled = true;
          window.clearTimeout(holdTimer);
        }
        return;
      }

      ev.preventDefault();
      onDragMoveComponent(t.clientX, t.clientY);
    };

    const cleanup = (keepContextBlockBriefly = false) => {
      window.clearTimeout(holdTimer);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onCancel);
      if (keepContextBlockBriefly) {
        window.setTimeout(() => {
          window.removeEventListener('contextmenu', blockContextMenu, true);
        }, 450);
      } else {
        window.removeEventListener('contextmenu', blockContextMenu, true);
      }
    };

    const onEnd = (ev: TouchEvent) => {
      cleanup(dragging);
      if (dragging) {
        const endTouch = ev.changedTouches[0];
        const fx = endTouch ? endTouch.clientX : lastX;
        const fy = endTouch ? endTouch.clientY : lastY;
        onTouchDropComponent?.(payload, fx, fy);
        onDragEndComponent();
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
      }
    };

    const onCancel = () => {
      cleanup(dragging);
      if (dragging) {
        onDragEndComponent();
        suppressClickRef.current = false;
      }
    };

    window.addEventListener('contextmenu', blockContextMenu, true);
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onCancel);
  };

  const renderPaletteItem = (item: (typeof COMPONENT_CATALOG)[ComponentType]) => (
    <div
      key={item.type}
      className="palette-item"
      draggable={hasActiveCanvas}
      onClick={() => {
        if (suppressClickRef.current) return;
        onQuickAdd(item.type);
      }}
      onTouchStart={(e) => handleTouchStartItem(e, item.type)}
      onDragStart={(e) => {
        if (!hasActiveCanvas) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData('application/x-schaltflow-analog', item.type);
        e.dataTransfer.effectAllowed = 'copyMove';
        e.dataTransfer.setDragImage(getTransparentDragImg(), 0, 0);
        onDragStartComponent({ type: item.type }, e.clientX, e.clientY);
      }}
      onDrag={(e) => {
        if (e.clientX !== 0 || e.clientY !== 0) {
          onDragMoveComponent(e.clientX, e.clientY);
        }
      }}
      onDragEnd={onDragEndComponent}
      title={`${item.name}\n${item.description}\nクリックで配置 / ドラッグで任意位置へ配置`}
    >
      <div
        className="palette-icon-box"
        dangerouslySetInnerHTML={{ __html: iconMap[item.type] ?? '' }}
      />
      <div className="palette-item-meta">
        <div className="palette-item-name">{item.name}</div>
        <div className="palette-item-desc">{item.description}</div>
      </div>
    </div>
  );

  return (
    <aside className="palette-panel">
      <div className="panel-header">
        <div className="panel-title-stack">
          <span className="panel-title">回路素子</span>
          <span className="panel-hint">
            {isMobile ? '右ドラッグ or タップ配置' : 'ドラッグ or クリック配置'}
          </span>
        </div>
        {onCloseSidebar && (
          <button
            className="icon-btn panel-close-btn"
            onClick={onCloseSidebar}
            title="左パーツパレットを隠す"
            aria-label="左パーツパレットを隠す"
          >
            <PanelLeft size={15} />
          </button>
        )}
      </div>

      <div className="palette-search">
        <Search size={14} className="search-icon" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="素子・サブカテゴリを検索 (抵抗, 電圧矢印, 電池...)"
        />
      </div>

      <div className="palette-scroll">
        {grouped.map((group) => {
          const isCollapsed = Boolean(collapsed[group.cat]) && !q;
          const showSubHeaders = group.subcats.length > 1;
          return (
            <div key={group.cat} className="palette-category">
              <button
                className="category-header"
                onClick={() => setCollapsed((p) => ({ ...p, [group.cat]: !p[group.cat] }))}
              >
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                <span>{group.label}</span>
                <span className="cat-count">{group.totalCount}</span>
              </button>

              {!isCollapsed && (
                <div className="category-body">
                  {group.subcats.map((subGroup) => {
                    if (!showSubHeaders) {
                      return (
                        <div key={subGroup.sub} className="category-items">
                          {subGroup.items.map(renderPaletteItem)}
                        </div>
                      );
                    }
                    const subKey = `${group.cat}:${subGroup.sub}`;
                    const isSubCollapsed = Boolean(collapsedSub[subKey]) && !q;
                    return (
                      <div key={subGroup.sub} className="palette-subcategory">
                        <button
                          className="subcategory-header"
                          onClick={() => setCollapsedSub((p) => ({ ...p, [subKey]: !p[subKey] }))}
                        >
                          {isSubCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                          <span>{subGroup.label}</span>
                          <span className="cat-count">{subGroup.items.length}</span>
                        </button>
                        {!isSubCollapsed && (
                          <div className="category-items sub-items">
                            {subGroup.items.map(renderPaletteItem)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
