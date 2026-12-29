// V0259 地图热度统计：记录每张图的停留时间与重玩次数，排序找出最没人去的两张冷图。
export const TRACKED_MAPS = Object.freeze([
  { id: "harbor", name: "雨港下城" }, { id: "market", name: "天桥集市" }, { id: "forge", name: "熔炉区" }, { id: "ice", name: "冰封水厂" }, { id: "core", name: "裂渊中枢" },
  { id: "metro", name: "地铁环线" }, { id: "wreck", name: "沉船墓场" }, { id: "garden", name: "空中花园" }, { id: "park", name: "废弃游乐园" },
  { id: "temple", name: "古寺竹林" }, { id: "prison", name: "监狱高塔" }, { id: "clock", name: "钟楼齿轮城" }, { id: "mirror", name: "倒影街" },
  { id: "power", name: "雷电塔林" }, { id: "beast", name: "巨兽背上的城" }, { id: "library", name: "蜂巢书库" }, { id: "airship", name: "风暴飞艇" },
  { id: "bellwell", name: "倒悬钟井", hidden: true }, { id: "inkhall", name: "墨影回廊", hidden: true }, { id: "lantern", name: "纸灯渡", hidden: true },
]);
export const MAP_USAGE_KEY = "starblade_map_usage_v1";
export const COLD_REDESIGN_IDS = Object.freeze(["park", "mirror"]);

export function ensureMapUsage(save) {
  if (!save.mapUsage || typeof save.mapUsage !== "object") save.mapUsage = {};
  for (const m of TRACKED_MAPS) {
    const r = save.mapUsage[m.id];
    if (!r || typeof r !== "object") save.mapUsage[m.id] = { dwellMs: 0, visits: 0, lastAt: 0 };
    else {
      r.dwellMs = Math.max(0, Number(r.dwellMs) || 0);
      r.visits = Math.max(0, Math.floor(Number(r.visits) || 0));
      r.lastAt = Number(r.lastAt) || 0;
    }
  }
  return save.mapUsage;
}

export function usageRows(save) {
  const u = ensureMapUsage(save);
  return TRACKED_MAPS.map(m => ({ ...m, dwellSec: +(u[m.id].dwellMs / 1000).toFixed(1), visits: u[m.id].visits, lastAt: u[m.id].lastAt }));
}

// 冷度：先比停留时间，再比重玩次数；隐藏图默认不参与“重做”候选（它们是故意藏起来的奖励图）
export function rankColdMaps(save, { includeHidden = false, limit = 2 } = {}) {
  let rows = usageRows(save);
  if (!includeHidden) rows = rows.filter(r => !r.hidden);
  rows.sort((a, b) => (a.dwellSec - b.dwellSec) || (a.visits - b.visits) || a.id.localeCompare(b.id));
  return rows.slice(0, limit);
}
export function formatUsageRow(row) {
  if (!row) return "";
  return `${row.name} · 停留 ${Math.round(row.dwellSec)} 秒 · 重玩 ${row.visits} 次`;
}

export class MapUsageTracker {
  constructor(adventure) {
    this.adv = adventure;
    this.current = null;
    this._persistT = 0;
    ensureMapUsage(adventure.save || {});
    if (typeof window !== "undefined") window.__STARBLADE_MAP_USAGE__ = this;
  }
  currentMapId() {
    const a = this.adv;
    if (!a?.map) return null;
    if (a.map.id !== "city") return a.map.id;
    if (a.zone) return a.zone;
    const p = a.game?.player;
    return (p && a.map.area?.(p.x, p.y)) || "harbor";
  }
  enter(id = this.currentMapId()) {
    if (!id) return null;
    const u = ensureMapUsage(this.adv.save);
    if (!u[id]) return null;
    u[id].visits++;
    u[id].lastAt = Date.now();
    this.current = id;
    return u[id];
  }
  onLoad(id = this.currentMapId()) {
    this.current = null;
    return this.enter(id);
  }
  tick(realDt) {
    const id = this.currentMapId();
    if (!id) return;
    if (id !== this.current) this.enter(id);
    const u = ensureMapUsage(this.adv.save);
    if (!u[id]) return;
    const dt = Math.max(0, Math.min(0.5, Number(realDt) || 0));
    u[id].dwellMs += dt * 1000;
    this._persistT += dt;
    if (this._persistT >= 6) { this._persistT = 0; this.adv._persist?.(); }
  }
  rowFor(id = this.currentMapId()) { return usageRows(this.adv.save).find(r => r.id === id) || null; }
  snapshot() { return usageRows(this.adv.save); }
  coldest(limit = 2, opts = {}) { return rankColdMaps(this.adv.save, { ...opts, limit }); }
  report() {
    const rows = this.snapshot();
    return { rows, coldest: this.coldest(2), totalDwellSec: +rows.reduce((s, r) => s + r.dwellSec, 0).toFixed(1), totalVisits: rows.reduce((s, r) => s + r.visits, 0) };
  }
}
