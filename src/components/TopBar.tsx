import React, { useRef, useState } from 'react';
import {
  Activity,
  Download,
  FolderOpen,
  Grid,
  HelpCircle,
  MessageSquarePlus,
  Moon,
  Plus,
  Redo2,
  Save,
  Sparkles,
  Spline,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { STANDARD_LABELS } from '../core/catalog';
import { resolveOpenTabIds } from '../core/tabs';
import { CrossingStyle, ProjectDocument, SymbolStandard } from '../core/types';
import { APP_VERSION } from '../core/version';

interface TopBarProps {
  project: ProjectDocument;
  canUndo: boolean;
  canRedo: boolean;
  onRenameProject: (name: string) => void;
  onRenameSheet: (sheetId: string, name: string) => void;
  onSelectSheet: (id: string) => void;
  onNewSheet: () => void;
  onCloseTab: (id: string) => void;
  onReorderTabs: (fromId: string, toId: string, position: 'before' | 'after') => void;
  onUndo: () => void;
  onRedo: () => void;
  onChangeStandard: (std: SymbolStandard) => void;
  onToggleCanvasTheme: () => void;
  onToggleRouteMode: () => void;
  onToggleCrossingStyle: (style: CrossingStyle) => void;
  onToggleGrid: () => void;
  onSaveProject: () => void;
  onLoadProjectFile: (file: File) => void;
  onOpenExport: () => void;
  onOpenShortcuts: () => void;
  onOpenFeedback: () => void;
  onLoadSamples: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  project,
  canUndo,
  canRedo,
  onRenameProject,
  onRenameSheet,
  onSelectSheet,
  onNewSheet,
  onCloseTab,
  onReorderTabs,
  onUndo,
  onRedo,
  onChangeStandard,
  onToggleCanvasTheme,
  onToggleRouteMode,
  onToggleCrossingStyle,
  onToggleGrid,
  onSaveProject,
  onLoadProjectFile,
  onOpenExport,
  onOpenShortcuts,
  onOpenFeedback,
  onLoadSamples,
}) => {
  const openFileRef = useRef<HTMLInputElement>(null);
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [editingTabName, setEditingTabName] = useState('');
  const [dropHint, setDropHint] = useState<{
    targetId: string;
    position: 'before' | 'after';
  } | null>(null);

  const { settings } = project;
  const openIds = resolveOpenTabIds(project);
  const sheets = openIds.map((id) => project.sheets[id]).filter(Boolean);

  const commitRename = (sheetId: string) => {
    const trimmed = editingTabName.trim();
    setEditingTabId(null);
    if (trimmed) onRenameSheet(sheetId, trimmed);
  };

  return (
    <header className="topbar">
      <div className="topbar-row main-toolbar">
        {/* Brand + Project Name */}
        <div className="toolbar-group brand-group">
          <div className="brand-logo" title={`SchaltFlow Analog ${APP_VERSION.full}`}>
            <Activity size={18} className="accent-amber" />
            <span className="brand-logo-text">
              SchaltFlow <span className="accent-amber">Analog</span>
            </span>
            <span className="brand-version">{APP_VERSION.short}</span>
          </div>
          <input
            className="project-name-input"
            value={project.name}
            onChange={(e) => onRenameProject(e.target.value)}
            title="プロジェクト名"
          />
        </div>

        {/* Standard Selector + Paper/Dark + Crossing + Route Mode */}
        <div className="toolbar-group">
          <label className="select-pill" title="回路記号の標準規格 (IEC/JIS・IEEE/ANSI・旧JIS)">
            <span>規格</span>
            <select
              value={settings.standard}
              onChange={(e) => onChangeStandard(e.target.value as SymbolStandard)}
            >
              {(Object.keys(STANDARD_LABELS) as SymbolStandard[]).map((k) => (
                <option key={k} value={k}>
                  {STANDARD_LABELS[k]}
                </option>
              ))}
            </select>
          </label>

          <button
            className={`pill-btn ${settings.canvasTheme === 'paper' ? 'active-amber' : ''}`}
            onClick={onToggleCanvasTheme}
            title="キャンバス背景を紙面(白) / ダークで切替"
          >
            {settings.canvasTheme === 'paper' ? <Sun size={14} /> : <Moon size={14} />}
            <span>{settings.canvasTheme === 'paper' ? '紙面 (白)' : 'ダーク'}</span>
          </button>

          <button
            className={`pill-btn ${settings.routeMode === 'grid' ? 'active-blue' : ''}`}
            onClick={onToggleRouteMode}
            title="配線モード切替: グリッド直交自動配線 / 自由配線 (G)"
          >
            {settings.routeMode === 'grid' ? <Grid size={14} /> : <Spline size={14} />}
            <span>{settings.routeMode === 'grid' ? '直交グリッド' : '自由配線'}</span>
          </button>

          <label className="select-pill" title="非接続の直交配線交差の表現">
            <span>交差</span>
            <select
              value={settings.crossingStyle}
              onChange={(e) => onToggleCrossingStyle(e.target.value as CrossingStyle)}
            >
              <option value="straight">直交 (標準)</option>
              <option value="bridge">ブリッジ (弧)</option>
            </select>
          </label>

          <button
            className={`icon-btn ${settings.showGrid ? 'active-blue' : ''}`}
            onClick={onToggleGrid}
            title="グリッド点の表示切替"
          >
            <Grid size={15} />
          </button>
        </div>

        <div className="divider" />

        {/* Undo / Redo */}
        <div className="toolbar-group">
          <button
            className="icon-btn"
            onClick={onUndo}
            disabled={!canUndo}
            title="元に戻す (Ctrl+Z)"
          >
            <Undo2 size={15} />
          </button>
          <button
            className="icon-btn"
            onClick={onRedo}
            disabled={!canRedo}
            title="やり直す (Ctrl+Y)"
          >
            <Redo2 size={15} />
          </button>
        </div>

        {/* Right File & Publication Export Actions */}
        <div className="toolbar-group right-group">
          <button className="pill-btn" onClick={onLoadSamples} title="サンプル回路集を読み込む">
            <Sparkles size={14} />
            <span>サンプル</span>
          </button>
          <button
            className="icon-btn"
            onClick={onSaveProject}
            title="プロジェクト保存 (.sfanalog.json)"
          >
            <Save size={15} />
          </button>
          <button
            className="icon-btn"
            onClick={() => openFileRef.current?.click()}
            title="プロジェクト読込 (.sfanalog.json / .lacirc.json)"
          >
            <FolderOpen size={15} />
          </button>
          <input
            ref={openFileRef}
            type="file"
            accept=".json,.sfanalog.json,.lacirc.json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onLoadProjectFile(f);
              e.target.value = '';
            }}
          />

          <button
            className="pill-btn primary-export-btn"
            onClick={onOpenExport}
            title="SVG / PNG / LaTeX (CircuiTikZ) / Typst 出力 (E)"
          >
            <Download size={14} />
            <span>SVG / TeX / Typst 出力</span>
          </button>

          <button
            className="icon-btn"
            onClick={onOpenFeedback}
            title="フィードバック・不具合報告 (GitHub Issue)"
            aria-label="フィードバック・不具合報告 (GitHub Issue)"
          >
            <MessageSquarePlus size={15} />
          </button>

          <button
            className="icon-btn"
            onClick={onOpenShortcuts}
            title="操作ガイド・ショートカット (?)"
          >
            <HelpCircle size={15} />
          </button>
        </div>
      </div>

      {/* Sheet Tabs Bar */}
      <div className="topbar-row tabs-bar">
        <div className="tabs-list">
          {sheets.map((sheet) => {
            const isActive = project.activeSheetId === sheet.id;
            const isEditing = editingTabId === sheet.id;
            const isDragging = dragTabId === sheet.id;
            const hintClass =
              dropHint?.targetId === sheet.id
                ? dropHint.position === 'before'
                  ? 'drop-before'
                  : 'drop-after'
                : '';
            return (
              <div
                key={sheet.id}
                className={`circuit-tab ${isActive ? 'active' : ''} ${isDragging ? 'dragging-tab' : ''} ${hintClass}`}
                draggable={!isEditing}
                onClick={() => onSelectSheet(sheet.id)}
                onDoubleClick={() => {
                  setEditingTabId(sheet.id);
                  setEditingTabName(sheet.name);
                }}
                onDragStart={(e) => {
                  setDragTabId(sheet.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (!dragTabId || dragTabId === sheet.id) return;
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pos = e.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
                  setDropHint({ targetId: sheet.id, position: pos });
                }}
                onDragLeave={() => setDropHint((p) => (p?.targetId === sheet.id ? null : p))}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragTabId && dropHint && dragTabId !== sheet.id) {
                    onReorderTabs(dragTabId, sheet.id, dropHint.position);
                  }
                  setDragTabId(null);
                  setDropHint(null);
                }}
                onDragEnd={() => {
                  setDragTabId(null);
                  setDropHint(null);
                }}
                title="ダブルクリックでシート名を変更"
              >
                {isEditing ? (
                  <input
                    className="tab-rename-input"
                    value={editingTabName}
                    autoFocus
                    onChange={(e) => setEditingTabName(e.target.value)}
                    onBlur={() => commitRename(sheet.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(sheet.id);
                      else if (e.key === 'Escape') setEditingTabId(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <span>{sheet.name}</span>
                )}
                <button
                  className="tab-close-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(sheet.id);
                  }}
                  title="タブを閉じる"
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
          <button
            className="mini-btn add-tab-btn"
            onClick={onNewSheet}
            title="新しい回路シートを追加"
          >
            <Plus size={13} />
            <span>新規シート</span>
          </button>
        </div>
      </div>
    </header>
  );
};
