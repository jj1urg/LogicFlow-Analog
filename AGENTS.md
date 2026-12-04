# AGENTS.md — LogicFlow Analog 開発ガイドライン

このファイルは、LogicFlow Analog リポジトリで作業する AI エージェントおよび開発者向けの共通ルールを定義します。

---

## 1. ナレッジ参照（Open Knowledge Format）

- 本リポジトリのドキュメントは `docs/` ディレクトリを **Open Knowledge Format (OKF)** の Knowledge Bundle として構造化しています。
- 仕様や設計を確認する際は、まず [`docs/index.md`](./docs/index.md) を読み込み、必要なドキュメント（[`docs/scope.md`](./docs/scope.md), [`docs/architecture.md`](./docs/architecture.md), [`docs/features.md`](./docs/features.md), [`docs/versioning.md`](./docs/versioning.md) 等）へ辿ってください。
- 機能追加や提案を行う際は、[`docs/scope.md`](./docs/scope.md) に定義された **スコープと非ゴール（やらないこと）** を尊重してください。
- `docs/` 配下に新しいドキュメントを追加する場合は、OKF に従い YAML フロントマター（`type`, `title`, `description`, `tags`, `generated`）を付与し、`docs/index.md` へ登録してください。

---

## 2. 人間専用ファイルの保護（厳守）

以下のファイルは **人間（プロジェクトオーナー）が直接記述・管理する専用ファイル** です：

- `docs/main.md`（初期要求・要件定義書）
- `docs/memo.md`（存在する場合：人間の改善メモ・タスクメモ）

**ルール:**

- AI エージェントは上記ファイルを **読み取ることは自由** ですが、**ユーザーから明示的な編集指示がない限り、内容の変更・追記・削除・自動フォーマットを一切行ってはいけません**。
- これらのファイルは `vite.config.ts` の `fmt.ignorePatterns` に登録されています。除外設定を削除しないでください。

---

## 3. LogicFlow（デジタル版）との操作感の統一と意図的な差異

LogicFlow Analog は LogicFlow エコシステムの一員であり、UI/UX の基本操作感を LogicFlow と統一しつつ、電気・電子回路図としての品質を最優先します：

- **統一する操作感**: 左パレットからのドラッグ＆ドロップ／クリック配置、端子クリックによる A* 自動直交配線・自由配線、配線維持のパーツ差し替え、配線のセグメント／角ハンドル手動微調整、フローティング終端の延長、トラックパッド／マウス適応操作、Undo/Redo、ショートカット体系、リサイズ可能サイドバー。
- **意図的な差異**:
  - **配線の曲がり角は角ばったまま（シャープな 90° 角）** とし、LogicFlow のような角丸フィレットは適用しません。
  - **紙面品質の回路図表現** を重視し、規格記号（IEC/JIS・IEEE/ANSI・旧JIS）・数式ラベル（下付き／上付き／ギリシャ文字／上線）・高品質エクスポート（SVG / PNG / CircuiTikZ / Typst `zap`）を中核機能とします。

---

## 4. バージョン管理 & VCS 運用

詳細なルールは [`docs/versioning.md`](./docs/versioning.md) を参照してください。

- 本プロジェクトでは LogicFlow と共通の独自バージョニング形式 **`vx.y-rz.w`** を採用します。
  - `package.json` の `version` は SemVer 互換の **`x.y.0-rz.w`** 形式で同期します。
  - バージョン番号と [`CHANGELOG.md`](./CHANGELOG.md) の更新は、**1 つのタスク／修正・機能追加のまとまりが完了したタイミング** で行います。
- コミットメッセージ／`jj describe` は `:絵文字: プレフィックス: 要約` 形式に従います。
- VCS は Git と **Jujutsu (`jj`)** の共存（colocated）リポジトリとして運用します（通常開発 `develop`、リリース `main`）。

---

## 5. 開発・検証コマンド

ツールチェーンとして **Vite+ (`vp`)** を使用しています。コード変更後は以下で検証してください：

```bash
npm test        # vp test run（ユニット・結合テスト）
npm run check   # vp check（型チェック付きリント・フォーマット確認）
npm run build   # vp build（プロダクションビルド確認）
```

---

## 6. 設計上の重要原則

- `src/core/` は **DOM 非依存の純粋な TypeScript** に保ちます（将来の MNA ソルバや Rust + WASM 移行、CLI エクスポート対応を想定）。ブラウザ API や React への依存を持ち込まないでください。
- 仕様変更やコンポーネント・エクスポート仕様の変更を行った場合は、実装とあわせて `docs/features.md` / `docs/architecture.md` / `CHANGELOG.md` を最新状態に保ってください。

---

## 7. LogicFlow-Suite ワークスペース連携（マルチリポジトリ運用）

本リポジトリ（`LogicFlow-Analog/`）は、親ディレクトリ `LogicFlow-Suite/` 配下に配置した **`LogicFlow-Suite.code-workspace`** によるマルチフォルダワークスペースの一部として、中心プロジェクト `../LogicFlow/` と並べて運用します。親ディレクトリ自体は Git / Jujutsu の管理対象外です。

### ワークスペース構成

- `../LogicFlow/`（開発の中心） — デジタル論理回路リアルタイムシミュレータ本体（独立 Git + `jj` リポジトリ）
  - 詳しいルール・仕様は `../LogicFlow/AGENTS.md` および `../LogicFlow/docs/index.md`、エコシステム全体構想は `../LogicFlow/docs/roadmap.md` を参照してください。
- `LogicFlow-Analog/`（本リポジトリ） — 出版品質の電気・電子回路図エディタ＆将来アナログ／混在シミュレータ（独立 Git + `jj` リポジトリ）
  - 詳しい仕様は [`docs/index.md`](./docs/index.md) を参照してください。

### 相互参照・連携時のポイント

- **操作感（UX）の同期**: `../LogicFlow/` 側で操作性（キャンバス操作、パレット、インスペクタ、ショートカット、サイドバー挙動など）が進歩した際に、本リポジトリへ反映する用途で両リポジトリを並べて参照・開発します（意図的な仕様差は上記「3. LogicFlow（デジタル版）との操作感の統一と意図的な差異」に従います）。
- **VCS 操作の注意**: 親ディレクトリ `LogicFlow-Suite/` 直下には `.git` / `.jj` を作らず、必ず各サブディレクトリ（`LogicFlow/` または `LogicFlow-Analog/`）をルートとして `jj` / `git` コマンドを実行してください。
- **人間専用ファイルの保護**: 両リポジトリの `docs/main.md`（および `docs/memo.md`）はプロジェクトオーナー専用のため、明示的な指示なしに編集・追記・削除・自動フォーマットを行わないでください。
