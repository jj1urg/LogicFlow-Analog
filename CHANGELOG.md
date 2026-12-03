# Changelog

本プロジェクトのバージョン管理ルール（`vx.y-rz.w`）および Jujutsu (`jj`) 運用方針の詳細は [`docs/versioning.md`](./docs/versioning.md) を参照してください。

---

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
