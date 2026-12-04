# Text to Map

[English](README.md) | **日本語**

ノートに書いた地名・住所・施設名を地図サービスに渡し、ノート内に地図を表示するか、各社の地図を開くリンクを作ります。APIキーもアカウント登録も要りません。

![Text to Map のデモ：@map Eiffel Tower と書いてGoogleマップを埋め込み、@gmap(Café de Flore) で文中の地名をリンクにし、@gmap Montmartre | small で小さな地図を出し、Apple マップと Bing Maps はリンクだけを出す様子（画面は英語）](https://raw.githubusercontent.com/matthew-pot/text-to-map/main/docs/demo.gif)

## インストール

Obsidian 1.13.0 以降が必要です。

[Releases](https://github.com/matthew-pot/text-to-map/releases) から `main.js`・`manifest.json`・`styles.css` をダウンロードし、Vault の `.obsidian/plugins/text-to-map/` に置いて、Obsidianの設定「コミュニティプラグイン」で有効にしてください。

## 使い方

```markdown
@map 東京駅
@gmap Eiffel Tower | large
@kmap 서울역
@bmap 北京市天安门 | 高度500
@map 東京駅 | 高さ400 幅半分
\@map これは地図にならない
```

- `@` は**行頭**のときだけ記法として扱います。`\@map` と書くと地図になりません。
- `|` の後ろに大きさを書けます（小／中／大／特大、`高さ400`、`400px`、`幅60%`、`幅半分`、`small`、`large`、`height 400`、`half width` など）。地名に `|` を入れたいときは `\|` と書きます。
- コードブロックでも書けます。1行目が地名、2行目が大きさです。

````markdown
```map
東京駅
大きく
```
````

### 文中で使う

コマンドの直後に地名を括弧で囲んで書くと、文の途中でも使えます。地名がリンクになります。地図は埋め込まないので、文章の流れを妨げません。

```markdown
12時に@map（渋谷駅）で待ち合わせ。
Let's meet at @gmap(Shibuya Station) at noon.
```

- 全角の（ ）と半角の ( ) のどちらも使えます。開き括弧と閉じ括弧は同じ種類にします。同じ種類の括弧は入れ子にできます（`@map（東京駅（丸の内））`）。
- コマンドと括弧の間に空白（半角・全角）があっても構いません。`@map (Kyoto Station)` や `@map （京都駅）` も `@map（京都駅）` と同じように働きます（行頭でも同様）。
- 英数字や `.` `/` `@` などの直後（メールアドレスやURL）、コード・数式・リンクの中、`\@map（…）` と書いた箇所では反応しません。日本語や中国語の文字の直後では使えます。
- 設定「文中のコマンド」でオフにできます（既定はオン）。

### トリガー一覧

| トリガー（別名） | サービス | 表示 |
| --- | --- | --- |
| `@map` | 設定「既定サービス」に従う（自動なら簡体字中国語→百度、それ以外はロシア語も含めGoogle） | 地図＋リンク |
| `@gmap` | Google マップ | 地図＋リンク |
| `@yxmap`（`@yamap`、`@ЯКарты`） | Yandex Maps（この書き方でだけ使う。`@map` からは使わない） | 地図＋リンク |
| `@bmap` | 百度地図 | 地図＋リンク |
| `@kmap` | Kakaoマップ | リンク |
| `@applemap` | Apple マップ | リンク |
| `@nmap` | NAVERマップ | リンク |
| `@amap` | 高徳地図 | リンク |
| `@yahoomap`（`@ymap`） | Yahoo!マップ | リンク |
| `@2gis` | 2GIS | リンク |
| `@bingmap` | Bing Maps | リンク |

トリガー名は大文字・小文字を区別しません。設定の「コマンド」で、サービスごとに名前を変えられます。複数の名前を付けるときは「,」で区切ります（例：`kmap, kakao`）。同じ名前を複数のサービスで使うことはできません。

## 通信について

地図を描画するたびに、**ノートに書いた地名のテキスト**が外部サービスに送られます。

- 埋め込み地図：Google（maps.google.com）、Yandex（yandex.com）、百度（api.map.baidu.com → map.baidu.com）
- リンク：クリックしたときだけ、ブラウザで各サービス（上表）に送られます。
- 座標描画オプション（既定は無効）を有効にした場合：ジオコーダー（既定 Nominatim: nominatim.openstreetmap.org、または Photon: photon.komoot.io）に地名が、タイルサーバー（既定 tile.openstreetmap.org）に表示範囲が送られます。座標の検索結果は `data.json` に保存し、同じ地名では再度通信しません。

## 開発

```sh
npm install
npm run dev     # 監視ビルド（main.js / styles.css を出力）
npm run build   # 型チェック＋本番ビルド
npm run lint    # Obsidian公式のESLint規則で検査
npm test        # 記法・大きさ解釈の単体テスト
npm run sync-vault # ビルド結果を test-vault/ にコピー
```

`test-vault/` にはプラグイン導入済みの検証用Vaultがあります（Obsidianで開いて手動確認に使います）。

### ソース構成

| ファイル | 役割 |
| --- | --- |
| `src/services.ts` | サービス定義（トリガー、別名、埋め込みURL、リンクURL）を1か所に集約 |
| `src/parser.ts` | 記法の解析（行頭判定、エスケープ、`|` 区切り、コードブロック、フェンス除外） |
| `src/size.ts` / `src/sizeVocab.ts` | 大きさ指定の解釈と言語別語彙表 |
| `src/render.ts` | 地図（iframe／Leaflet）＋リンクのDOM生成 |
| `src/readingMode.ts` | 読み取りモード（Markdownの後処理） |
| `src/livePreview.ts` | Live Preview（CodeMirror 6のブロック装飾） |
| `src/geocode.ts` / `src/leafletMap.ts` | 座標描画オプション（Nominatim／Photon＋Leaflet） |
| `src/i18n/` | UIの翻訳（v0.1は英語・日本語） |
| `src/settingsTab.ts` | 設定画面 |

## v0.1の状態と残作業

- 翻訳：英語・日本語のみ。他の13言語は英語で表示されます（`src/i18n/` に言語ファイルを足せば対応）。話者の確認が必要です。
- 大きさの語彙表：日本語・英語・中国語のみ（`src/sizeVocab.ts`）。
- 未検証事項は `docs/検証メモ.md` を参照してください。

不具合は [Issues](https://github.com/matthew-pot/text-to-map/issues) へお知らせください。翻訳やコードの変更については [CONTRIBUTING.md](CONTRIBUTING.md)（英語）を参照してください。

リリースのファイルはGitHub Actionsでビルドし、来歴証明（attestation）を付けています。ダウンロードした `main.js` は次のコマンドで確認できます。

```sh
gh attestation verify main.js --repo matthew-pot/text-to-map
```

## ライセンス

MIT。座標描画オプションで Leaflet（BSD-2-Clause）を同梱しています。
