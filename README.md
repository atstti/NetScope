# NetScope

**Professional Network Analyzer** by **ai_atsushi**

Cloudflare Edge への通信を計測する Electron デスクトップアプリです。円形メーター、実測グラフ、主要な測定値、9用途の回線品質評価を1画面にまとめています。Quick Test と Full Test に対応し、Cloudflare Realtime の TURN キーを設定するとパケット損失も測定できます。

## ダウンロード

v0.2.3 試用版では、右上の **Display settings → Theme** で Dark、Light、System を切り替えられます。お使いの機種に合うファイルを1つ選んでください。[v0.2.3 リリースページ](https://github.com/atstti/NetScope/releases/tag/desktop-preview-0.2.3-47669236756)

| 機種 | ダウンロード |
| --- | --- |
| Mac Apple Silicon（Mシリーズ） | [v0.2.3 DMG](https://github.com/atstti/NetScope/releases/download/desktop-preview-0.2.3-47669236756/NetScope-0.2.3-mac-arm64-preview.dmg) |
| Windows 11 x64 | [v0.2.3 インストーラー](https://github.com/atstti/NetScope/releases/download/desktop-preview-0.2.3-47669236756/NetScope-0.2.3-win-x64.exe) · [v0.2.3 ポータブル版](https://github.com/atstti/NetScope/releases/download/desktop-preview-0.2.3-47669236756/NetScope-0.2.3-windows-x64-portable.exe) |
| Intel Mac | [Mac へのローカルインストール手順](docs/manual-ja.md#mac-へのローカルインストール) |

Apple Silicon 版は Apple 公証前の試用版です。初回起動時に開発元を確認できない旨が表示された場合は、システム設定の「プライバシーとセキュリティ」で「このまま開く」が表示されるか確認してください。[Apple の案内](https://support.apple.com/ja-jp/102445)

Intel Mac 向けの配布用 DMG は署名の修正待ちです。

## ドキュメント

- [日本語操作マニュアル](docs/manual-ja.md)
- [測定仕様とデータの取り扱い](docs/measurement.md)
- [用途別の評価ルールとしきい値](docs/measurement.md#用途別の品質評価)
- [依存関係とライセンス](docs/dependencies.md)
- [パケット損失を有効にする TURN 設定](docs/turn-ja.md)

## 起動

Node.js 24、npm、GUI を使えるデスクトップ環境が必要です。Cloudflare への HTTPS 通信は測定を承認した時点で始まります。

```sh
npm ci
npm run build
npm start
```

レンダラーをブラウザーで開発する場合は `npm run dev` を使います。Vite が表示する URL を開いてください。デスクトップ版では独自の `app://netscope` オリジンから同じレンダラーを読み込みます。

## 対象 OS とビルド

| 対象 | 成果物 | コマンド |
| --- | --- | --- |
| macOS 13 Ventura 以降、Apple Silicon / Intel | アーキテクチャ別 DMG | `npm run dist:mac` |
| Windows 11 x64 | NSIS インストーラーとポータブル EXE | `npm run dist:win` |

成果物は `release/` に生成されます。DMG は macOS でビルドします。GitHub Actions の Desktop build は `main` への push、`v*` タグ、手動実行に対応します。公開用のタグでは Developer ID で署名した DMG に Apple の公証チケットを添付し、配布ファイルの検証を通過してから各インストーラーを GitHub Releases に公開します。macOS 13 は Electron の対応範囲です。[macOS 版の配布手順](docs/macos-release-ja.md)

## テスト

```sh
npm test
npm run build
npm run test:desktop
npm run test:live
```

`test:desktop` は測定先への通信を遮断した Electron スモークテストです。同意、キャンセル、API エラーからの復旧、グラフと評価画面、権限設定を確認します。Cloudflare への通信を行う場合は `test:live` を明示的に実行します。Quick Test の測定ペイロードは最大約 12 MB に加え通信オーバーヘッドが発生します。GUI のない Linux では実行時に仮想ディスプレイを提供してください。

## 実装範囲

| Phase | 範囲 |
| --- | --- |
| 1 | Electron 構成、UI、計器表示、アプリアイコン |
| 2 | Cloudflare 公式測定エンジン、通信同意、実測メーター、基本診断、エラー時の再試行 |
| 3 | 帯域、アイドル遅延、ジッター、負荷時遅延の実測グラフと時間軸ズーム、9用途の品質評価としきい値表示 |
| 4–6 | 履歴、エクスポート、監視モード、自動測定、トレイ、コンパクトモード、全設定項目、配布署名と実機検証は今後の対象。初期版のテスト・パッケージ構成と CI を収録 |

測定値はセッション中に保持されます。未取得の指標は `N/A` と表示します。Cloudflare のエンジンは MIT License です。[公式エンジン](https://github.com/cloudflare/speedtest)
