# バトルメニュー再構築

## 画面と対戦処理

ホームの「バトル」と下部ナビゲーションは `showDeckSelect()` → `showBattleMenu()` へ進む。独立した通信対戦タイルを撤去し、残る4つのホームタイルをそのまま並べる。

| メニュー | 設定画面 | 既存エンジン |
| --- | --- | --- |
| PLAYER MATCH | プレイヤー名・使用デッキ → ルーム作成／参加 | `lan`・既存の `CFLan.show()` |
| CPU MATCH | 自分の登録デッキ／6色の基本デッキのみ | `cpu`・既存の `startGame()` |
| CUSTOM MATCH | 対戦形式、自分・相手のデッキ、先攻 | 既存の `cpu`／`local` |

メニューの選択状態 `battleMenuMode` とゲームの `state.matchMode` を分離する。CPU MATCHは専用のデッキ選択状態を持ち、カスタムのモード・相手デッキ・手番を参照しない。開始時に6色から等確率で相手を選び、`startGame(...,'cpu',playerDeckId,'','random')` に渡す。先攻抽選は既存エンジンが一度実行する。再戦時には両方を再抽選し、デッキ変更はCPU専用画面へ戻る。

カスタム画面は従来の設定コントロールを維持する。デッキ保存形式・保存キー・カード効果・CPU評価・対戦ルールは変更していない。

PLAYER MATCHは通信の画面構成だけを整理する。デッキ準備とルーム操作を分け、コード・QR・オフライン交換・準備完了・同期・復帰は既存のコントローラーを使用する。`#lan=...` の既存リンクは起動時と同一ページ内のhash変更で受け付け、使用デッキの選択後に入力済みルームコードを表示する。

各設定からモード選択へ、モード選択からホームへ戻れる。ルームからの退出は従来の終了・通知・破棄処理を通す。デッキ編集からホームへ出た場合もルームを片付ける。通信対戦結果の「新しい対戦」は接続を終了してPLAYER MATCHのデッキ準備に戻り、新しい部屋を作成／参加する。同じ部屋での再戦プロトコルは追加していない。

`openBattleMode('player')` → `showPlayerMatch()` を入口にまとめているため、将来の接続方式はPLAYER MATCH内で拡張できる。今回ランダムマッチング、ランキング、新サーバーは追加していない。

## 背景画像

既存の `assets/home/battle-cool.webp` とモックアップを参照して、新しい3素材を制作。画像内の文字・アイコン・枠・矢印はない。タイトル・説明・銀色SVGアイコン・矢印・左側の暗幕はHTML/CSS側で重ねる。

| パス | 構図 | サイズ・容量 |
| --- | --- | --- |
| `assets/home/match-player.webp` | 月夜の城塞、鎧の腕と交差する二本の剣 | 1086×362、54,166 bytes |
| `assets/home/match-cpu.webp` | 木人、剣、盾、槍・弓と標的の訓練場 | 1086×362、92,882 bytes |
| `assets/home/match-custom.webp` | 軍議室、地図、軍隊の駒、鎧の腕 | 1086×362、69,732 bytes |

制作は組み込み画像生成を利用。生成画像を縮小してWebP品質86で出力し、素材3枚の合計を約212KiBに抑えた。既存画像を上書きしていない。

### 制作プロンプト

共通指定：

> Use case: stylized-concept. Create ONE production game background asset, landscape 3:1 composition. Crisp detailed 2D pixel art, approximately 480x160 logical pixel grid upscaled with sharp square pixels; restrained blue-gray, navy and charcoal palette, ivory silver accents, very low saturation, dark medieval military world without magic. Match a vintage pixel-art night fortress menu, restrained cool moonlight, muted contrast. Main scene concentrated in the RIGHT 65 percent; LEFT 35 percent quiet shadowed environment, allowing text overlay later. Edge-to-edge illustration only. Absolutely no typography, letters, numbers, border, frame, buttons, arrows, UI icons, insignia overlays or watermark. This is a wide card banner background, not a whole UI mockup.

各素材の追記：

- PLAYER: Moonlit fortress towers and a subdued moon behind two opposing armored forearms and hands holding two steel swords crossed in an X at the right-center. The sword handles and armored wrists are visible in the lower right region, blades visible above. Hard realistic medieval steel, no magical sparkles.
- CPU: An empty training courtyard inside the fortress at night. A wooden practice dummy with sword and round shield on the right-center, racks of spears, bow and straw archery targets further right, blue stone castle walls behind. Readable purposeful arrangement, no people.
- CUSTOM: A medieval military council chamber. On the right-center a substantial wooden table with a pale parchment map and small carved army pawns and miniature wooden fortress pieces arranged as a campaign. An armored forearm places one pawn from the right edge. Books and a narrow window with distant moonlit castle in the background. Restrained candlelight, mainly blue-gray moonlight.

## 検証

- `npm test`: 95件合格。CPUの6色均等選択（制御した600回で各100回）、カスタム設定との分離、不正なデッキ選択時の開始防止、実エンジンの先攻抽選・後攻予備資源、保存デッキ不変、各画面遷移を追加。
- `npm run test:menu:browser`: 320×640／360×640／390×844／430×932／1280×900で3モード、CPU開始と再戦、カスタム全設定、PLAYERの段階式導線、共有リンク、戻る、保存デッキ、シーズン導線、画像読み込み、レイアウトを確認。
- 既存の操作性ブラウザテスト：スマホ3サイズ・PCでドラッグ配置、予備資源、タップ・長押し、発光・連鎖の正常動作を確認。
- 既存の予備資源ブラウザテスト：スマホ4サイズ・PC、およびLANコントローラーで合格。
- 既存のシーズンブラウザテスト：3ステージ、HP持越し、CLEAR/FAILED、再挑戦、履歴、詳細、ホーム、編集、5サイズで合格。
- 通信の2ブラウザー検証：既存のホスト用iframe・実際の認証・観測状態を使い、準備完了、配置同期・発光、ゲスト再読み込み、再認証後のターン継続、結果画面から新しい対戦準備への復帰、対戦前のデッキ編集からホームへ戻った際の接続終了・iframe破棄を確認。配送部分のみ `CROSSFORT_IN_MEMORY_TRANSPORT=1` でテスト用通信に置き換える。
- `npm run build:network` で互換性識別子を再生成。通信テスト30件も合格。

実機のiPhone/Android間、実Wi-Fi・外部シグナリングを使ったDataChannel接続、カメラによるQR読取りは未検証。通信プロトコル・トランスポート・権威エンジンは変更していない。新旧画面を混在させず、両端末を更新して新しい部屋を作成する。
