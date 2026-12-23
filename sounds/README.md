# 戦闘力の音

`power.html`（戦闘力）で鳴る音です。音を出す設定にした人だけが読みこみます。鳴らし方は `power-fx.js` の「音」のところにあります。

## 作り方
- 旋律・和音・リズムは、この画面のために作ったものです（既存の曲は使っていません）。
- 下の録音を、楽器ごとに重ねて、ホールの響きと音量を整えて書き出しました。譜面にあたるプログラムは `src/` にあります。
- 音楽は1分に140拍。`bgm` は16拍（6.857秒）で1まわりします。
- どのファイルも、頭に「目印の短い音」が入っています。再生のときは、目印から0.12秒あとを頭として鳴らします（機種によって mp3 の頭に付く無音の長さが違うため）。ふつうの音楽アプリで開くと、頭で「プツ」と鳴ります。

| ファイル | 場面 |
|---|---|
| go / land | 飛びこんでくる / 着地 |
| bgm | バトル中・壁をこわしている間の音楽 |
| stab0〜stab5 | 当たるたびに1段ずつ上がる和音 |
| a-mnp / a-fix / a-term / a-card / a-new | 商品ごとの技（MNP・固定・端末・カード・新規） |
| cut / heavy | 必殺技のため / とどめ |
| rank / fanfare / ok | ランク到達 / 締めの曲 / 小さな更新 |
| whoosh | 抜いた相手が入ってくる |
| crash1〜crash3 / triumph / lose | 壁がくずれる / 突破・1位の発表 / まだ壁が残っているとき |
| bed / roll | 結果発表の幕開け / 1位の前のため |

## 使った録音（どれも、仕事で自由に使えるもの）
- **VSCO 2: Community Edition**（Versilian Studios）… オーケストラの楽器。CC0 1.0（著作権を放棄したもの） https://github.com/sgossner/vsco-2-ce
- **FluidR3 GM**（Frank Wen）… 合唱など一部の楽器。MIT License（下に全文）
- **freesound.org** の CC0 の音 … #60009（qubodup）、#169867（Halgrimm）、#27281（EcoDTR）

### FluidR3 GM の使用条件
Copyright (c) 2000-2002, 2008 Frank Wen / Copyright (c) 2008 Toby Smithe

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## 作り直すとき（`src/`）
Python 3（numpy・scipy・soundfile）と ffmpeg・fluidsynth を使います。録音は1.1GBあるので、ここには置いていません。

```sh
cd sounds/src && mkdir -p work/src && git clone --filter=blob:none --no-checkout https://github.com/sgossner/vsco-2-ce work/src/vsco
cd work/src/vsco && git sparse-checkout set --no-cone --stdin < ../../../samples.txt && git read-tree -m -u HEAD && cd -
python3 scan.py && python3 tune.py      # 録音の長さ・高さ・大きさを調べる（最初の1回）
python3 cues.py                         # 譜面どおりに録音を重ねる（楽器の群れごと）。名前を付けると、その音だけ
python3 mixdown.py                      # 群れをまとめて仕上げる。大きさ・バランスを変えるだけなら、ここから
python3 export.py ..                    # mp3 にする
```

FluidR3 GM は Debian/Ubuntu の `fluid-soundfont-gm`、風を切る音は `sonic-pi-samples` のパッケージから読みます。音を差しかえたら、`power-fx.js` の `SND_V` と `sw.js` の `SOUND_CACHE` の数字を上げます。
