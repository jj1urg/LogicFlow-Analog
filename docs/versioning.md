---
type: policy
title: バージョン管理・VCS 運用ルール
description: 独自 4 ステータス形式 vx.y-rz.w と SemVer 互換表記、および Jujutsu (jj) の運用方針
tags: [versioning, semver, jj, jujutsu, workflow]
generated:
  by: agent/antigravity
  at: 2026-12-03T23:59:00+09:00
---

# バージョン管理・VCS 運用ルール

本ドキュメントは、LogicFlow Analog における独自バージョニング形式 **`vx.y-rz.w`** と、Git / **Jujutsu (`jj`)** の運用方針を定めます（LogicFlow 本体と共通規則）。

---

## 1. 独自バージョニング形式 (`vx.y-rz.w`)

- `x`: 破壊的変更 (`0` は初期開発フェーズ、`1` 以上で保存形式・仕様の破壊的変更時に加算)
- `y`: 機能追加 (Feature: 新規素子・規格拡張・出力形式追加・UI/UX 機能追加など)
- `z`: 内部ロジック刷新・バグ修正・最適化・テスト拡充
- `w`: 非ロジック更新（ドキュメント・設定・フォーマット・開発管理のみ）
- 上位の桁が上がったら下位の桁はすべて `0` にリセットします。
- `package.json` の `version` は SemVer 2.0.0 互換の **`x.y.0-rz.w`** 形式で同期します。

---

## 2. Jujutsu (`jj`) & Git 運用

- `.git` と `.jj` を共存させる colocated リポジトリとして管理し、GitHub リポジトリへ連携します。
- `develop` を通常の開発ブックマーク、`main` をリリースブックマークとします。
- コミット説明 (`jj describe`) は `:絵文字: プレフィックス: 要約` 形式を使用します：
  - `:tada: init` / `:sparkles: feat` / `:bug: fix` / `:recycle: refactor` / `:white_check_mark: test` / `:memo: docs` / `:wrench: chore` / `:art: style` / `:rocket: release` / `:construction: wip`
