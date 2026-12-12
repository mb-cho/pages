# 音声ファイル（MP3）の命名規則と配置ルール

`github_pages/player.html` のすべての再生ボタンは、**「該当パスの MP3 ファイルがあれば MP3 を優先再生し、未配置であればブラウザ内蔵の音声合成（Web Speech API）へ自動フォールバック」** する統一仕様になっています。

---

## 1. ディレクトリ構成と命名規則（全 3 種類・計 48 本）

ルート：`github_pages/audio/{book_id}/`（第1巻は `vol01`）

| # | プレイヤー上のボタン | 保存パス・命名規則 | 役割（対応フィールド） | 本数 |
| --- | --- | --- | --- | --- |
| 1 | **💬 にほんごフレーズ** | `audio/{book_id}/phrase_ja/{page_id}.wav` | 絵本紙面の日本語本文（`text_ja`・VOICEVOX出力WAVそのまま可） | 12本 |
| 2 | **💬 えいごフレーズ** | `audio/{book_id}/phrase_en/{page_id}.mp3` | 絵本紙面の英語本文（`text_en`） | 12本 |
| 3 | **⭐ このページの えいたんご** | `audio/{book_id}/words/{word_slug}.mp3` | キー英単語の単体発音（`words[].en`） | 24本 |

### 命名ルール詳細
* `{book_id}`：`vol01`, `vol02`, ...（`book_spec.json` の `book_id`）
* `{page_id}`：`intro`, `scene01`〜`scene10`, `quiz`（`book_spec.json` の各ページ `id`）
* `{word_slug}`：英単語を小文字にし、スペースや記号をアンダースコア `_` に置換したもの（例：`rice ball` → `rice_ball.mp3`）
* 推奨フォーマット：MP3（44.1kHz / 128kbps、音量目安 `-16 LUFS`）

---

## 2. 第1巻（`vol01`）の全ファイル一覧

### ① 💬 にほんごフレーズ (`audio/vol01/phrase_ja/`) — 12ファイル（WAV）
* `intro.wav`（p.2 はじめに）
* `scene01.wav` 〜 `scene10.wav`（p.4–23 シーン1〜10）
* `quiz.wav`（p.24 おさらいクイズ）

### ② 💬 えいごフレーズ (`audio/vol01/phrase_en/`) — 12ファイル
* `intro.mp3`（p.2 はじめに）
* `scene01.mp3` 〜 `scene10.mp3`（p.4–23 シーン1〜10）
* `quiz.mp3`（p.24 おさらいクイズ）

### ③ ⭐ えいたんご (`audio/vol01/words/`) — 24ファイル
| ページ | ファイル名 | 単語 |
| --- | --- | --- |
| `intro` (p.2) | `explore.mp3`, `body.mp3` | explore, body |
| `scene01` (p.4–5) | `rice_ball.mp3`, `tiny.mp3` | rice ball, tiny |
| `scene02` (p.6–7) | `teeth.mp3`, `chew.mp3` | teeth, chew |
| `scene03` (p.8–9) | `throat.mp3`, `slide.mp3` | throat, slide |
| `scene04` (p.10–11) | `stomach.mp3`, `soup.mp3` | stomach, soup |
| `scene05` (p.12–13) | `tunnel.mp3`, `nutrients.mp3` | tunnel, nutrients |
| `scene06` (p.14–15) | `energy.mp3`, `blood.mp3` | energy, blood |
| `scene07` (p.16–17) | `heart.mp3`, `strong.mp3` | heart, strong |
| `scene08` (p.18–19) | `water.mp3`, `wide.mp3` | water, wide |
| `scene09` (p.20–21) | `tummy.mp3`, `healthy.mp3` | tummy, healthy |
| `scene10` (p.22–23) | `eat.mp3`, `happy.mp3` | eat, happy |
| `quiz` (p.24) | `mouth.mp3`, `engine.mp3` | mouth, engine |
