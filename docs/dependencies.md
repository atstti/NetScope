# 依存関係とライセンス

開発時に npm の公開メタデータ、配布パッケージの型定義とライセンス、下記の公式資料を確認しました（2026 年 12 月 4 日 JST）。バージョンは `package.json` と `package-lock.json` に固定しています。

| 依存関係 | バージョン / ライセンス | 確認資料 |
| --- | --- | --- |
| Electron | 45.6.1 / MIT、同梱 Chromium 等のライセンスは Electron に付属 | [リリース](https://releases.electronjs.org/release/v45.6.1)、[セキュリティ](https://www.electronjs.org/docs/latest/tutorial/security) |
| Cloudflare Speedtest | 1.17.0 / MIT、ランタイム依存なし | [公式 API とソース](https://github.com/cloudflare/speedtest)、[npm](https://www.npmjs.com/package/@cloudflare/speedtest/v/1.17.0) |
| React / React DOM | 19.3.1 / MIT | [公式 API](https://react.dev/reference/react) |
| TypeScript | 6.0.3 / Apache-2.0 | [TypeScript 6.0](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html) |
| Vite / React プラグイン | 8.4.1 / 6.3.1・MIT | [Vite ガイド](https://vite.dev/guide/)、[React プラグイン](https://github.com/vitejs/vite-plugin-react) |
| Tailwind CSS / Vite プラグイン | 4.3.5 / MIT | [Vite 統合手順](https://tailwindcss.com/docs/installation/using-vite) |
| Apache ECharts | 6.1.0 / Apache-2.0 | [モジュールの読み込み](https://echarts.apache.org/handbook/en/basics/import/) |
| Lucide React | 1.87.0 / ISC | [Lucide React](https://lucide.dev/guide/packages/lucide-react) |
| electron-builder | 26.18.1 / MIT | [構成](https://www.electron.build/configuration.html) |
| Playwright | 1.65.2 / Apache-2.0 | [Electron テスト API](https://playwright.dev/docs/api/class-electron) |
| Fontsource (Inter, IBM Plex Mono, Space Grotesk) | 5.3.0 / OFL-1.1 | [Fontsource ドキュメント](https://fontsource.org/docs/getting-started/introduction) |

ブラウザー向け依存関係は Vite でバンドルし、Electron には成果物のみを搭載します。ビルド処理で `notices/` にバンドル済みパッケージと推移的ランタイム依存のライセンス文書を収集し、インストーラー等に収録します。開発ツールには npm のライセンスメタデータと各配布物のライセンスが適用されます。ビルド時の監査結果に対応するため、electron-builder が利用する `tar` と `minimatch` を `overrides` で修正版に固定しています。

Electron 44 以降の macOS 最低バージョンは 13 Ventura です。NetScope は Electron 45 を使用し、macOS 13 をアプリの最小バージョンとして設定しています。測定エンジンのブラウザー API は同梱 Chromium 上で動作します。[Electron 44 の OS 要件](https://www.electronjs.org/blog/electron-44-0)

NetScope のソースコードとアプリアイコンに対する公開ライセンスは未指定です。第三者依存関係にはそれぞれのライセンスが適用されます。
