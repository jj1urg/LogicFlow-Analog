# Changelog

本プロジェクトのバージョン管理ルール（`vx.y-rz.w`）および Jujutsu (`jj`) 運用方針の詳細は [`docs/versioning.md`](./docs/versioning.md) を参照してください。

---

## 2026-12-04 — v0.2-r1.0 タッチ／トラックパッド慣性スクロール時の前後振動バグを修正

### 実施内容

- **慣性スクロール中に移動方向へ往復振動する不具合を修正** (`src/components/SchematicCanvas.tsx`):
  - React の再レンダリングごとに古い `vp` state で `vpStateRef.current` を上書きしていた処理を削除し、`vpStateRef` をビューポートの単一の正（Single Source of Truth）として維持するように修正しました。
  - `startInertia` 内の rAF ループから `scheduleVpUpdate`（二重 rAF + 毎フレーム `setVp` 再レンダリング）の呼び出しを排除し、`LogicFlow` と同様に `vpStateRef` から直接 `drawCanvasNow()` を描画して慣性終了／中断時のみ React state へ同期する方式へ統一しました。

## 2026-12-04 — v0.2-r0.0 スマートフォン・タブレット対応（タッチ操作・ドロワーUI）およびデスクトップサイドバー開閉・リサイズ描画の強化

### 実施内容

- **スマートフォン・タブレット向けフルタッチ操作コントローラ実装** (`src/components/SchematicCanvas.tsx`, `src/components/ComponentPalette.tsx`, `src/App.tsx`):
  - 1 本指パン移動（指数減衰慣性スクロール付き）、2 本指ピンチズーム＋同時パン（1 本指へのシームレス遷移・Safari ページピンチ抑止）に対応。
  - 端子・フローティング終端タップによる配線（始点タップ時の 5 グリッド先プレビュー付き）、配線タップ後の可視アンカーハンドル直接ドラッグ、素子／配線の長押し（300ms）による移動・経路調整またはコンテキストメニュー表示、空き領域長押し（500ms）による矩形範囲選択またはメニュー表示を実装。
  - 左パレットからの右方向スワイプ／長押し（260ms）ドラッグでドロワーを自動収納してキャンバスへ直接配置・既存素子上への配線維持差し替えに対応（通常タップ時はドロワーを開いたまま連続配置可能）。
- **3 軸レスポンシブ UI & 下部ステータスバー強化** (`src/App.tsx`, `src/styles.css`, `src/components/SchematicCanvas.tsx`):
  - `(max-width: 900px), (pointer: coarse), (max-height: 520px)` による `.touch-ui` 判定を導入し、スマートフォン・タブレットでは左右パレット／インスペクタを暗転バックドロップ付きのオーバーレイドロワー（初期閉・排他開閉）へ自動切替。
  - 横向きスマートフォン（`max-height: 520px`）向けにスリムヘッダ・コンパクト HUD を適用。
  - キャンバス下部ステータスバー（`.canvas-statusbar`）を LogicFlow と統一し、座標・配線モード・規格チップ、デバイス切替（タッチ UI では自動非表示）、ズーム／フィットボタン、`env(safe-area-inset-bottom)` 対応を整備。
- **デスクトップ向けサイドバー開閉時のゼロ伸縮 Canvas 描画・幅リサイズ強化** (`src/components/SchematicCanvas.tsx`, `src/App.tsx`, `src/styles.css`):
  - `<canvas>` を `position: absolute` で固定し、`ResizeObserver` 内でペイント前に同期的に `canvas.width/height` と `style.width/height` を一致させて再描画 (`drawCanvasNow`) することで、パレット／インスペクタ開閉・リサイズ時の 1 フレーム伸縮やちらつきを完全に解消。
  - サイドバー収納時のスライドアニメーション・リサイズ中のトランジション無効化 (`.is-resizing`)・中央配置 6px リサイズハンドル・ウィンドウ幅上限クランプ (`42%`)・ダブルクリック初期化・フローティング開閉ボタンのスライド表示を実装。

## 2026-12-03 — v0.1-r0.0 初期プロトタイプ構築（GUI 電気回路図エディタ & SVG/PNG/CircuiTikZ/Typst 出力）

### 実施内容

- **リポジトリ・ツールチェーン初期構築**:
  - Jujutsu (`jj`) + Git の colocated リポジトリを `LogicFlow-Analog/` ルートで初期化。
  - Vite+ (`vp`) + React 19 + TypeScript + Cloudflare Workers (`logicflow-analog`) 構成および OKF ドキュメント群を整備。
- **標準規格対応の統一ベクタ記号エンジン (`src/core/catalog.ts`, `src/core/symbols.ts`)**:
  - `IEC / JIS (現行)`・`IEEE / ANSI`・`旧JIS (慣用)` の 3 規格切替に対応した受動素子・電源・接地・半導体（ダイオード / BJT / MOSFET）・オペアンプ・計器・論理ゲート・制御ブロック線図・注釈を実装。
  - 下付き・上付き・ギリシャ文字・否定上線 (`~{...}`) を扱う数式ラベルエンジン (`src/core/mathLabel.ts`) を実装。
- **LogicFlow 統一操作感のインタラクティブ回路図エディタ**:
  - A* 障害物回避自動直交配線（角ばったシャープ 90° 配線）・自由配線・手動線分/頂点ドラッグ調整・フローティング終端延長・配線維持パーツ差し替え・90° 回転・左右/上下反転・紙面(白)/ダークテーマ切替・トラックパッド/マウス適応慣性パンズーム・Undo/Redo・`.lacirc.json` 保存/読込を実装。
- **出版品質エクスポータ (`src/core/exporters/`)**:
  - **SVG**（黒線描画、白背景 / 透過背景選択可）・高解像度 **PNG**・**LaTeX (`CircuiTikZ`)**・**Typst (`@preview/zap`)** 出力およびライブプレビューモーダルを実装。
- **サンプル回路 & ユニットテスト**:
  - 反転増幅回路・RC ローパスフィルタ・CMOS インバータ・フィードバック制御ブロック線図の 4 サンプルと、カタログ・数式ラベル・ルータ・エクスポータのユニットテストを追加。
