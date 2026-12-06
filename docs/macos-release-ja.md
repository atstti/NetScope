# macOS 版の署名と公証

GitHub Releases で配布する macOS 版には、Apple が発行する **Developer ID Application** 証明書と、公証サービスへのアクセスが必要です。[Developer ID の取得](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/) [macOS 向けの配布方法](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution)

## 配布を有効にする

1. Apple Developer Program のチームで Developer ID Application 証明書を作成し、Mac のキーチェーンアクセスから証明書と秘密鍵をパスワード付きの `.p12` として書き出します。
2. Apple Account で公証用のアプリ用パスワードを発行し、Apple Developer のアカウントで Team ID を確認します。[アプリ用パスワードの発行](https://support.apple.com/ja-jp/102654) [Team ID の確認](https://developer.apple.com/help/account/manage-your-team/locate-your-team-id/)
3. GitHub リポジトリの `Settings → Secrets and variables → Actions → New repository secret` に、次の5項目を登録します。[NetScope の Actions シークレット](https://github.com/atstti/NetScope/settings/secrets/actions)

   | 名前 | 値 |
   | --- | --- |
   | `MAC_CSC_LINK` | `.p12` を `base64 -i DeveloperID.p12` で Base64 化した内容 |
   | `MAC_CSC_KEY_PASSWORD` | `.p12` の書き出し用パスワード |
   | `APPLE_ID` | 公証に使う Apple Account のメールアドレス |
   | `APPLE_APP_SPECIFIC_PASSWORD` | Apple Account で発行した公証用のアプリ用パスワード |
   | `APPLE_TEAM_ID` | Apple Developer Program のチーム ID |

証明書、パスワード、秘密鍵は GitHub のシークレットにのみ登録します。

## ビルドと検証

- `main` ではアドホック署名の開発ビルドを作り、DMG の整合性、アーキテクチャ、アプリの署名と、ランナーと同じアーキテクチャのパッケージの起動をテストします。ビルドは Actions の成果物として確認できます。
- バージョンと一致する `v*` タグでは、Apple Silicon と Intel の各アプリと DMG を Developer ID で署名します。Apple の公証が `Accepted` になった DMG にチケットを添付し、DMG の整合性、CPU アーキテクチャ、署名、公証チケット、Gatekeeper の判定とパッケージの起動を確認します。ビルドと検証がすべて通ると GitHub Releases に公開します。[Desktop build](../.github/workflows/desktop-build.yml)
- 公開済みファイルの調査には `Audit published macOS installer` を手動実行します。配布ファイルの SHA-256 を GitHub が記録した値と照合し、macOS 上で署名と Gatekeeper の診断結果を出します。[監査ワークフロー](../.github/workflows/audit-macos.yml)
