# Crossfort 品質監査の再現手順

対象は main の d55b210bb8357e5683a90c9e6ce4eb35a6d88fb6。検証日は2026年12月14日（日本時間）。このブランチは開発用スクリプトと本文のみを追加する。公開用のファイルと既存の勝率レポートには書き込まない。ルールや能力値の仕様変更は含まない。

## 使い方

リポジトリのルートで Node.js 24、Python 3.10 以上を使う。集計に追加の Python パッケージは不要。ブラウザ検証のみ別途 Playwright と Chromium を用意する。生成先は既存の gitignore 対象。

```sh
npm ci --ignore-scripts
npm test
dir=network-test-results/quality
mkdir -p "$dir"
node scripts/simulate-reserve.cjs --games 1440 --workers 4 --control --out "$dir/replay.json"
node scripts/quality-order.cjs "$dir" 3
node scripts/quality-audit.cjs "$dir" 6
node scripts/quality-explore.cjs "$dir" 6
python3 scripts/quality-summary.py "$dir"
node scripts/quality-probes.cjs > "$dir/probes.json"
# Playwright とブラウザを用意した場合
node scripts/quality-browser.cjs > "$dir/profile.json"
```

CROSSFORT_CHROMIUM_PATH と CROSSFORT_PLAYWRIGHT_MODULE で実行ファイルとモジュールを指定できる。AUDIT_SCREEN_DIR に既存のフォルダを指定すると画面も保存する。端末速度を保証する試験ではない。

## 集計の読み方

- replay は既存の12構築の先攻交替、予備資源あり・なし各1,440戦。order は同じ1,440戦を再現し、山札・初手を照合して先攻を反転した1,440戦を追加。先攻勝ちを F、後攻勝ちを S とし、FF は両条件とも先攻勝ち。reservePair は「なし、あり」、orderPair は「元、反転」の順。未決着は missing に除外する。
- audit の field は既存12＋追加6構築、各10種4枚。18×18×20戦。quick はゲームの基本30枚、lan は通信戦の基本40枚を使い、各6×6×40戦。lan も対局計算はローカルのCPU同士。全試合で各席に先後を均等に割り当てる。異なる組合せを同一の結果として平均しない。個々の試合の再現には audit.json の pool、a、b、index と pools のレシピを使う。先後反転を除き対戦中の乱数消費は進行で分岐する。
- explore は事後に選んだ探査の採用枠について、同じ720条件で4構築を比較。水脈への地図を奇襲する砂蜘蛛に、砂漠の商隊狩りをアウロニアン・デスワームに各4枚入れ替える。新しい seed で元・第一枠・第二枠・両枠を比較する。発見の件数は onDiscover の呼び出し。個々のカードの固有効果量を推定する実験ではない。
- 各デッキの all、first、second は勝ち数、決着した席数、勝率（%）の順。ミラーは両席を計上。pass3 は第3ラウンド終了まで executePlayAction の呼び出しなし。報復等は含めない。mixed は同じ手札位置、同じモードで敵あり・なしの両方を選べたユニット選択。reply はそのうち敵正面。expected は各選択の敵正面候補数÷候補総数の和。空き列でも隣接守護が入る。moves は攻撃時の移動指定、auto は自動攻撃の呼び出し数。
- draw は初手込みの通常ドロー。offers は最終プレイ評価で候補に入った回数（同名を1回にまとめる）。plays はCPUの手札からの通常／潜水の実行要求、entry は resolveCardEnteredSlot の呼び出し。効果等での配置と再利用があり、1枚1回とは限らない。open と openWins は初手に1枚以上含む決着席数と勝ち数。delta は自構築・対面・先後で層別した初手あり／なしの勝率差（ポイント）。両群がある層を n1×n0÷(n1+n0) で加重。残り4枚や多重比較に注意。因果推定や調整量には使わない。
- probes は裁定確認用の再現局面であり、現在の挙動を正解として固定しない。profile は表示幅、文字サイズ、手札の間隔、描画同期処理、CPU候補列挙を記録。フォントと端末に依存する。試合シミュレーションは共通の本番処理を使うが、画面・演出・通信・シーズン固有処理を含まない。
