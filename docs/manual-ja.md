# NetScope 日本語操作マニュアル

## 起動する

機種に合う配布ファイルを選びます。[ダウンロード一覧](../README.md#ダウンロード)

- Apple Silicon Mac では試用版の DMG を開き、NetScope を「アプリケーション」へ移動します。
- Intel Mac では Mac 上でアプリを作る手順を使えます。[Mac へのローカルインストール](#mac-へのローカルインストール)
- Windows 11 ではインストーラーの EXE を開いて案内に従います。ポータブル版は EXE を起動すると直接使えます。
- ソースから実行する場合は [README の起動手順](../README.md#起動)を参照してください。

macOS が「壊れているため開けません」と表示した場合は、下記のローカルインストールを使えます。[GitHub Releases](https://github.com/atstti/NetScope/releases) [Apple の案内](https://support.apple.com/ja-jp/102445)

## Mac へのローカルインストール

Mac の「ターミナル」に以下をまとめて貼り付け、Return を押します。インターネット接続が必要です。ソースとビルドに必要なツールを取得し、この Mac 上でアプリを作成してから起動します。

```sh
(
  set -e
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  curl -fLsS https://codeload.github.com/atstti/NetScope/tar.gz/refs/heads/main -o "$work/netscope.tar.gz"
  tar -xzf "$work/netscope.tar.gz" -C "$work" --strip-components=1
  /bin/bash "$work/scripts/install-macos-local.sh"
  open -n "$HOME/Applications/NetScope Local.app"
)
```

次回からは Finder の「移動 → フォルダへ移動」で `~/Applications` を開き、`NetScope Local.app` を起動できます。インストール済みのローカル版を入れ直した場合は、前のファイルを同じフォルダ内のバックアップに移動します。

## 測定する

1. 画面上部で `Quick Test` または `Full Test` を選びます。Quick は最大約 12 MB、Full は最大約 441 MB の測定ペイロードを使います。通信ヘッダーなどは別途発生します。
2. `Start test` を選び、Cloudflare への接続と通信量の説明を確認します。
3. `Start measurement` を押します。待機時遅延、ダウンロード、アップロードの順に測定します。
4. 中止するには `Stop test` を押します。中止までに取得済みのサンプルは次の測定開始まで表示されます。

`Link active` は端末がネットワーク接続を検出した状態です。Cloudflare と通信できるかは測定開始後に判明します。

## 値とグラフを読む

メイン画面の上段に `Speed meter` と `Live signal`、下段に `Network metrics` と `Network quality` があります。上部のアイコンからプライバシー情報と表示設定を開けます。個別の診断値、サンプル統計、品質評価の内訳は各パネルから開きます。

- 円形メーターは測定中の最新帯域サンプルと、完了後の 90 パーセンタイル帯域を表示します。シアンの弧がダウンロード、紫の弧がアップロードを示します。完了後は `Download` と `Upload` を切り替えられます。
- `Auto range` はサンプルの最大値に応じてレンジを切り替えます。固定する場合は 100 Mbps、500 Mbps、1 / 2.5 / 5 / 10 Gbps を選択できます。計器上限を超えた実測値も表示します。
- `Live signal` で `Throughput`（帯域）、`Latency`（アイドル遅延）、`Jitter`、`Loaded latency`（負荷時遅延）を切り替えます。横軸は測定開始からの経過秒です。点にポインターを合わせると測定値が表示されます。
- `Throughput` と `Loaded latency` では、グラフ下部のチャンネルを押すとその線だけ表示できます。同じチャンネルをもう一度押すと両方に戻ります。右上の拡大ボタンを押すと、スクロール操作や時間軸のスライダーで表示範囲を絞れます。`Reset zoom` で全体表示に戻ります。
- グラフ下部に各チャンネルの最新値を表示します。`Sample stats` と拡大表示の下部では、測定全体の最新値、最小値、最大値、平均値を確認できます。
- `Network metrics` の `Test details` を押すと、負荷時遅延、Bufferbloat、Packet Loss、接続先、IP、ISP / ASN、測定日時を確認できます。Cloudflare が公開レスポンスで提供するメタデータを表示し、取得できなかった値は `N/A` と表示します。拠点は測定完了後のメタデータ応答を表します。
- `Settings` の `Display animation` でメーターと実測グラフの動きを切り替えられます。測定中、グラフでは新しいサンプルに合わせて線が伸び、測定中のチャンネルの最新点から波紋が広がります。端末の視差効果を減らす設定にも従います。
- v0.2.3 以降では、`Display settings → Theme` で `Dark`、`Light`、`System` を選べます。`System` は macOS または Windows の外観設定に従います。選んだ設定は再起動後も適用されます。

## 用途別の回線品質を見る

測定が完了したら `Network quality` で9用途の評価を確認できます。用途を押すと、評価に使用した測定値、項目ごとの判定、しきい値が表示されます。`Provisional` はパケット損失など一部の項目を取得できなかったときの暫定評価です。配信用途は今回の測定経路からの目安です。実際の伝送品質は配信先やエンコーダーの設定、測定後の回線状況にも左右されます。[用途別のしきい値](measurement.md#用途別の品質評価)

## TURN とパケット損失

TURN は WebRTC などで使われる通信の中継サーバーです。`Settings → TURN settings → Cloudflare key` に Cloudflare Realtime TURN の Key ID と Secret を入力し、`Measure packet loss` をオンにして保存します。速度測定後に UDP パケットを 100 個往復させ、戻らなかった割合を `Test details → Packet loss` に表示します。[TURN の設定手順](turn-ja.md)

## エラーから復旧する

| 表示 | 操作 |
| --- | --- |
| Device is offline / Connection interrupted | ネットワークに接続し直し、測定開始を選択します。 |
| Cloudflare edge unreachable | インターネット接続とプロキシの HTTPS 設定を確認します。 |
| Measurement API error | 表示される HTTP ステータスを確認します。時間をおいてから `Retry test` を選択します。 |
| Measurement timed out | 回線の状態を確認し、Quick Test で再試行します。 |
| Incomplete measurement | 最大サンプルが大きい Full Test を試します。 |
| Packet loss が N/A | `Test details` に出る理由を確認します。Cloudflare の資格情報エラーなら、`TURN settings` に入力した Key ID と Secret が同じ TURN キーのものか確認します。 |

初期版の測定結果は、新しい測定を開始するかアプリを終了すると失われます。
