# 見出し別到達率の求め方

ブログ記事の各見出しに何人が到達したかを、記事の URL と集計期間から調べる手順です。例の記事、見出し、数値はすべて架空です。

- **到達**: 見出しが画面に入ると、ブラウザが `section_view` イベントを `section_id` 付きで GA4 に送る
- **到達率**: `section_view` を発生させたユニークユーザー数 / 記事を閲覧したユニークユーザー数

## 集計できる期間

**計測の開始日は 2027-01-02 (Asia/Tokyo) です。`start_date` が 2027-01-02 より前の期間からは、到達率を求めないでください。** 開始日は、計測の本番反映と [`section_id` の登録](#ga4-のカスタムディメンション) がそろった日の翌日です。

値の扱いは、この開始日を含む [0 人、不明、到達率の判定](#0-人不明到達率の判定) に従います。

## 手順

記事 `https://fohte.net/blog/posts/2030-07-11-example-post` の 2030-08-01 から 2030-08-31 を調べる例です。

### 1. 見出し一覧を取得する

記事の URL の末尾に `.sections.json` を付けて取得します。

`https://fohte.net/blog/posts/2030-07-11-example-post.sections.json`

```json
[
  {
    "headingId": "はじめに",
    "sectionId": "はじめに",
    "depth": 2,
    "text": "はじめに"
  },
  { "headingId": "設定", "sectionId": "設定", "depth": 2, "text": "設定" },
  { "headingId": "まとめ", "sectionId": "まとめ", "depth": 2, "text": "まとめ" }
]
```

配列の順番が記事内の順番、`text` が見出しの名称、`depth` が見出しの階層です。見出しの無い記事では空の配列になります。

### 2. 閲覧ユーザー数 (分母) を取得する

`ga4_run_report` は GA4 MCP のレポート取得ツール (GA4 Data API の `runReport`) です。次の引数で呼びます。

```json
{
  "date_ranges": [{ "start_date": "2030-08-01", "end_date": "2030-08-31" }],
  "dimensions": [],
  "metrics": ["totalUsers"],
  "dimension_filter": {
    "and_group": {
      "expressions": [
        {
          "filter": {
            "field_name": "hostName",
            "string_filter": { "match_type": "EXACT", "value": "fohte.net" }
          }
        },
        {
          "filter": {
            "field_name": "pagePath",
            "string_filter": {
              "match_type": "EXACT",
              "value": "/blog/posts/2030-07-11-example-post"
            }
          }
        },
        {
          "filter": {
            "field_name": "eventName",
            "string_filter": { "match_type": "EXACT", "value": "page_view" }
          }
        }
      ]
    }
  }
}
```

### 3. 到達ユーザー数 (分子) と発生回数を取得する

```json
{
  "date_ranges": [{ "start_date": "2030-08-01", "end_date": "2030-08-31" }],
  "dimensions": ["customEvent:section_id"],
  "metrics": ["totalUsers", "eventCount"],
  "dimension_filter": {
    "and_group": {
      "expressions": [
        {
          "filter": {
            "field_name": "hostName",
            "string_filter": { "match_type": "EXACT", "value": "fohte.net" }
          }
        },
        {
          "filter": {
            "field_name": "pagePath",
            "string_filter": {
              "match_type": "EXACT",
              "value": "/blog/posts/2030-07-11-example-post"
            }
          }
        },
        {
          "filter": {
            "field_name": "eventName",
            "string_filter": { "match_type": "EXACT", "value": "section_view" }
          }
        }
      ]
    }
  }
}
```

手順 2 と 3 では、次を守ってください。

- `hostName = fohte.net` で絞る。プレビュー環境などを除外するため
- `pagePath` は完全一致で絞る。`/blog/posts/<slug>` の形で、末尾の `/` やクエリ文字列は付かない。同じ `section_id` が別の記事にもあるので、`section_id` は必ず `pagePath` と組み合わせる
- 2 つの呼び出しで期間をそろえ、どちらも `totalUsers` を使う
- `date` ディメンションを付けない。日別のユニークユーザー数を合算すると、複数の日に訪れた人を重複して数える

### 4. 突き合わせて表にする

見出し一覧の `sectionId` と、応答の `customEvent:section_id` が一致する行を対応させ、見出し一覧の順に並べます。

| 順番 | 見出し   | 到達ユーザー数 | 発生回数 | 到達率 |
| ---- | -------- | -------------- | -------- | ------ |
| 1    | はじめに | 180            | 210      | 90.0%  |
| 2    | 設定     | 120            | 135      | 60.0%  |
| 3    | まとめ   | 0              | 0        | 0.0%   |

この例は閲覧ユーザー数が 200 人で、下の 4 条件をすべて満たす場合です。

## 0 人、不明、到達率の判定

次の 4 条件を確かめます。確認できない条件は、満たさないとみなします。

| 条件     | 満たすとき                                                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 開始     | `start_date` が計測の開始日 (2027-01-02) 以降                                                                                                                                         |
| 見出し   | `start_date` 以降 (当日を含む) に、その見出し行を足した、または改名したコミットが無い。記事の新規追加で入り、改名していない見出しは常に満たす ([調べ方](#見出しの追加と改名の調べ方)) |
| 反映     | 期間の終了 (`end_date` の 24:00、Asia/Tokyo) から 48 時間以上たっている                                                                                                               |
| 欠落なし | 手順 2 と 3 の応答の両方で、`data_loss_from_other_row` が false で `subject_to_thresholding` が true でない                                                                           |

| 値                               | 応答に行がある                                                          | 応答に行が無い                                                           |
| -------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 閲覧ユーザー数                   | 応答の値                                                                | 開始、反映、欠落なしを満たせば 0 人、ほかは「不明」                      |
| 見出しの到達ユーザー数と発生回数 | 応答の値                                                                | 4 条件をすべて満たせば 0 人、ほかは「不明」                              |
| 到達率                           | 開始と見出しを満たし、閲覧ユーザー数が 1 人以上なら計算、ほかは「不明」 | 4 条件をすべて満たし、閲覧ユーザー数が 1 人以上なら 0.0%、ほかは「不明」 |

- 開始を満たさないとき、見出しの到達ユーザー数と発生回数は計測の開始日以降の分だけで、閲覧ユーザー数は期間全体の値だと表に添える
- 反映を満たさないとき、応答の値とそこから求めた到達率は暫定だと表に添える。GA4 の反映には [24〜48 時間](https://support.google.com/analytics/answer/11198161) かかる
- 欠落なしを満たさないとき、応答の値も欠けている可能性があると表に添える。`data_loss_from_other_row` と `subject_to_thresholding` は応答の `metadata` にあり、true はそれぞれ一部の行が `(other)` にまとめられたこと、少人数のデータが除かれた可能性を示す。`subject_to_thresholding` の項目が無い場合は true でないとみなす
- ユーザー数は GA4 の推定値なので、到達率が 100% をわずかに超えることがある

### 見出しの追加と改名の調べ方

記事ファイルの履歴のうち、`start_date` 以降 (当日を含む、Asia/Tokyo) のコミットだけを確かめます。その中に見出し行を足した、または改名したコミットがあれば、その見出しは条件を満たしません。コミットが無ければ満たします。

記事ファイルを新規に追加したコミットで入った見出しは、その後に改名していなければ、日付によらず条件を満たします。公開前の閲覧者はいないためです。

GitHub では `https://github.com/fohte/fohte.net/commits/master/src/content/posts/<slug>.mdx` を開き、各コミットの差分を確認します。手元のリポジトリでは、次のコマンドが該当するコミットを差分付きで表示します。

```bash
TZ=Asia/Tokyo git log -p --since='<start_date> 00:00' -G'^#{1,6} ' --date=format-local:'%Y-%m-%d' --format='%cd %h %s' -- src/content/posts/<slug>.mdx
```

## 見出し一覧に無い `section_id`

手順 3 の応答には、見出し一覧に無い `section_id` が含まれることがあります。空文字の行や、改名または削除した見出しの行です。到達率の表には入れず、値と到達ユーザー数、発生回数を別に示してください。

## GA4 のカスタムディメンション

`customEvent:section_id` を使うには、GA4 に `section_id` を [カスタム ディメンションとして登録](https://support.google.com/analytics/answer/14239696?hl=ja) する必要があります。プロパティの編集者以上の権限が必要です。

1. [カスタム定義](https://analytics.google.com/analytics/web/#/?pagename=admin-custom-definitions&utm_source=gahc&utm_medium=dlinks) を開く (最後に開いたプロパティが表示される)。[管理] > [データの表示] > [カスタム定義] からも開ける
2. [カスタム ディメンション] タブで、`section_id` が登録されていないことを確かめる
3. [カスタム ディメンションを作成] を押し、次を入力して保存する
   - ディメンション名: `section_id`
   - 範囲: イベント
   - 説明: 記事の見出しの ID
   - イベント パラメータ: `section_id`

範囲とイベント パラメータは保存後に変更できません。登録から使えるまで 24〜48 時間かかります。

登録するのはこの 1 つだけです。記事や見出しごとのディメンションは作らないでください。
