# 見出し別到達率の求め方

ブログ記事の各見出しに何人が到達したかを、記事の URL と集計期間から調べる手順です。例の記事、見出し、数値はすべて架空です。

- **到達**: 見出しが画面に入ると、ブラウザが `section_view` イベントを `section_id` 付きで GA4 に送る
- **到達率**: `section_view` を発生させたユニークユーザー数 / 記事を閲覧したユニークユーザー数

## 集計できる期間

**計測の開始日は 2027-01-02 (Asia/Tokyo) です。`start_date` が 2027-01-02 より前の期間からは、到達率を求めないでください。** 開始日は、計測の本番反映と [`section_id` の登録](#ga4-のカスタムディメンション) がそろった日の翌日です。

GA4 のデータがレポートに反映されるまで [24〜48 時間](https://support.google.com/analytics/answer/11198161) かかります。期間の終了 (`end_date` の 24:00、Asia/Tokyo) から 48 時間たっていない場合、集計にある値も暫定です。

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

この例は閲覧ユーザー数が 200 人の場合です。

- 閲覧ユーザー数が 0 人 (応答に行が無い場合を含む) のときは、到達率を出さない
- ユーザー数は GA4 の推定値なので、到達率が 100% をわずかに超えることがある

## 集計に行が無い見出し

見出し一覧にあって手順 3 の応答に無い見出しは、**次をすべて満たすときだけ 0 人** とします。1 つでも満たさないか確認できなければ、0 ではなく「不明」と書きます。

- 期間の開始が、計測の開始日 (2027-01-02) 以降
- 期間の開始が、その見出しを記事に足した日より後
- 期間の終了が 48 時間以上前
- 手順 2 と 3 の応答の `metadata.data_loss_from_other_row` が false (true は、一部の行が `(other)` にまとめられたことを示す)
- 手順 2 と 3 の応答の `metadata.subject_to_thresholding` が true でない (true は、少人数のデータが除かれた可能性を示す。項目が無い場合は true でないとみなす)

見出しを足した日は、記事のファイル `src/content/posts/<slug>.mdx` の git の履歴で調べます ([GitHub](https://github.com/fohte/fohte.net/commits/master/src/content/posts) でも確認できます)。次のコマンドは、見出し行を追加または削除したコミットを新しい順に表示します。最後に追加したコミットの日付を使ってください。

`<見出し行>` には `## 設定` のように MDX に書かれた行を指定します。`.sections.json` の `text` と MDX の記法が違うと (インラインコードやリンクを含む見出しなど) 何も表示されないので、ファイルで表記を確認してください。

```bash
TZ=Asia/Tokyo git log -p -G'^<見出し行>$' --date=format-local:'%Y-%m-%d' --format='%cd %h %s' -- src/content/posts/<slug>.mdx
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
