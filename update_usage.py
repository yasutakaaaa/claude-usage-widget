#!/usr/bin/env python3
"""Claude の使用量の1行テキストから、ウィジェット用の usage.json を作る。

入力例:
  "Usage, pace even: week 2% used, 13% gone, resets Fri Dec 18 12:00 UTC;
   5 hours 0% used, 0% gone, resets Sat Dec 12 16:10 UTC."

出力するのは使用率とリセット時刻とデータ時点だけ。トークンやログイン情報は扱わない。
形式が読めないときは何も書かずに終了コード1で止まる（壊れたJSONで上書きしないため）。

使い方:
  python3 update_usage.py --usage "<1行テキスト>" --out usage.json
"""
import argparse
import json
import re
import sys
from datetime import datetime, timezone

MONTHS = {m: i for i, m in enumerate(
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
     "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], start=1)}

SEG = r"{label}\s+(\d+(?:\.\d+)?)%\s+used.*?resets\s+\w{{3}}\s+(\w{{3}})\s+(\d{{1,2}})\s+(\d{{1,2}}):(\d{{2}})\s*UTC"


def parse_reset(mon, day, hh, mm, now):
    """年が書かれていないので、現在時刻に最も近い年を選ぶ。"""
    month = MONTHS[mon]
    cands = []
    for y in (now.year - 1, now.year, now.year + 1):
        try:
            cands.append(datetime(y, month, int(day), int(hh), int(mm), tzinfo=timezone.utc))
        except ValueError:
            pass
    return min(cands, key=lambda d: abs((d - now).total_seconds()))


def parse_window(text, label, now):
    m = re.search(SEG.format(label=label), text, flags=re.IGNORECASE | re.DOTALL)
    if not m:
        return None
    used = float(m.group(1))
    if not 0 <= used <= 100:
        raise ValueError(f"{label}: used% out of range: {used}")
    reset = parse_reset(m.group(2), m.group(3), m.group(4), m.group(5), now)
    return {
        "used_pct": int(used) if used.is_integer() else used,
        "resets_at": reset.strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


def build(text, now):
    weekly = parse_window(text, "week", now)
    if weekly is None:
        raise ValueError("weekly usage not found in input")
    service = {"name": "Claude", "weekly": weekly}
    five = parse_window(text, r"5\s+hours?", now)
    if five is not None:
        service["five_hour"] = five
    return {
        "generated_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "services": [service],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--usage", required=True, help="使用量の1行テキスト")
    ap.add_argument("--out", default="usage.json")
    ap.add_argument("--now", help="テスト用。ISO 8601 の現在時刻")
    a = ap.parse_args()
    now = (datetime.fromisoformat(a.now.replace("Z", "+00:00")) if a.now
           else datetime.now(timezone.utc)).astimezone(timezone.utc).replace(second=0, microsecond=0)
    try:
        data = build(a.usage, now)
    except (ValueError, KeyError) as e:
        print(f"error: {e}", file=sys.stderr)
        sys.exit(1)
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(json.dumps(data, ensure_ascii=False))


if __name__ == "__main__":
    main()
