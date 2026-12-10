---
type: architecture
title: SchaltFlow Analog アーキテクチャ設計書
description: 技術選定、ディレクトリ構成、規格対応記号システム、A* 直交ルータ、SVG/CircuiTikZ/Typst 出力、Cloudflare Workers 配信構成
tags: [architecture, schematic, routing, svg, circuitikz, typst, cloudflare-workers]
generated:
  by: agent/antigravity
  at: 2026-12-03T23:59:00+09:00
---

# SchaltFlow Analog アーキテクチャ設計書

## 1. 技術選定と構成方針

| レイヤー          | 採用技術                                            | 採用理由                                                                                                             |
| ----------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| ツールチェーン    | **Vite+ (`vite-plus` / `vp`)**                      | Vite 8 + Vitest + Oxlint + Oxfmt を単一 CLI で統合（LogicFlow と同一ツールチェーン）                                 |
| フロントエンド UI | React 19 + TypeScript                               | LogicFlow と共通の操作感・モダン UI クローム、静的バンドルで Cloudflare Workers へ即時デプロイ可能                   |
| キャンバス描画    | HTML5 Canvas 2D (High-DPI 対応)                     | 高速 60fps インタラクティブ編集、紙面（白）／ダークテーマ即切替、JIS/IEC/IEEE 規格記号の精密描画                     |
| 純粋コア & 出力層 | Pure TypeScript (`src/core/`)                       | DOM 非依存でユニットテスト可能。記号ジオメトリ・A* ルータ・SVG/TeX/Typst 出力・将来の MNA ソルバ基盤                 |
| デプロイ構成      | Cloudflare Workers Static Assets (`wrangler.jsonc`) | `name: "schaltflow-analog"`, `assets.directory: "./dist"`, `assets.base_path: "/analog"` によるサブパス SPA 静的配信 |

## 2. ディレクトリ構成

```text
SchaltFlow-Analog/
├── AGENTS.md                   # AI エージェント向け開発ガイドライン
├── README.md                   # 公開用トップページ・操作概要
├── CHANGELOG.md                # 変更履歴 (vx.y-rz.w)
├── LICENSE                     # MIT License
├── docs/                       # Open Knowledge Format (OKF) ナレッジバンドル
│   ├── index.md                # OKF 目次
│   ├── main.md                 # [人間専用] 初期要求・要件定義書
│   ├── scope.md                # スコープ・非ゴール
│   ├── architecture.md         # 本ドキュメント
│   ├── features.md             # 機能仕様・素子一覧・出力仕様
│   └── versioning.md           # バージョン管理 & jj 運用ルール
├── src/
│   ├── core/                   # DOM 非依存の純粋 TypeScript
│   │   ├── types.ts            # 回路・素子・配線・規格・エクスポート設定型
│   │   ├── version.ts          # package.json 連動バージョンフォーマッタ
│   │   ├── feedback.ts         # GitHub Issue フィードバック URL 生成（個人情報なし）
│   │   ├── mathLabel.ts        # 下付き/上付き/ギリシャ文字/上線 (~{...}) パーサ & TeX/Typst 変換
│   │   ├── catalog.ts          # 回路素子定義・端子配置・回転/反転変換・バウンディング計算
│   │   ├── symbols.ts          # 規格別 (IEC/JIS, IEEE/ANSI, 旧JIS) 統一ベクタプリミティブ生成
│   │   ├── routing.ts          # A* 障害物回避直交ルータ・手動ドラッグ・T字接続・交差検出
│   │   ├── tabs.ts             # シートタブ順序管理
│   │   ├── samples.ts          # サンプル回路（反転増幅器 / RC LPF / CMOSインバータ / 制御ブロック）
│   │   └── exporters/
│   │       ├── svg.ts          # 出版品質 SVG エクスポータ（白/透過背景選択・黒線描画）
│   │       ├── circuitikz.ts   # LaTeX CircuiTikZ エクスポータ
│   │       └── typst.ts        # Typst (@preview/zap) エクスポータ
│   ├── canvas/                 # Canvas 2D 描画 & ヒットテスト層
│   │   ├── hitTest.ts          # 座標変換・ピン/素子/配線/ハンドル判定・慣性スクロール計算
│   │   └── renderer.ts         # 統一ベクタプリミティブ駆動の Canvas 2D レンダラ（シャープ90°配線）
│   ├── store/
│   │   └── useSchematicStore.ts # Undo/Redo・localStorage自動保存・クリップボード・シート管理
│   ├── components/             # UI レイヤー（LogicFlow 統一操作感）
│   │   ├── TopBar.tsx          # ツールバー・規格切替・紙面/ダーク切替・タブバー・出力起動
│   │   ├── ComponentPalette.tsx # 検索付きカテゴリ別パーツパレット（SVGミニプレビュー付き）
│   │   ├── SchematicCanvas.tsx # ドラッグ・A*配線・手動調整・慣性パン＆ズームキャンバス
│   │   ├── InspectorPanel.tsx  # 記号名(RefDes)・定数(Value)・向き/反転・ラベル位置・配線設定
│   │   ├── ContextMenu.tsx     # 右クリックコンテキストメニュー
│   │   └── Modals.tsx          # SVG/PNG/CircuiTikZ/Typst 出力モーダル・ショートカット一覧
│   ├── App.tsx
│   ├── main.tsx
│   └── styles.css
├── tests/                      # Vitest ユニットテスト群
├── wrangler.jsonc              # Cloudflare Workers 設定 (schaltflow-analog, base_path: /analog)
├── vite.config.ts              # Vite+ 統合設定
└── package.json
```

## 3. 単一ソース記号ジオメトリ (`src/core/symbols.ts`)

Canvas 2D 画面表示と出版用 SVG 出力の見た目が 1px も乖離しないよう、各素子・各標準規格（`iec`, `ieee`, `jis-legacy`）の描画を **DOM 非依存のベクタプリミティブ列 (`SymbolPrimitive[]`)** として生成する設計を採用しています。

- **Canvas 2D (`src/canvas/renderer.ts`)** は `SymbolPrimitive[]` を Canvas パスへ描画します。
- **SVG エクスポータ (`src/core/exporters/svg.ts`)** は同じ `SymbolPrimitive[]` をそのままクリーンな `<path>` / `<line>` / `<circle>` / `<polygon>` / `<text>` へシリアライズします。
- これにより、エディタ画面と書き出した SVG / PNG が完全に一致します。

## 4. 直交配線（シャープ角）と A* ルータ (`src/core/routing.ts`)

- LogicFlow の A* 障害物回避・重なり回避・同一ネット幹線共有ルータを継承しつつ、電気回路図の慣例に従い **配線の曲がり角は角ばったシャープな 90° 角（`lineJoin = 'miter'`）** で描画・出力します。
- 非接続の直交交差については、レポート・教科書の流儀に合わせて **「そのまま交差（直交）」** と **「ブリッジ（半円ホップ）」** をプロジェクト設定およびエクスポート設定で切り替え可能です。

## 5. SchaltFlow Hub クラウド同期 (`src/core/cloudSync.ts`, `src/store/useCloudSync.ts`, `src/components/CloudSyncUi.tsx`)

- **Local-First 原則**: 未ログイン・オフライン・スタンドアロン開発時でも `/api/me` を安全に処理し、`localStorage`（`schaltflow-analog:*`）で完全動作します。
- **自動同期と楽観的ロック**: `?project=<id>` からの読込、2.5 秒デバウンス自動保存（`PUT /api/projects/:id` + `expectedRevision`）、オフライン時 `dirty` 保持＆オンライン復帰時自動リトライ、タブ復帰時（`visibilitychange`）のリビジョン差分チェックを備えます。
- **競合解決 (409 Conflict)**: 他端末でリビジョンが進んでいた場合は自動保存を停止し、「クラウド最新版を読込」「この端末で上書き」「別名でクラウドに新規保存」の 3 択モーダルを表示します。
