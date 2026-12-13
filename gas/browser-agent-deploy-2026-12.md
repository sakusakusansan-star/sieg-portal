# 【指示】日報・経費精算のGASを貼り替えて再デプロイする（2026年12月）

あなたはブラウザを操作できるエージェントです。Googleアカウントと GitHub（`sakusakusansan-star`）に
ログインした状態で、以下の **パートP・Q** を実行してください。
**「絶対に守ること」を必ず先に読んでから着手してください。**

これまで（パートA〜O）と同じ手順です。

- パートP（日報）：ぼのぼのの日報アドバイスの改善（お手本・現場の知識・書き方のルール）
- パートQ（経費精算）：添付したのに一覧に「まだ添付はありません」と出る不具合の修正

---

## 絶対に守ること

1. **「新しいデプロイ」を作らないこと。** 「デプロイを管理」→ 既存デプロイの鉛筆 →
   バージョン「新バージョン」→「デプロイ」で更新し、デプロイIDが変わっていないことを確かめる。
2. **貼り替えるのは各パートで指定した `コード.gs` 1つだけ。** ほかのファイル（経費精算の `analyzeReceipts.gs` など）・トリガーには触らない。
3. **スクリプト プロパティには触らないこと**（`GEMINI_API_KEY`・`DISCORD_WEBHOOK` など。値を読んだり報告に書いたりもしない）。
4. **貼り替える前に、今のバージョン番号を控えること**（戻すときに使う）。
5. **フォームから送信しないこと。** 日報・獲得報告の送信、経費の登録・削除・添付・PDF保存、添付の「×」はしない。
   GASエディタで関数を実行することもしない。
6. 想定と違うことがあれば、勝手に判断せず止まって報告すること。

---

## コピーの仕方

### パートP（公開リポジトリ）
1. 下に書いた URL（raw.githubusercontent.com）を開く。コードだけが表示される
2. **Ctrl+A → Ctrl+C**

### パートQ（非公開リポジトリ）
1. 下に書いた GitHub のURLを開く（ログインしていないと 404 になる）
2. ファイルの枠の右上にある **「Copy raw file」**（2枚重ねの紙のアイコン）を押す
   - 見当たらない場合は「Raw」を押して開いたページで **Ctrl+A → Ctrl+C**

### 共通
3. Apps Script で `コード.gs` を開き、**Ctrl+A → Ctrl+V**
4. 確かめる
   - 最後の行番号が、下に書いた行数と同じ（最後に空行が1行増えるのは問題なし）
   - 1行目と最後の行が、下に書いたものと同じ
5. 保存（Ctrl+S）。赤いエラーが出たら止まって報告

---

## パートP. 日報 — `コード.gs`

**デプロイID：** `AKfycbwEclDIdJiNgdXOmveRvT-BJOVWc6FwyrpxWNrqHs1DB9xgx9Ijuix0qqQ5KyG-XlkF7w`
（記録先スプレッドシート <https://docs.google.com/spreadsheets/d/1ffkmHDt_sz1ZQ3ZB_fXIaJeFhuW0wSI7bqwMpC9Z33g/edit> の「拡張機能」→「Apps Script」）

**新しいコード（1917行。1行目は `// ═══════════════════════════════════════════`、最後の行は `}`）：**
<https://raw.githubusercontent.com/sakusakusansan-star/nippou-form/5218a6e9ed63ba399ac7e6cfeac7b86ecff96cad/nippou-gas.gs>

1. デプロイIDが一致することを確認し、今のバージョン番号を控える
2. 貼り替える前に、今のコードの次の2行の値を控える
   ```
   var SHEET_ID = '……';
   var TEAMS_WEBHOOK_URL = '……';
   ```
3. `コード.gs` を新しいコードに貼り替える
4. 手順2で控えた値が新しいコードと違う場合は、控えた値に書き直す
   （新しいコードでは `SHEET_ID = '1ffkmHDt_sz1ZQ3ZB_fXIaJeFhuW0wSI7bqwMpC9Z33g'`、`TEAMS_WEBHOOK_URL = ''`）。
   書き直したかどうかを報告に含める
5. 保存。Ctrl+F で次がそれぞれ **1件** 見つかることを確かめる
   - `CODE_VERSION = '2026-12-11'`
   - `var CHEER_KNOWLEDGE`
   - `function dropAbsent_`
6. 「デプロイを管理」→ 鉛筆 → 新バージョン → デプロイ
   - 権限の承認を求められたら、内容を報告したうえで「許可」して構いません
7. 確認：次のURLを開き、`"version":"2026-12-11"` と `"cheer":true` が出ること
   ```
   https://script.google.com/macros/s/AKfycbwEclDIdJiNgdXOmveRvT-BJOVWc6FwyrpxWNrqHs1DB9xgx9Ijuix0qqQ5KyG-XlkF7w/exec
   ```

---

## パートQ. 経費精算 — `コード.gs`

**デプロイID：** `AKfycbzyXEYU_0VhvEpnmZx3JWaxXRdOEP-Lam9R9Fxwv4nVRr6ExzQrBmdO-rgUlwGkcgzU`
（これまでと同じ、経費精算のスプレッドシートに紐づいたプロジェクト）

**新しいコード（832行。1行目は `/**`、最後の行は `}`）：**
<https://github.com/sakusakusansan-star/sieg-gas-backup/blob/f87a0f03b523a1c7b16e2ebe104ddab5a9a6e220/keihi/Code.gs>

1. デプロイIDが一致することを確認し、今のバージョン番号を控える
2. `コード.gs` を新しいコードに貼り替えて保存（`analyzeReceipts.gs` には触らない）
3. Ctrl+F で次がそれぞれ **1件** 見つかることを確かめる
   - `CODE_VERSION = '2026-12-13'`
   - `function textYm_`
4. 「デプロイを管理」→ 鉛筆 → 新バージョン → デプロイ
   - 権限の承認を求められたら、内容を報告したうえで「許可」して構いません
5. 確認：次のURLを開き、`"status":"ready"` と `"version":"2026-12-13"` が出ること
   ```
   https://script.google.com/macros/s/AKfycbzyXEYU_0VhvEpnmZx3JWaxXRdOEP-Lam9R9Fxwv4nVRr6ExzQrBmdO-rgUlwGkcgzU/exec
   ```
6. 確認（見るだけ）：<https://sakusakusansan-star.github.io/keihi23/?staff=福山> を開き、下の「一覧」タブの
   「領収書・請求書の添付」に、`2026-12-13_福山_領収書.pdf` と `2026-12-13_福山_領収書_2.pdf` の2件が並ぶこと
   （前は「まだ添付はありません」と出ていた）。**添付・「×」・送信はしないこと**

---

## 最後の報告

```
■ パートP 日報
  デプロイID一致：……／v__ → v__
  SHEET_ID・TEAMS_WEBHOOK_URL を書き直したか：……
  行数・1行目・最後の行・CODE_VERSION・CHEER_KNOWLEDGE・dropAbsent_ の確認：……
  /exec の表示（version・cheer）：……
  承認画面が出たか：……
■ パートQ 経費精算
  デプロイID一致：……／v__ → v__
  行数・1行目・最後の行・CODE_VERSION・textYm_ の確認：……
  /exec の表示（status・version）：……
  一覧の「添付」に2件出たか（出たファイル名）：……
  承認画面が出たか：……
■ エラーや想定外のこと（全文）
```
