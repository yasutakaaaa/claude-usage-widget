# claude-usage-widget

iPhone の Scriptable ウィジェットが読む、Claude の使用量 JSON を置くリポジトリ。

## 置くもの
- `usage.json`: 週間枠と5時間枠の使用率（%）、各リセット時刻（UTC）、データ時点 `generated_at`。数字と時刻だけを入れる。
- `update_usage.py`: 使用量の1行テキストから `usage.json` を作る。形式が読めないときは何も書かずに終了コード1で止まる。
- `claude-usage-widget.js`: Scriptable 用スクリプト（参考用の控え。iPhone にはこの中身を貼る）。

トークン、セッションキー、ログイン情報、メールアドレスはどのファイルにも入れない。

## usage.json の形式
```json
{
  "generated_at": "2026-12-12T11:12:00Z",
  "services": [
    {
      "name": "Claude",
      "weekly":    { "used_pct": 2, "resets_at": "2026-12-18T12:00:00Z" },
      "five_hour": { "used_pct": 0, "resets_at": "2026-12-12T16:10:00Z" }
    }
  ]
}
```

## 定期更新の手順（3時間ごとの定期実行で行うこと）
1. `mcp__hearthbot__get_project_settings` を呼び、結果の `usage` の文字列を取り出す。例: `Usage, pace even: week 2% used, 13% gone, resets Fri Dec 18 12:00 UTC; 5 hours 0% used, 0% gone, resets Sat Dec 12 16:10 UTC.`
2. このリポジトリを clone（または pull）する。
3. `python3 update_usage.py --usage "<1の文字列>" --out usage.json` を実行する。終了コードが0以外なら、ここで止めて何も push しない。
4. `git add usage.json && git commit -m "update usage" && git push` する。`usage.json` 以外のファイルは変更しない。
5. 失敗したときだけ、何が失敗したかを1行で報告する。成功時の報告は不要。

## ウィジェットが読む URL
`https://raw.githubusercontent.com/yasutakaaaa/claude-usage-widget/main/usage.json`
（リポジトリが公開のときだけログインなしで読める）
