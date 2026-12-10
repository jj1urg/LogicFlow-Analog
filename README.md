# SchaltFlow Analog

- **ライブデモ (Web App)**: https://schaltflow.arrow-xt.com/analog/ （Cloudflare Workers `schaltflow-analog` により公開）

レポート・講義資料・論文にそのまま使える高品質な電気・電子回路図を、GUI で直感的に作成できる Web 回路図エディタです。

SchaltFlow Logic の直感的な操作感（ドラッグ＆ドロップ配置・端子クリック自動直交配線・手動経路微調整）を引き継ぎつつ、一般の回路図に則った **角ばった（シャープ 90°）配線**、**JIS / IEC / IEEE 規格記号切替**、**数式ラベル描画**、および **SVG / PNG / LaTeX (CircuiTikZ) / Typst (`@preview/zap`) エクスポート** を備えています。

## 主な特徴

- **標準規格のワンクリック切替**: `IEC / JIS (現行)`・`IEEE / ANSI`・`旧JIS (慣用)` に対応
- **豊富な素子ライブラリ**: 受動素子・電源・接地・半導体（ダイオード / BJT / NMOS / PMOS）・オペアンプ・計器・論理ゲート・制御ブロック線図・電流矢印
- **出版品質エクスポート**:
  - **SVG / PNG**: 黒描画、**白背景 / 透過背景** の選択に対応
  - **LaTeX (`CircuiTikZ`)** & **Typst (`@preview/zap`)**: そのまま貼り付け・コンパイルできるコードを生成
- **数式・工学ラベル**: `R_1`, `V_{DD}`, `10k\Omega`, `100\mu F`, `~{RST}` を美しく描画・変換

## クイックスタート

```bash
npm install
npm run dev
```

ビルド・検証コマンド（Vite+ `vp`）：

```bash
npm test
npm run check
npm run build
```

Cloudflare Workers へのデプロイ（`wrangler.jsonc`: `schaltflow-analog`、`base_path: "/analog"`）：

```bash
npm run build
npx wrangler deploy
```

## ドキュメント

- [docs/index.md](./docs/index.md) — ナレッジインデックス（OKF）
- [docs/features.md](./docs/features.md) — 機能仕様・素子一覧・ショートカット
- [docs/architecture.md](./docs/architecture.md) — アーキテクチャ設計
- [docs/versioning.md](./docs/versioning.md) — バージョン管理 & Jujutsu (`jj`) 運用

## License

MIT License — Copyright (c) 2026 JJ1URG
