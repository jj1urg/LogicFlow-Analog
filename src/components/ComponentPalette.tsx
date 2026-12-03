import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, PanelLeft, Search } from 'lucide-react';
import { CATEGORY_LABELS, COMPONENT_CATALOG, ORDERED_CATEGORIES } from '../core/catalog';
import { buildPaletteIconSvg } from '../core/exporters/svg';
import { ComponentType, SymbolStandard } from '../core/types';

export interface DragComponentPayload {
  type: ComponentType;
}

interface ComponentPaletteProps {
  standard: SymbolStandard;
  onCloseSidebar?: () => void;
  onQuickAdd: (type: ComponentType) => void;
  onDragStartComponent: (payload: DragComponentPayload, clientX: number, clientY: number) => void;
  onDragMoveComponent: (clientX: number, clientY: number) => void;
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
  onCloseSidebar,
  onQuickAdd,
  onDragStartComponent,
  onDragMoveComponent,
  onDragEndComponent,
}) => {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const q = query.trim().toLowerCase();

  const grouped = useMemo(() => {
    const entries = Object.values(COMPONENT_CATALOG);
    return ORDERED_CATEGORIES.map((cat) => {
      const items = entries.filter(
        (e) =>
          e.category === cat &&
          (!q ||
            e.name.toLowerCase().includes(q) ||
            e.shortName.toLowerCase().includes(q) ||
            e.description.toLowerCase().includes(q)),
      );
      return { cat, label: CATEGORY_LABELS[cat], items };
    }).filter((g) => g.items.length > 0);
  }, [q]);

  const iconMap = useMemo(() => {
    const m: Partial<Record<ComponentType, string>> = {};
    for (const key of Object.keys(COMPONENT_CATALOG) as ComponentType[]) {
      m[key] = buildPaletteIconSvg(key, standard);
    }
    return m;
  }, [standard]);

  return (
    <aside className="palette-panel">
      <div className="panel-header">
        <span className="panel-title">回路素子ライブラリ</span>
        {onCloseSidebar && (
          <button className="icon-btn compact" onClick={onCloseSidebar} title="パレットを閉じる">
            <PanelLeft size={14} />
          </button>
        )}
      </div>

      <div className="palette-search">
        <Search size={14} className="search-icon" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="素子を検索 (抵抗, MOSFET, OpAmp...)"
        />
      </div>

      <div className="palette-scroll">
        {grouped.map((group) => {
          const isCollapsed = Boolean(collapsed[group.cat]) && !q;
          return (
            <div key={group.cat} className="palette-category">
              <button
                className="category-header"
                onClick={() => setCollapsed((p) => ({ ...p, [group.cat]: !p[group.cat] }))}
              >
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                <span>{group.label}</span>
                <span className="cat-count">{group.items.length}</span>
              </button>

              {!isCollapsed && (
                <div className="category-items">
                  {group.items.map((item) => (
                    <div
                      key={item.type}
                      className="palette-item"
                      draggable
                      onClick={() => onQuickAdd(item.type)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-logicflow-analog', item.type);
                        e.dataTransfer.effectAllowed = 'copy';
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
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
