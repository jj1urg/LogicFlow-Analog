---
type: specification
title: SchaltFlow Analog 初期要求・要件定義書
description: SchaltFlow Analogの回路図エディタとしての要求・要件定義
tags: ["schaltflow Analog"]
generated:
  by: person/jj1urg
---

# GUI電気回路図エディタ、アナログ・デジタル混在教育用簡易シミュレータ

## Discription

GUIで美しく回路図を作ることができるアプリケーション

詳細は、SchaltFlow-Logic/docs/roadmap.mdのSchaltFlow Analogを参照

## Background

従来の回路図の作成方法とその問題点は、それぞれ
* PowerPointやExcelで作図
    * 元々回路図を作成するためのソフトウェアではないため、綺麗に作成するのに苦労
* TeX/Typstのコードで回路図を作成できるパッケージを使用する
    * 美しく作成できるが、コードを書くのが大変で時間がかかる
* Draw.ioなどのWeb上のエディター
    * 記号が微妙に標準規格に則っていない
* LTSpiceなどのEDAやシミュレーションツール
    * テーマが報告書などにそぐわない
という問題点を抱えている。
本ソフトウェアによって、GUIで気軽に、そして報告書に使用するに足るクオリティの回路図を作成するツールの実現を目指す。

また、教育用途、特に工学系情報科のような、アナログ・デジタル、電気回路・電子回路・論理回路、制御理論を網羅的に学習する学科向けの、これらを統一的に作図、シミュレーションができる機能の実装も目指す。

## Requirement

そのままレポートや講義資料、論文などに使用できる高品質な回路図の作成

現在開発中のSchaltFlow-Logicと似たような操作感を実現
* 素子の配置の操作や、端子をクリックして配線を繋げることができる操作感を引き継ぐ
* ただし、SchaltFlow-Logicでは配線の曲がり角を丸くするなどしているが、本アプリケーションでは一般の回路図に則り角ばったままにする

WebおよびLinuxを想定、基本的にはWeb
* Cloudflare Workersでデプロイを予定
* Workers上の名前は"schaltflow-analog"

シミュレーション機能(すなわち簡易自作SPICEの実装)は将来の機能であり、現時点では実装しなくて良い。

## Out of Scope

* 将来のシミュレーションへの拡充時、複雑なカスタムコンポーネント作成機能

## Features

### Essential

* 基本的な回路素子の実装
    * JIS、IEC、IEEE/ANSIなどの、様々な標準規格に対応した記号
* SVG/TeX/Typst出力機能
    * SVGは、背景は白、回路図は黒
    * 背景透過の有無の選択
など

### Optional

* 論理回路などの高抽象度のデジタルコンポーネント
* 制御理論等のブロック線図作成機能