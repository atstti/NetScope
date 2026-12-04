# 測定仕様

## 測定プロファイル

`@cloudflare/speedtest` 1.17.0 の公開 API を使用します。測定先は `https://speed.cloudflare.com` の `/__down` と `/__up` です。ブラウザーの `PerformanceResourceTiming` と Cloudflare のサーバー処理時間を利用するエンジンの計算を採用しています。[公式 API](https://github.com/cloudflare/speedtest#api-reference)

| モード | アイドル遅延のリクエスト数 | DL のサイズ × 回数 | UL のサイズ × 回数 | 全体タイムアウト |
| --- | ---: | --- | --- | ---: |
| Quick | 8 | 0.1 MB × 3、1 MB × 3、5 MB × 1 | 0.1 MB × 3、1 MB × 3 | 60 秒 |
| Full | 20 | 0.1 MB × 5、1 MB × 5、10 MB × 4、25 MB × 3、100 MB × 2 | 0.1 MB × 5、1 MB × 5、10 MB × 4、25 MB × 3 | 150 秒 |

ペイロード見積もりは設定された全リクエストサイズの合計を十進 MB で切り上げた値です。小サイズで十分な測定時間が得られる場合、エンジンは以降の大サイズをスキップします。HTTP/TLS などのオーバーヘッドや負荷時遅延リクエストは別途発生します。個別リクエストのタイムアウトは 10 秒です。Quick と Full のアップロード・ダウンロード速度は各モードのサンプル条件に依存します。

## 値とサンプル

- Download / Upload はエンジンの 90 パーセンタイルを bps から十進 Mbps に変換します。測定中のメーターは対象方向の最新サンプルを表示します。10 Gbps は表示スケールの最大値です。
- Idle Latency、Download Loaded Latency、Upload Loaded Latency はエンジンの中央値です。負荷時遅延は測定時間など、エンジンの採用条件を満たしたリクエストで算出されます。
- Jitter は連続するアイドル遅延の絶対差の平均を用います。ジッターグラフは各連続サンプル間の絶対差を描きます。
- Bufferbloat は `max(0, max(DL 負荷時遅延, UL 負荷時遅延) − アイドル遅延)` です。3 種類すべてが取得できた場合に表示します。用途別品質評価は後続 Phase で実装するため、現版はスコアや閾値で分類しません。
- 帯域の横軸は公式の `measTime` を使います。公式 API がタイムスタンプを返さない遅延チャンネルでは、新規データを受け取ったコールバックの時刻を記録します。同時に通知された点は同じ時刻を持ちます。
- グラフの座標は実測点に基づき、アニメーションは描画の遷移に使用します。`Sample stats` の最小・最大・平均は各チャンネルの実測点の統計です。帯域のサンプルはリクエスト単位であり、ペイロードサイズとは独立して一件ずつ集計します。
- Packet Loss は初期版で `N/A` です。後続の設定には運用者が管理する TURN と、短命の資格情報を発行する HTTPS エンドポイントを用意する必要があります。[公式 TURN 設定例](https://github.com/cloudflare/speedtest/tree/main/example/turn-worker)

## データの取り扱い

利用者の同意後にのみ測定先へ接続します。Cloudflare には接続元 IP と測定用 HTTP リクエストが届きます。NetScope は `logAimApiUrl` と `logMeasurementApiUrl` を無効化しています。測定後にゼロバイトの補助 GET を一回試み、公開 CORS 応答ヘッダーから IP、拠点、ISP 名または ASN を取得できる場合だけ表示します。提供されるヘッダーはエッジや API によって異なります。履歴の永続化は後続 Phase の対象です。[Cloudflare プライバシーポリシー](https://www.cloudflare.com/privacypolicy/)
