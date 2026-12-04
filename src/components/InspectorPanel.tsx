import React from 'react';
import {
  FlipHorizontal2,
  FlipVertical2,
  PanelRight,
  RefreshCw,
  RotateCw,
  Sliders,
  Trash2,
} from 'lucide-react';
import { COMPONENT_CATALOG, getCompatibleReplacementTypes, STANDARD_LABELS } from '../core/catalog';
import {
  ComponentInstance,
  ComponentProps,
  ComponentType,
  LabelPosition,
  ProjectDocument,
  SheetDocument,
  SymbolStandard,
  Wire,
} from '../core/types';

interface InspectorPanelProps {
  project: ProjectDocument;
  sheet: SheetDocument | null;
  selectedComponentIds: Set<string>;
  selectedWireIds: Set<string>;
  onCloseSidebar?: () => void;
  onUpdateComponent: (
    id: string,
    patch: Partial<Pick<ComponentInstance, 'refDes' | 'value' | 'rotation' | 'flipX' | 'flipY'>>,
    propsPatch?: Partial<ComponentProps>,
  ) => void;
  onReplaceComponent: (id: string, newType: ComponentType) => void;
  onRotateSelected: () => void;
  onFlipSelected: (axis: 'x' | 'y') => void;
  onUpdateWire: (id: string, patch: Partial<Pick<Wire, 'netLabel' | 'arrow'>>) => void;
  onRerouteWire: (wireId?: string) => void;
  onDeleteSelection: (keepWires?: boolean) => void;
  onRenameSheet: (sheetId: string, name: string) => void;
  onToggleShowPinDots: () => void;
}

const MATH_CHIPS = [
  { label: 'Ω', insert: '\\Omega' },
  { label: 'μ', insert: '\\mu' },
  { label: '_{}', insert: '_{}' },
  { label: '^{}', insert: '^{}' },
  { label: '~{}', insert: '~{}' },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  project,
  sheet,
  selectedComponentIds,
  selectedWireIds,
  onCloseSidebar,
  onUpdateComponent,
  onReplaceComponent,
  onRotateSelected,
  onFlipSelected,
  onUpdateWire,
  onRerouteWire,
  onDeleteSelection,
  onRenameSheet,
  onToggleShowPinDots,
}) => {
  const selectedComp =
    sheet && selectedComponentIds.size === 1
      ? (sheet.components.find((c) => selectedComponentIds.has(c.id)) ?? null)
      : null;

  const selectedWire =
    sheet && selectedComponentIds.size === 0 && selectedWireIds.size === 1
      ? (sheet.wires.find((w) => selectedWireIds.has(w.id)) ?? null)
      : null;

  const totalSelected = selectedComponentIds.size + selectedWireIds.size;

  return (
    <aside className="inspector-panel">
      <div className="panel-header">
        <span className="panel-title">
          <Sliders size={14} /> プロパティ
        </span>
        {onCloseSidebar && (
          <button
            className="icon-btn panel-close-btn"
            onClick={onCloseSidebar}
            title="右インスペクタを隠す"
            aria-label="右インスペクタを隠す"
          >
            <PanelRight size={15} />
          </button>
        )}
      </div>

      <div className="inspector-scroll">
        {selectedComp && (
          <div className="inspector-section">
            <div className="inspector-badge-row">
              <span className="inspector-type-badge">
                {COMPONENT_CATALOG[selectedComp.type].shortName}
              </span>
              <span className="inspector-type-name">
                {COMPONENT_CATALOG[selectedComp.type].name}
              </span>
            </div>

            {/* Transform Controls */}
            <div className="btn-row-3">
              <button className="mini-btn" onClick={onRotateSelected} title="90° 時計回り回転 (R)">
                <RotateCw size={13} /> 回転 ({selectedComp.rotation}°)
              </button>
              <button
                className={`mini-btn ${selectedComp.flipX ? 'active-blue' : ''}`}
                onClick={() => onFlipSelected('x')}
                title="左右反転 (H)"
              >
                <FlipHorizontal2 size={13} /> 左右
              </button>
              <button
                className={`mini-btn ${selectedComp.flipY ? 'active-blue' : ''}`}
                onClick={() => onFlipSelected('y')}
                title="上下反転 (V)"
              >
                <FlipVertical2 size={13} /> 上下
              </button>
            </div>

            {/* RefDes */}
            {selectedComp.type !== 'TEXT_LABEL' && (
              <div className="field-stack">
                <div className="field-label-row">
                  <label>記号名 (RefDes)</label>
                  <label className="inline-check">
                    <input
                      type="checkbox"
                      checked={selectedComp.props.showRefDes ?? true}
                      onChange={(e) =>
                        onUpdateComponent(selectedComp.id, {}, { showRefDes: e.target.checked })
                      }
                    />
                    表示
                  </label>
                </div>
                <input
                  className="text-input"
                  value={selectedComp.refDes}
                  placeholder="例: R_1, V_{DD}, Q_1"
                  onChange={(e) => onUpdateComponent(selectedComp.id, { refDes: e.target.value })}
                />
              </div>
            )}

            {/* Value / Expression */}
            <div className="field-stack">
              <div className="field-label-row">
                <label>
                  {selectedComp.type === 'TEXT_LABEL' ? 'テキスト / 数式' : '定数・値 (Value)'}
                </label>
                {selectedComp.type !== 'TEXT_LABEL' && (
                  <label className="inline-check">
                    <input
                      type="checkbox"
                      checked={selectedComp.props.showValue ?? true}
                      onChange={(e) =>
                        onUpdateComponent(selectedComp.id, {}, { showValue: e.target.checked })
                      }
                    />
                    表示
                  </label>
                )}
              </div>
              <input
                className="text-input"
                value={selectedComp.value}
                placeholder="例: 10k\Omega, 100\mu F, G(s)"
                onChange={(e) => onUpdateComponent(selectedComp.id, { value: e.target.value })}
              />
              <div className="math-chip-row" title="クリックで定数欄に数式記号を挿入">
                {MATH_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    className="chip-btn"
                    onClick={() =>
                      onUpdateComponent(selectedComp.id, {
                        value: `${selectedComp.value}${chip.insert}`,
                      })
                    }
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Label Position */}
            {selectedComp.type !== 'TEXT_LABEL' &&
              selectedComp.type !== 'CTRL_BLOCK' &&
              selectedComp.type !== 'CTRL_GAIN' && (
                <div className="field-stack">
                  <label>ラベル配置</label>
                  <select
                    className="select-input"
                    value={selectedComp.props.labelPosition ?? 'auto'}
                    onChange={(e) =>
                      onUpdateComponent(
                        selectedComp.id,
                        {},
                        { labelPosition: e.target.value as LabelPosition },
                      )
                    }
                  >
                    <option value="auto">自動 (向きに追従)</option>
                    <option value="top">上</option>
                    <option value="bottom">下</option>
                    <option value="left">左</option>
                    <option value="right">右</option>
                    <option value="hidden">非表示</option>
                  </select>
                </div>
              )}

            {/* Component-specific properties */}
            {selectedComp.type === 'OPAMP' && (
              <div className="field-stack">
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedComp.props.opampSwapInputs)}
                    onChange={(e) =>
                      onUpdateComponent(selectedComp.id, {}, { opampSwapInputs: e.target.checked })
                    }
                  />
                  非反転(+) を上側にする
                </label>
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedComp.props.opampPowerPins)}
                    onChange={(e) =>
                      onUpdateComponent(selectedComp.id, {}, { opampPowerPins: e.target.checked })
                    }
                  />
                  電源端子 (V+ / V-) を表示
                </label>
              </div>
            )}

            {selectedComp.type === 'SWITCH_SPST' && (
              <div className="field-stack">
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedComp.props.switchClosed)}
                    onChange={(e) =>
                      onUpdateComponent(selectedComp.id, {}, { switchClosed: e.target.checked })
                    }
                  />
                  閉状態 (Closed) で描画
                </label>
              </div>
            )}

            {selectedComp.type === 'PORT' && (
              <div className="field-stack">
                <label className="inline-check">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedComp.props.filledPort)}
                    onChange={(e) =>
                      onUpdateComponent(selectedComp.id, {}, { filledPort: e.target.checked })
                    }
                  />
                  塗りつぶし端子 (黒丸) にする
                </label>
              </div>
            )}

            {selectedComp.type === 'VCC' && (
              <div className="field-stack">
                <label>電源シンボル形状</label>
                <select
                  className="select-input"
                  value={selectedComp.props.vccStyle ?? 'bar'}
                  onChange={(e) =>
                    onUpdateComponent(
                      selectedComp.id,
                      {},
                      { vccStyle: e.target.value as 'bar' | 'arrow' | 'circle' },
                    )
                  }
                >
                  <option value="bar">水平バー (標準)</option>
                  <option value="arrow">上向き矢印</option>
                  <option value="circle">白丸</option>
                </select>
              </div>
            )}

            {selectedComp.type === 'CTRL_SUM' && (
              <div className="field-stack">
                <label>加え合わせ点の極性</label>
                <div className="btn-row-3">
                  <select
                    className="select-input"
                    value={selectedComp.props.sumLeftSign ?? '+'}
                    onChange={(e) =>
                      onUpdateComponent(
                        selectedComp.id,
                        {},
                        { sumLeftSign: e.target.value as '+' | '-' },
                      )
                    }
                    title="左入力極性"
                  >
                    <option value="+">左: +</option>
                    <option value="-">左: -</option>
                  </select>
                  <select
                    className="select-input"
                    value={selectedComp.props.sumTopSign ?? 'none'}
                    onChange={(e) =>
                      onUpdateComponent(
                        selectedComp.id,
                        {},
                        { sumTopSign: e.target.value as '+' | '-' | 'none' },
                      )
                    }
                    title="上入力極性"
                  >
                    <option value="none">上: なし</option>
                    <option value="+">上: +</option>
                    <option value="-">上: -</option>
                  </select>
                  <select
                    className="select-input"
                    value={selectedComp.props.sumBottomSign ?? '-'}
                    onChange={(e) =>
                      onUpdateComponent(
                        selectedComp.id,
                        {},
                        { sumBottomSign: e.target.value as '+' | '-' | 'none' },
                      )
                    }
                    title="下入力極性"
                  >
                    <option value="none">下: なし</option>
                    <option value="+">下: +</option>
                    <option value="-">下: -</option>
                  </select>
                </div>
              </div>
            )}

            {selectedComp.type === 'TEXT_LABEL' && (
              <div className="field-stack">
                <label>フォントサイズ ({selectedComp.props.fontSize ?? 14}px)</label>
                <input
                  type="range"
                  min={10}
                  max={28}
                  value={selectedComp.props.fontSize ?? 14}
                  onChange={(e) =>
                    onUpdateComponent(selectedComp.id, {}, { fontSize: Number(e.target.value) })
                  }
                />
              </div>
            )}

            {/* Per-component Standard Override */}
            <div className="field-stack">
              <label>記号規格の上書き (任意)</label>
              <select
                className="select-input"
                value={selectedComp.props.standardOverride ?? ''}
                onChange={(e) =>
                  onUpdateComponent(
                    selectedComp.id,
                    {},
                    {
                      standardOverride: e.target.value
                        ? (e.target.value as SymbolStandard)
                        : undefined,
                    },
                  )
                }
              >
                <option value="">全体設定 ({STANDARD_LABELS[project.settings.standard]})</option>
                {(Object.keys(STANDARD_LABELS) as SymbolStandard[]).map((k) => (
                  <option key={k} value={k}>
                    {STANDARD_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            {/* Compatible Replacement */}
            {(() => {
              const repls = getCompatibleReplacementTypes(selectedComp.type);
              if (repls.length === 0) return null;
              return (
                <div className="field-stack">
                  <label>パーツ差し替え (配線維持)</label>
                  <select
                    className="select-input"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) {
                        onReplaceComponent(selectedComp.id, e.target.value as ComponentType);
                      }
                    }}
                  >
                    <option value="">別の互換素子へ差し替え...</option>
                    {repls.map((t) => (
                      <option key={t} value={t}>
                        {COMPONENT_CATALOG[t].name}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })()}

            <div className="inspector-actions">
              <button className="mini-btn" onClick={() => onDeleteSelection(true)}>
                配線を残して削除
              </button>
              <button className="mini-btn danger-btn" onClick={() => onDeleteSelection(false)}>
                <Trash2 size={13} /> 削除
              </button>
            </div>
          </div>
        )}

        {selectedWire && (
          <div className="inspector-section">
            <div className="inspector-badge-row">
              <span className="inspector-type-badge">WIRE</span>
              <span className="inspector-type-name">配線プロパティ</span>
            </div>

            <div className="field-stack">
              <label>ネットラベル (数式対応)</label>
              <input
                className="text-input"
                value={selectedWire.netLabel ?? ''}
                placeholder="例: V_A, I_1, E(s)"
                onChange={(e) => onUpdateWire(selectedWire.id, { netLabel: e.target.value })}
              />
            </div>

            <div className="field-stack">
              <label>電流・信号方向矢印</label>
              <select
                className="select-input"
                value={selectedWire.arrow ?? 'none'}
                onChange={(e) =>
                  onUpdateWire(selectedWire.id, {
                    arrow: e.target.value as 'none' | 'forward' | 'backward',
                  })
                }
              >
                <option value="none">なし</option>
                <option value="forward">順方向 (→)</option>
                <option value="backward">逆方向 (←)</option>
              </select>
            </div>

            <div className="inspector-actions">
              <button className="mini-btn" onClick={() => onRerouteWire(selectedWire.id)}>
                <RefreshCw size={13} /> 自動再レイアウト
              </button>
              <button className="mini-btn danger-btn" onClick={() => onDeleteSelection(false)}>
                <Trash2 size={13} /> 削除
              </button>
            </div>
          </div>
        )}

        {totalSelected > 1 && (
          <div className="inspector-section">
            <div className="inspector-badge-row">
              <span className="inspector-type-badge">MULTI</span>
              <span className="inspector-type-name">
                {selectedComponentIds.size} 素子 / {selectedWireIds.size} 配線を選択中
              </span>
            </div>
            <div className="btn-row-3">
              <button className="mini-btn" onClick={onRotateSelected}>
                <RotateCw size={13} /> 回転
              </button>
              <button className="mini-btn" onClick={() => onFlipSelected('x')}>
                <FlipHorizontal2 size={13} /> 左右
              </button>
              <button className="mini-btn" onClick={() => onFlipSelected('y')}>
                <FlipVertical2 size={13} /> 上下
              </button>
            </div>
            <button className="mini-btn danger-btn" onClick={() => onDeleteSelection(false)}>
              <Trash2 size={13} /> 選択をすべて削除
            </button>
          </div>
        )}

        {totalSelected === 0 && sheet && (
          <div className="inspector-section">
            <div className="inspector-badge-row">
              <span className="inspector-type-badge">SHEET</span>
              <span className="inspector-type-name">シート情報</span>
            </div>

            <div className="field-stack">
              <label>シート名</label>
              <input
                className="text-input"
                value={sheet.name}
                onChange={(e) => onRenameSheet(sheet.id, e.target.value)}
              />
            </div>

            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-val">{sheet.components.length}</div>
                <div className="stat-lbl">配置素子</div>
              </div>
              <div className="stat-card">
                <div className="stat-val">{sheet.wires.length}</div>
                <div className="stat-lbl">配線数</div>
              </div>
            </div>

            <div className="field-stack">
              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={project.settings.showPinDots}
                  onChange={onToggleShowPinDots}
                />
                編集中に端子ガイド点を表示
              </label>
            </div>

            <div className="inspector-tip">
              <strong>操作ヒント:</strong>
              <ul>
                <li>端子をクリック → 別の端子または配線上でクリックして直交接続</li>
                <li>配線は常に角ばった 90° で描画・出力されます</li>
                <li>
                  <code>R_1</code>, <code>V_&#123;DD&#125;</code>, <code>10k\Omega</code>{' '}
                  で数式ラベル
                </li>
                <li>選択した配線の線分や角をドラッグして手動微調整できます</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
