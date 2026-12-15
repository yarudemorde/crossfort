# Crossfort Card Game 横画面バトル Phase 1

2026年12月15日。開発ブランチは `feature/landscape-battle-layout`。起点は `main` の `d55b210bb8357e5683a90c9e6ce4eb35a6d88fb6`。

## プレイ方法

リポジトリのルートで `python3 -m http.server 8000` を実行し、[http://localhost:8000](http://localhost:8000) を開く。BATTLEからCPU、カスタム、通信対戦を選ぶ。スマートフォンでは端末を横に持つ。カードをタップまたはクリックして配置先を選び、「配置」を押す。ユニットとランドマークはドラッグでも配置できる。手札や盤面のカードを長押しすると詳細が開き、手札にフォーカスがあるときは `I` キーでも開ける。

## レイアウトと設計判断

| 領域 | 実装と情報の優先順位 |
| --- | --- |
| ヘッダー | 左にタイトルと相手手札枚数、中央にターンと行動者、右に履歴と戦闘メニュー。イベント名は中央の2行目。 |
| 左ステータス | 上段が相手、下段が手前のプレイヤー。名前、LIFE、現在／最大資源、10個の資源スロット、予備資源、山札と墓地を表示。墓地は下段のボタンから両側を切り替えられる。 |
| 中央フィールド | 防衛線、ランドマーク、ユニット、最新ログ、ユニット、ランドマーク、防衛線の順。各行に同じ5等分とガターを適用。ログを軸に同種の枠の高さと縦距離を揃えた。対象選択中は中央ログの位置が案内に切り替わる。 |
| 手札 | 縦長カードを中央に等間隔に並べ、枚数に合わせて幅を調整。8枚でも重なりを避ける。コスト、名前、種類、パワーを常時表示し、長い名前は複数行で表示する。詳細では名前と効果の全文を確認できる。 |
| 右下操作 | ターン終了を最下段の金色のボタンに配置。通常配置と利用可能な特殊操作はその上。ボタンからの選択と配置、ドラッグ配置を共通の既存処理に接続。 |
| 詳細とモーダル | 詳細はカード情報とスクロールできる効果・キーワード説明の2列。ピッカー、履歴、墓地、結果の高さはセーフエリアを除いた画面内に収める。 |

ユニットはコスト・パワー・カード名の帯と、キーワード・攻撃可能・行動済みの表示を持つ。強化・弱体化はパワーバッジの色と補足ラベルで分かる。対象の選択と配置の選択はスロット枠が強調される。ランドマークは名称とカウントを分け、名称が長い場合もカウントは表示する。防衛線は既存の3状態の素材を各マス内に表示する。

`#gameScreen` はヘッダー／左ステータス／中央フィールド／手札／右操作のGridで、中央は7行の独立したGrid。描画ID、ローカル対戦の視点差し替え、LANの投影を共通で使う。カードの磁石と配置演出はスロットの実際の内側寸法を測る。既存の効果表示とLAN接続状態の表示は引き続き画面座標で位置を取る。対戦画面全体に拡大・回転をかけず、CSSの寸法とGridの余白で調整する。

`auto`／`mobile`／`pc`／`full` の保存値とメニュー側の設定を引き継ぎ、対戦だけはどの設定でも同じ横画面レイアウトを使う。画面高さは `100dvh` と `visualViewport`。余白には上下左右の `safe-area-inset-*` を適用する。

## 端末回転と通信

- ローカル／CPU／イベントの開始を縦向きで選んだ場合は、「端末を横向きにしてください」を表示し、横向きになった時点で開始する。開始前の案内には「戻る」がある。
- 対戦中の回転案内は入力面を `inert` にし、ドラッグ中のカードを配置せずに解除する。すでに確定した効果、CPUの行動、通信の同期、対象選択の要求は進行中の対戦に残る。
- 通信のホストエンジンと相手から届く状態は端末の向きに関係なく適用する。縦向きの受信側は案内の後ろで描画先の状態を更新する。
- Screen Orientation APIの変更通知は利用可能な環境で使用する。端末の横向きは手動回転で切り替えられる。全画面は従来の設定ボタンから、Fullscreen APIが使えるブラウザで操作する。

## ブラウザ実画面

変更前後は同じカード、盤面、ライフ、資源、5枚の手札を設定し、mainと開発ブランチをブラウザ上で撮影した比較。下の解像度別キャプチャは8枚手札と複数キーワードを含む盤面。

| ビューポート | 変更前 | Phase 1 |
| --- | --- | --- |
| 844 × 390 | [変更前](evidence/landscape/before-844x390.jpg) | [横画面](evidence/landscape/after-844x390.jpg) |
| 1280 × 720 | [変更前](evidence/landscape/before-1280x720.jpg) | [横画面](evidence/landscape/after-1280x720.jpg) |
| 390 × 844 | [従来の縦画面](evidence/landscape/before-390x844.jpg) | [横向きの案内](evidence/landscape/rotate-390x844.jpg) |

| 端末 | 全指定解像度の実画面 |
| --- | --- |
| スマートフォン | [667×375](evidence/landscape/battle-667x375.jpg) · [812×375](evidence/landscape/battle-812x375.jpg) · [844×390](evidence/landscape/battle-844x390.jpg) · [852×393](evidence/landscape/battle-852x393.jpg) · [932×430](evidence/landscape/battle-932x430.jpg) |
| タブレット | [1024×768](evidence/landscape/battle-1024x768.jpg) · [1180×820](evidence/landscape/battle-1180x820.jpg) |
| PC | [1280×720](evidence/landscape/battle-1280x720.jpg) · [1366×768](evidence/landscape/battle-1366x768.jpg) · [1920×1080](evidence/landscape/battle-1920x1080.jpg) · [2560×1440](evidence/landscape/battle-2560x1440.jpg) · [3840×2160](evidence/landscape/battle-3840x2160.jpg) |

## テスト結果

| コマンド | 結果 |
| --- | --- |
| `npm test` | 100件合格 |
| `npm run test:network` | 30件合格 |
| `npm run build:network` | 成功。互換性ハッシュを再生成 |
| `npm run test:viewport:browser` | 6ケース合格。ホーム、図鑑、画面設定、横画面の配置、攻撃、対象選択、リサイズ |
| `npm run test:interaction:browser` | 4解像度合格。タッチ／マウスのドラッグ、磁石、取り消し、長押し、CPUの連鎖 |
| `CROSSFORT_IN_MEMORY_TRANSPORT=1 npm run test:interaction:lan:browser` | 844×390と1180×820の2画面で合格。操作権限、支払い1回、演出の順序、再読み込み、再接続、縦向き中の同期を確認 |
| `npm run test:reserve:browser` | 5解像度とLANの操作権限・重複送信防止に合格 |
| `npm run test:yellow:browser` | 3ケース合格。カウント、配置連鎖、手札強化、トークン |
| `npm run test:menu:browser` | 5ケース合格。CPU、カスタム、プレイヤー対戦の準備画面と再戦 |
| `npm run test:shell:browser` | 4ケース合格。画面遷移、フォーカス、保存データ |
| `node tests/hand-draw-browser.cjs` | 22項目合格。ドロー順、8枚、描画中の再描画、操作ガード |
| `node tests/season-browser.cjs` | 3ステージの通し、HP引き継ぎ、勝敗、再挑戦、戦績の5画面幅に合格 |
| `npm run test:landscape:browser` | ChromiumとWebKitで全12解像度に合格。30枠の座標・上下対称性、8枚手札、HUD・モーダル、ログと墓地、長い名称、複数キーワード、回転時の入力・対象選択・CPU継続・戦闘演出を検証 |

解像度はCSSピクセル。スマートフォン・タブレットのコンテキストではタッチを有効化した。ChromiumではタッチのドラッグをDevTools経由で送信し、WebKitではタップとマウスのドラッグを検証した。左右のセーフエリアは最小解像度で左右44／8pxと8／44pxを設定し、操作面が収まることを測定した。ページエラーとローカル素材の読み込み失敗は検出されなかった。測定値は [Chromium](evidence/landscape/chromium-results.json) と [WebKit](evidence/landscape/webkit-results.json) を参照。

再実行時はPlaywrightとブラウザを用意する。`CROSSFORT_BROWSER=webkit` を指定すると新規テストをWebKitで実行する。Playwrightのモジュールが別の場所にある場合は `CROSSFORT_PLAYWRIGHT_MODULE`、Chromiumの実行ファイルを直接指定する場合は `CROSSFORT_CHROMIUM_PATH`、キャプチャの保存先は `CROSSFORT_LANDSCAPE_EVIDENCE` を使う。

## 残る実機確認

iPhone／Androidの実機、Safariのアドレスバーが実際に伸縮するときの高さ、ノッチ／ホームインジケーター、実端末間のWebRTCは未検証。この環境ではブラウザのWebRTCオファー生成を完了できなかったため、ブラウザ通信テストは伝送部分だけ既存のインメモリ経路に切り替え、製品のホストエンジン、同期、入力権限、再接続処理を使用した。WebKitで指による長押し・ドラッグの感触は実機確認が残る。

## 次のアート刷新に向けた差し替え

| レイヤー | 差し替え箇所 |
| --- | --- |
| 戦場背景 | `battle-landscape.css` の `--battle-scene-art`。通常戦とイベント・ボスの既存テーマをCSSで割り当てる。地域を増やすときは戦闘開始時に表示用テーマを選び、CSSで背景を指定する。 |
| 盤面背景 | `--battle-field-art`。30枠・ログ・HUDのDOMから独立しているため、画像に枠や数字を焼き込む必要はない。 |
| 防衛線 | `DEFENSE_LINE_ART` の素材セット。無傷・ヒビ・崩壊の順と各スロットの外寸を維持する。 |
| ランドマーク | `.landmarkSlot[data-card-id]` に `--card-art` を適用する。名称とカウントは画像の上の独立した表示。 |
| ユニット／手札／詳細 | 同一の `data-card-id` に `--card-art` と必要に応じて `--card-art-position` を割り当てる。横長ユニット、縦長の手札と詳細でトリミングを個別に指定できる。 |
| HUDと操作 | `battle-hud.css` と `battle-landscape.css` の色・枠・寸法の変数。画像と数値を別に扱い、LIFEと資源の座標アンカーを維持する。 |
| エフェクトとオーバーレイ | 戦闘エフェクト、詳細、履歴、ピッカー、結果、回転案内は盤面背景から独立。UI素材の差し替え後は配置飛行、破壊、ドロー、予備資源の着地点を同じ12解像度で比較する。 |

カード素材を追加する最小例。画像は次工程で用意し、実際のカードIDを指定する。

```css
[data-card-id="CARD_ID"] {
  --card-art: url("assets/cards/illustrations/CARD_ID.webp");
}
.boardUnit[data-card-id="CARD_ID"] {
  --card-art-position: center 38%;
}
```

## 変更ファイル

| ファイル | 主な変更 |
| --- | --- |
| `index.html` | 対戦DOM、共通の盤面・HUD・手札描画、詳細カード、回転時の開始待ち、配置座標、タップ処理 |
| `battle-landscape.css`、`battle-hud.css` | Grid、背景とカードのレイヤー、HUD、セーフエリア、操作とモーダル |
| `assets/ui/viewport.js`、`viewport.css`、`parchment.css`、`hand-draw.css` | ビューポート同期、旧バトルレイアウトの整理、既存のメニュー・カード装飾の整理、ドロー演出 |
| `network/version.js` | 既存ビルドで生成した互換性情報 |
| `package.json`、`tests/landscape-browser.cjs`、`tests/viewport.test.cjs` | 新しいブラウザ検証コマンド、画面計測、レイアウト単体テスト |
| `tests/viewport-browser.cjs`、`tests/battle-interaction-browser.cjs`、`tests/lan-interaction-browser.cjs`、`tests/reserve-resource-browser.cjs`、`tests/yellow-set3-browser.cjs` | 横画面に対応した既存の対戦機能検証、通信中の回転を追加 |
| `tests/battle-menu-browser.cjs`、`tests/app-shell-browser.cjs`、`tests/hand-draw-browser.cjs`、`tests/season-browser.cjs` | 既存の画面遷移、ドロー、イベント戦の横画面検証 |
| `tests/defense-line-regression.cjs`、`tests/keyword-html-icons-regression.cjs` | 盤面の並びとキーワードアイコンを新UIの仕様で検証 |
| `docs/landscape-battle-layout.md`、`docs/evidence/landscape/` | 引き継ぎ資料、実画面キャプチャ、計測結果 |

カードID、性能、効果、対戦エンジン、CPUアルゴリズム、保存デッキとデッキコードは起点の実装を使用している。
