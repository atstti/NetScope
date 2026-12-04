# NetScope の TURN 設定

NetScope は Cloudflare Realtime TURN のキーから測定用の一時資格情報を取得できます。TURN を有効にすると、Quick Test や Full Test の速度測定後に 100 個の UDP パケットを中継経由で往復させます。結果と送信・未到達件数は `Test details → Packet loss` で確認できます。[Cloudflare Speedtest の TURN 仕様](https://github.com/cloudflare/speedtest#packetloss)

## Cloudflare TURN を設定する

1. `Settings → TURN settings → Cloudflare key` を開きます。
2. Cloudflare ダッシュボードの Realtime TURN で作成したキーの `TURN Key ID` と `TURN Key Secret` を入力します。
3. `Measure packet loss` をオンにし、`Save TURN settings` を押します。Quick Test を開始して、完了後に結果を確認します。

NetScope は測定時に Cloudflare から 5 分間有効な資格情報を取得します。Key ID と Secret は macOS／Windows の OS 暗号化が使える場合は端末内に暗号化して保存します。`Key saved for this session` と表示された場合は起動中だけ保持し、再起動後に設定し直します。アプリに保存したキーは `Forget key` で削除できます。[Cloudflare Realtime TURN のキーと資格情報](https://developers.cloudflare.com/realtime/turn/generate-credentials/)

資格情報の取得や TURN への接続に失敗すると、パケット損失は `N/A` になり、詳細画面に理由が表示されます。速度測定で取得した値は参照できます。

## 既存の発行元を使う

`Settings → TURN settings` で `Credentials URL` タブを選択し、`Measure packet loss` をオンにします。発行元の HTTPS URL を入力し、中継先が応答に含まれない場合は `TURN relay` にホスト名と UDP ポートを入力します。発行元が Bearer 認証を使う場合は専用トークンを `Endpoint access token` に入力します。トークンは起動中だけ保持されます。

発行元は `GET` に対して、`username`、`credential`、必要に応じて `server` または `urls` を JSON で返します。`server` はホスト名とポート、`urls` は `turn:host:port?transport=udp` を含む配列です。Cloudflare Realtime の公式 API が返す `iceServers` 形式にも対応します。NetScope は UDP 中継を選びます。URL のクエリやフラグメントは使わず、アクセス制御が必要なら Bearer ヘッダーを使います。

## Cloudflare Workers で発行元を用意する

1. Cloudflare ダッシュボードの Realtime TURN で TURN キーを作成します。キー ID と API トークンは Worker に登録します。[Cloudflare の資格情報発行手順](https://developers.cloudflare.com/realtime/turn/generate-credentials/)
2. リポジトリのルートから `examples/turn-issuer` に移動し、Wrangler を使って次の値を登録します。`NETSCOPE_ACCESS_TOKEN` は運用者が生成して利用者に渡す、発行元専用のトークンです。

   ```sh
   npx wrangler login
   npx wrangler secret put TURN_KEY_ID
   npx wrangler secret put TURN_KEY_API_TOKEN
   npx wrangler secret put NETSCOPE_ACCESS_TOKEN
   npx wrangler deploy
   ```

3. デプロイ後に表示された Worker URL に `/turn-credentials` を付けてアプリの `Credentials URL` に設定します。`Endpoint access token` には手順 2 の `NETSCOPE_ACCESS_TOKEN` を使います。

同梱の Worker は、Bearer 認証に成功したリクエストに 5 分間有効な TURN 資格情報を発行します。Cloudflare の TURN キーや API トークンは Worker 側に保持されます。
