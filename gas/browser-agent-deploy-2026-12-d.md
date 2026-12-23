# 【指示】日報のGASを貼り替えて再デプロイする（接客の練習を足す）

あなたはブラウザを操作できるエージェントです。Googleアカウントにログインした状態で、
以下の **パートS** を実行してください。
**「絶対に守ること」を必ず先に読んでから着手してください。**

日報のGASに「接客の練習」（AIがお客さん役になる機能）を足す変更です。貼り替えるのは1ファイルだけです。
日報・獲得報告の動きは変わりません。

---

## 絶対に守ること

1. **「新しいデプロイ」を作らないこと。** 更新するのは、デプロイIDが
   `AKfycbwEclDIdJiNgdXOmveRvT-BJOVWc6FwyrpxWNrqHs1DB9xgx9Ijuix0qqQ5KyG-XlkF7w` のデプロイだけ。
   「デプロイを管理」→ そのデプロイの鉛筆 → バージョン「新バージョン」→「デプロイ」。
2. **貼り替えるのは `コード.gs` 1つだけ。** ほかのファイル・トリガーには触らない。
3. **スクリプト プロパティには触らないこと**（`GEMINI_API_KEY`・`DISCORD_WEBHOOK` など。値を読んだり報告に書いたりもしない）。
4. **フォームから送信しないこと。** 日報・獲得報告の送信はしない。スプレッドシートも編集しない。
   GASエディタで関数を実行することもしない。
5. 想定と違うことがあれば、勝手に判断せず止まって報告すること。

---

## 1. 今の状態を控える（まだ何も変えない）

1. 記録先スプレッドシート
   <https://docs.google.com/spreadsheets/d/1ffkmHDt_sz1ZQ3ZB_fXIaJeFhuW0wSI7bqwMpC9Z33g/edit>
   を開き、「拡張機能」→「Apps Script」を開く
2. 「デプロイ」→「デプロイを管理」を開き、デプロイID `AKfycbwEclDI…XlkF7w` があることと、
   今のバージョン番号を控えて閉じる。**このIDが無ければ、別のプロジェクトなので止まって報告する**
3. `コード.gs` で Ctrl+F → `CODE_VERSION = '` を探し、その行を控える（`2026-12-11` のはず）
4. 今のコードの次の2行が、右のとおりか見ておく
   - `var SHEET_ID = '1ffkmHDt_sz1ZQ3ZB_fXIaJeFhuW0wSI7bqwMpC9Z33g';`
   - `var TEAMS_WEBHOOK_URL = '';`

   **違うときは、貼り替えずに止まって「どちらの行が違うか」だけ報告する**（URLが入っていても、その中身は報告に書かない）

---

## 2. コードを貼り替える

**新しいコード（2104行。1行目は `// ═══════════════════════════════════════════`、最後の行は `}`）：**
<https://raw.githubusercontent.com/sakusakusansan-star/nippou-form/ad04cdce32109d233304aa8857d311ea0a9691c0/nippou-gas.gs>

1. 上のURLを開く（コードだけが表示される）→ **Ctrl+A → Ctrl+C**
2. Apps Script で `コード.gs` を開き、**Ctrl+A → Ctrl+V**
3. 確かめる
   - 最後の行番号が 2104（最後に空行が1行増えて 2105 になるのは問題なし）
   - 1行目が `// ═══…`、最後の行が `}`
   - Ctrl+F で次がそれぞれ **1件** 見つかる
     - `CODE_VERSION = '2026-12-23'`
     - `function practice_(`
     - `var PRACTICE_URL`
4. 保存（Ctrl+S）。赤いエラーが出たら止まって報告

---

## 3. デプロイする

1. 「デプロイ」→「デプロイを管理」→ デプロイID `AKfycbwEclDI…XlkF7w` のデプロイを選び、右上の **鉛筆（編集）** を押す
2. 「バージョン」のプルダウンで **「新バージョン」** を選ぶ（今の番号のままにしない）
3. 「デプロイ」を押す
   - 新しい権限は使っていないので、承認画面は出ないはずです。出たら、内容を報告して止まる
4. 完了画面のバージョン番号が「1」で控えた番号より大きく、デプロイIDが変わっていないことを確かめる

---

## 4. 確認（見るだけ）

1. 次のURLを開き、**`"version":"2026-12-23"`** と **`"practice":true`** が出ること
   ```
   https://script.google.com/macros/s/AKfycbwEclDIdJiNgdXOmveRvT-BJOVWc6FwyrpxWNrqHs1DB9xgx9Ijuix0qqQ5KyG-XlkF7w/exec
   ```
   `2026-12-11` のままなら、1分待ってもう一度開く。それでも変わらなければ止まって報告する
2. 次のURLを開き、`"ok":true` が出ること（獲得報告の集計。前と同じように読めるかの確認）
   ```
   https://script.google.com/macros/s/AKfycbwEclDIdJiNgdXOmveRvT-BJOVWc6FwyrpxWNrqHs1DB9xgx9Ijuix0qqQ5KyG-XlkF7w/exec?action=gainStats&from=2026-12
   ```
   エラーが出るときは、「デプロイを管理」→ 鉛筆 → バージョンを「1」で控えた番号に戻して
   「デプロイ」し、出た内容を全文報告する

---

## 最後の報告

```
■ パートS 日報（接客の練習）
  デプロイID一致：……／v__ → v__
  貼り替え前の CODE_VERSION の行：……
  SHEET_ID・TEAMS_WEBHOOK_URL は書いてあるとおりだったか：……
  行数・1行目・最後の行・CODE_VERSION・practice_・PRACTICE_URL の確認：……
  承認画面が出たか：……
  /exec の表示（version と practice）：……
  ?action=gainStats：ok:true か……
■ エラーや想定外のこと（全文）
```
