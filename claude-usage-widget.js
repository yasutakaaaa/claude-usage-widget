// Claude 使用量ウィジェット（Scriptable / Medium）
// 読み取るのは数字だけの公開JSON。トークン、セッションキー、ログイン情報は一切使わない。
// 取得に失敗したときは端末内に保存した前回のデータを表示し、見出しを橙色で「前回データ」にする。

const DATA_URL = "https://raw.githubusercontent.com/yasutakaaaa/claude-usage-widget/main/usage.json";
const CACHE_FILE = "claude-usage-cache.json";
const STALE_HOURS = 6;      // データ時点がこれより古いと時点表示を黄色にする
const REFRESH_MINUTES = 30; // iOSへの再描画の希望間隔。実際の間隔はiOSが決める
const BAR_HEIGHT = 8;

// Medium ウィジェットの幅は画面幅で決まるので、左右の余白16ptずつを引いてバーの長さにする
function barWidth() {
  const sw = Device.screenSize().width;
  const ww = sw >= 428 ? 364 : sw >= 414 ? 360 : sw >= 390 ? 338 : sw >= 375 ? 329 : 292;
  return ww - 32;
}
const BAR_WIDTH = barWidth();

const C = {
  bg: "#1C1C1E", text: "#FFFFFF", sub: "#8E8E93", track: "#3A3A3C",
  ok: "#30D158", warn: "#FFD60A", danger: "#FF453A", cache: "#FF9F0A",
};
const col = (hex) => new Color(hex);

// 残り10%以下は赤、25%以下は黄色
function levelColor(remaining) {
  if (remaining <= 10) return C.danger;
  if (remaining <= 25) return C.warn;
  return C.ok;
}

// 日本時間（UTC+9、夏時間なし）で表示する
const WD = ["日", "月", "火", "水", "木", "金", "土"];
const p2 = (n) => String(n).padStart(2, "0");
function jst(d) {
  const t = new Date(d.getTime() + 9 * 3600e3);
  return { mo: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes(), wd: WD[t.getUTCDay()] };
}
const fmtDateTime = (d) => { const j = jst(d); return `${j.mo}/${j.d}(${j.wd}) ${p2(j.h)}:${p2(j.mi)}`; };
const fmtStamp = (d) => { const j = jst(d); return `${j.mo}/${j.d} ${p2(j.h)}:${p2(j.mi)}`; };
const fmtTime = (d) => { const j = jst(d); return `${p2(j.h)}:${p2(j.mi)}`; };

function untilText(reset, now) {
  const ms = reset - now;
  if (ms <= 0) return "リセット済み";
  const h = ms / 3600e3;
  if (h >= 24) return `あと${Math.floor(h / 24)}日`;
  if (h >= 1) return `あと${Math.floor(h)}時間`;
  return `あと${Math.max(1, Math.floor(ms / 60e3))}分`;
}

const clampPct = (v) => Math.max(0, Math.min(100, Math.round(v)));

function validate(data) {
  if (!data || !Array.isArray(data.services) || !data.generated_at) throw new Error("JSONの形式が違います");
  for (const s of data.services) {
    if (!s.name || !s.weekly || typeof s.weekly.used_pct !== "number" || !s.weekly.resets_at) {
      throw new Error("JSONの形式が違います");
    }
  }
}

async function loadData() {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.documentsDirectory(), CACHE_FILE);
  try {
    const req = new Request(DATA_URL + "?t=" + Date.now());
    req.timeoutInterval = 10;
    const data = await req.loadJSON();
    const code = req.response && req.response.statusCode;
    if (code && code !== 200) throw new Error("HTTP " + code);
    validate(data);
    fm.writeString(path, JSON.stringify(data));
    return { data, cached: false };
  } catch (e) {
    if (fm.fileExists(path)) {
      try {
        const data = JSON.parse(fm.readString(path));
        validate(data);
        return { data, cached: true, error: String(e) };
      } catch (_) { /* 壊れたキャッシュは使わない */ }
    }
    return { data: null, cached: false, error: String(e) };
  }
}

function addText(parent, str, font, color) {
  const t = parent.addText(str);
  t.font = font;
  t.textColor = col(color);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.7;
  return t;
}

function addRow(w) {
  const r = w.addStack();
  r.layoutHorizontally();
  return r;
}

function addBar(w, pct, color) {
  const row = addRow(w);
  const track = row.addStack();
  track.layoutHorizontally();
  track.size = new Size(BAR_WIDTH, BAR_HEIGHT);
  track.backgroundColor = col(C.track);
  track.cornerRadius = BAR_HEIGHT / 2;
  const fw = Math.round((BAR_WIDTH * pct) / 100);
  if (fw > 0) {
    const fill = track.addStack();
    fill.size = new Size(fw, BAR_HEIGHT);
    fill.backgroundColor = col(color);
    fill.cornerRadius = BAR_HEIGHT / 2;
  }
  track.addSpacer();
  row.addSpacer();
}

function addService(w, s, now) {
  const reset = new Date(s.weekly.resets_at);
  const passed = reset <= now; // リセット後で、まだ新しい数字が届いていない
  const remain = clampPct(100 - s.weekly.used_pct);
  const lc = passed ? C.sub : levelColor(remain);

  const r1 = addRow(w);
  r1.bottomAlignContent();
  addText(r1, s.name, Font.boldSystemFont(17), C.text);
  r1.addSpacer();
  addText(r1, "週の残り ", Font.systemFont(12), C.sub);
  addText(r1, passed ? "--" : `${remain}%`, Font.boldSystemFont(24), lc);

  w.addSpacer(4);
  addBar(w, passed ? 0 : remain, lc);
  w.addSpacer(6);

  const r2 = addRow(w);
  addText(r2, `リセット ${fmtDateTime(reset)}`, Font.systemFont(12), C.text);
  r2.addSpacer();
  addText(r2, passed ? "更新待ち" : untilText(reset, now), Font.semiboldSystemFont(12), C.text);

  if (s.five_hour) {
    w.addSpacer(4);
    const r5reset = new Date(s.five_hour.resets_at);
    const r3 = addRow(w);
    if (r5reset <= now) {
      addText(r3, "5時間枠 リセット済み", Font.systemFont(11), C.sub);
      r3.addSpacer();
    } else {
      const r5 = clampPct(100 - s.five_hour.used_pct);
      addText(r3, `5時間枠 残り${r5}%`, Font.systemFont(11), levelColor(r5));
      r3.addSpacer();
      addText(r3, `${fmtTime(r5reset)}リセット ・ ${untilText(r5reset, now)}`, Font.systemFont(11), C.sub);
    }
  }
}

function buildWidget(res, now) {
  const w = new ListWidget();
  w.backgroundColor = col(C.bg);
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(now.getTime() + REFRESH_MINUTES * 60e3);

  const head = addRow(w);
  head.centerAlignContent();
  addText(head, "AI使用量", Font.semiboldSystemFont(13), C.sub);
  head.addSpacer();

  if (!res.data) {
    addText(head, "取得失敗", Font.systemFont(11), C.danger);
    w.addSpacer();
    const r = addRow(w);
    addText(r, "データを取得できず、端末内の前回データもありません", Font.systemFont(12), C.text);
    r.addSpacer();
    w.addSpacer();
    return w;
  }

  const gen = new Date(res.data.generated_at);
  const stale = now - gen > STALE_HOURS * 3600e3;
  const stamp = res.cached ? `前回データ ${fmtStamp(gen)}時点` : `${fmtStamp(gen)}時点`;
  addText(head, stamp, Font.systemFont(11), res.cached ? C.cache : stale ? C.warn : C.sub);

  w.addSpacer();
  for (const s of res.data.services) addService(w, s, now);
  w.addSpacer();
  return w;
}

const res = await loadData();
const widget = buildWidget(res, new Date());
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();
