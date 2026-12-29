// V0180 点唱机分季：每季配乐成一辑，听过才解锁。
// 三张分辑收录 5 套配乐；曲目需实际播放聆听一段时间才解锁，所在分辑听过任意曲目即解锁，集齐整辑标记「整辑已收录」。
import { TRACKS } from "./jukebox.js";
import { iconSvg } from "./icons.js";

export const JUKEBOX_SEASONS = Object.freeze([
  Object.freeze({
    id: "season_1", season: 1, label: "第一季", name: "霓虹裂变", en: "SEASON I · NEON FRACTURE",
    color: "#38f2ff", accent: "#c084fc", icon: "wave",
    desc: "星刃裂渊序章：暗夜合成器与赛博鬼步电音，霓虹街区的第一场裂变。",
    trackIds: Object.freeze(["synthwave", "phonk"]),
  }),
  Object.freeze({
    id: "season_2", season: 2, label: "第二季", name: "机甲围城", en: "SEASON II · MECHA SIEGE",
    color: "#ff3b6b", accent: "#f5c451", icon: "heavy",
    desc: "重装围城篇：工业重金属与星海脉冲，钢铁洪流中的高速斩击。",
    trackIds: Object.freeze(["metal", "trance"]),
  }),
  Object.freeze({
    id: "season_3", season: 3, label: "第三季", name: "冰下回响", en: "SEASON III · ECHOES UNDER ICE",
    color: "#a5f3ff", accent: "#7dd3fc", icon: "frost",
    desc: "冰海远征篇：稀疏钢琴、长混响与低频脉冲，冰层之下的回声。",
    trackIds: Object.freeze(["ice_sea"]),
  }),
  Object.freeze({
    id: "season_4", season: 4, label: "第四季", name: "铁与火", en: "SEASON IV · IRON & FIRE",
    color: "#ff9f1c", accent: "#f43f5e", icon: "heavy",
    desc: "熔铸王朝工业篇：四首工业风原创合成配乐——铁砧行军、熔渣电音、活塞碎拍与地心挽歌。",
    trackIds: Object.freeze(["anvil_march", "slag_techno", "piston_break", "molten_requiem"]),
  }),
]);
export const JUKEBOX_HEARD_SAVE_KEY = "starblade_jukebox_heard_v1";
export const JUKEBOX_LISTEN_CONFIRM_SEC = 0.25;
export const JUKEBOX_SEASON_COUNT = JUKEBOX_SEASONS.length;
const VALID_IDS = new Set(TRACKS.map(t => t.id));

export function parseHeardSave(raw) {
  let arr = raw;
  if (typeof raw === "string") {
    try { arr = JSON.parse(raw); } catch { arr = []; }
  }
  if (!Array.isArray(arr)) arr = [];
  const seen = new Set();
  const out = [];
  for (const id of arr) {
    if (typeof id === "string" && VALID_IDS.has(id) && !seen.has(id)) { seen.add(id); out.push(id); }
  }
  return out;
}
export function serializeHeardSave(state) {
  const heard = state && Array.isArray(state.heard) ? parseHeardSave(state.heard) : [];
  return JSON.stringify(heard);
}
export function createSeasonCollection(heardIds = []) {
  const heard = parseHeardSave(heardIds);
  return { heard, history: [], tracksHeard: heard.length, tracksTotal: TRACKS.length };
}
export function isTrackHeard(state, trackId) {
  return !!state && Array.isArray(state.heard) && state.heard.includes(trackId);
}
export function markTrackHeard(state, trackId) {
  if (!state || typeof state !== "object") return { ok: false, reason: "no_state", newlyUnlocked: false, track: null };
  const track = TRACKS.find(t => t.id === trackId) || null;
  if (!track) return { ok: false, reason: "unknown_track", newlyUnlocked: false, track: null };
  const album = JUKEBOX_SEASONS.find(s => s.trackIds.includes(trackId)) || null;
  if (!Array.isArray(state.heard)) state.heard = [];
  if (state.history && !Array.isArray(state.history)) state.history = [];
  const wasHeard = state.heard.includes(trackId);
  const albumWasUnlocked = album ? state.heard.some(id => album.trackIds.includes(id)) : false;
  const albumWasComplete = album ? album.trackIds.every(id => state.heard.includes(id)) : false;
  if (!wasHeard) {
    state.heard.push(trackId);
    state.tracksHeard = state.heard.length;
    state.tracksTotal = TRACKS.length;
    if (Array.isArray(state.history)) {
      state.history.push({ kind: "heard", trackId, albumId: album?.id || null, at: Date.now() });
      if (state.history.length > 80) state.history.shift();
    }
  }
  const albumUnlocked = album ? state.heard.some(id => album.trackIds.includes(id)) : false;
  const albumComplete = album ? album.trackIds.every(id => state.heard.includes(id)) : false;
  return {
    ok: true, track, album, newlyUnlocked: !wasHeard,
    albumNewlyUnlocked: !albumWasUnlocked && albumUnlocked,
    albumNewlyComplete: !albumWasComplete && albumComplete,
    wasHeard, albumUnlocked, albumComplete,
  };
}
export function buildSeasonAlbums(state) {
  const heard = new Set(state && Array.isArray(state.heard) ? parseHeardSave(state.heard) : []);
  return JUKEBOX_SEASONS.map(season => {
    const tracks = season.trackIds.map(id => {
      const t = TRACKS.find(tr => tr.id === id);
      if (!t) return null;
      const unlocked = heard.has(id);
      return {
        ...t, seasonId: season.id, season: season.season, heard: unlocked, unlocked, locked: !unlocked,
        buttonLabel: unlocked ? "立即切歌试听" : "试听并解锁",
      };
    }).filter(Boolean);
    const heardCount = tracks.filter(t => t.heard).length;
    const total = tracks.length;
    const lockedCount = total - heardCount;
    const unlocked = heardCount > 0;
    const complete = total > 0 && heardCount === total;
    const statusLabel = complete ? "整辑已收录" : unlocked ? "已解锁 · 试听解锁余下曲目" : "未解锁 · 听过本季曲目即解锁";
    return {
      ...season, tracks, trackIds: [...season.trackIds], total, heardCount, lockedCount, unlocked, complete,
      progressPercent: Math.round((heardCount / Math.max(1, total)) * 100),
      remainingTracks: tracks.filter(t => !t.heard).map(t => t.id), statusLabel,
    };
  });
}
export function getTrackAlbum(seasonState, trackId) {
  return buildSeasonAlbums(seasonState).find(a => a.trackIds.includes(trackId)) || null;
}
export function getSeasonSummary(state) {
  const albums = buildSeasonAlbums(state);
  const heard = parseHeardSave(state?.heard || []);
  const locked = TRACKS.filter(t => !heard.includes(t.id));
  return {
    albums, tracksHeard: heard.length, tracksTotal: TRACKS.length, tracksLocked: locked.length,
    albumsTotal: albums.length,
    albumsUnlocked: albums.filter(a => a.unlocked).length,
    albumsComplete: albums.filter(a => a.complete).length,
    allUnlocked: heard.length >= TRACKS.length,
    nextLockedTrack: locked[0] ? { id: locked[0].id, name: locked[0].name, albumId: (albums.find(a => a.trackIds.includes(locked[0].id)) || {}).id || null } : null,
  };
}
export function createListenTracker(confirmSec = JUKEBOX_LISTEN_CONFIRM_SEC) {
  return { trackId: null, elapsed: 0, confirmSec: Math.max(0.02, Number(confirmSec) || JUKEBOX_LISTEN_CONFIRM_SEC), unlocked: false };
}
export function accumulateListen(tracker, { trackId = null, dt = 0 } = {}) {
  if (!tracker) return { trackId: null, elapsed: 0, reached: false, reset: false };
  const step = Math.max(0, Number(dt) || 0);
  if (!trackId) {
    const had = tracker.trackId;
    tracker.trackId = null; tracker.elapsed = 0; tracker.unlocked = false;
    return { trackId: null, elapsed: 0, reached: false, reset: !!had };
  }
  if (tracker.trackId !== trackId) {
    tracker.trackId = trackId; tracker.elapsed = 0; tracker.unlocked = false;
  }
  if (!tracker.unlocked) {
    tracker.elapsed = +(tracker.elapsed + step).toFixed(4);
    if (tracker.elapsed >= tracker.confirmSec) tracker.unlocked = true;
  }
  return { trackId, elapsed: tracker.elapsed, reached: tracker.unlocked, reset: false, confirmSec: tracker.confirmSec };
}

const SEASON_CSS = `
.sbjs-wrap{margin:10px 0 12px;}
.sbjs-summary{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 12px;border-radius:12px;background:linear-gradient(155deg,rgba(11,22,38,.9),rgba(10,12,24,.94));border:1px solid rgba(165,243,255,.22);margin-bottom:10px;}
.sbjs-sum-title{display:flex;align-items:center;gap:7px;font-size:11.5px;font-weight:900;color:#eafcff;}
.sbjs-sum-title .ic{width:15px;height:15px;color:#a5f3ff;}
.sbjs-sum-meta{font:800 10px/1.5 ui-monospace,Menlo,monospace;color:#9cc7e8;}
.sbjs-sum-meta b{color:#fff3c4;}
.sbjs-sum-next{font-size:10px;color:#c2d8ee;}
.sbjs-sum-next b{color:#a5f3ff;}
.sbjs-albums{display:flex;flex-direction:column;gap:12px;}
.sbjs-season{border-radius:14px;border:1px solid rgba(255,255,255,.12);background:linear-gradient(155deg,rgba(14,18,32,.86),rgba(9,11,22,.94));padding:10px 12px 12px;position:relative;overflow:hidden;}
.sbjs-season::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:linear-gradient(180deg,var(--sc,#38f2ff),transparent);}
.sbjs-season.locked{border-color:rgba(255,255,255,.09);}
.sbjs-season.complete{border-color:color-mix(in srgb,var(--sc,#38f2ff) 46%,transparent);box-shadow:inset 0 0 24px color-mix(in srgb,var(--sc,#38f2ff) 6%,transparent);}
.sbjs-album-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;}
.sbjs-album-id{display:flex;align-items:center;gap:8px;min-width:0;}
.sbjs-disc{width:35px;height:35px;border-radius:50%;flex:0 0 35px;background:radial-gradient(circle at center,#0b1020 0 17%,var(--sc,#38f2ff) 18% 21%,#11182c 22% 48%,var(--sc,#38f2ff) 49% 52%,#0b1020 53% 70%,#1b243a 71% 100%);border:1px solid color-mix(in srgb,var(--sc,#38f2ff) 52%,transparent);box-shadow:0 0 12px color-mix(in srgb,var(--sc,#38f2ff) 24%,transparent);display:flex;align-items:center;justify-content:center;}
.sbjs-disc .ic{width:14px;height:14px;color:var(--sc,#38f2ff);}
.sbjs-season.locked .sbjs-disc{filter:grayscale(.72) brightness(.72);}
.sbjs-album-titles{display:flex;flex-direction:column;gap:1px;min-width:0;}
.sbjs-album-titles strong{font-size:12px;color:#f2f9ff;display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.sbjs-album-titles strong em{font-style:normal;font-size:9px;font-weight:900;letter-spacing:.06em;color:var(--sc,#38f2ff);border:1px solid color-mix(in srgb,var(--sc,#38f2ff) 45%,transparent);border-radius:999px;padding:1px 6px;}
.sbjs-album-titles small{font-size:9px;color:#8aa0bd;letter-spacing:.04em;}
.sbjs-album-desc{font-size:10px;line-height:1.45;color:#a9bdd4;margin:2px 0 0;}
.sbjs-album-side{display:flex;align-items:center;gap:7px;flex-wrap:wrap;}
.sbjs-album-badge{font-size:9.5px;font-weight:900;padding:3px 8px;border-radius:999px;border:1px solid rgba(255,255,255,.16);color:#9fb4cb;background:rgba(255,255,255,.04);white-space:nowrap;}
.sbjs-season.unlocked .sbjs-album-badge{border-color:color-mix(in srgb,var(--sc,#38f2ff) 50%,transparent);color:#dff8ff;background:color-mix(in srgb,var(--sc,#38f2ff) 13%,transparent);}
.sbjs-season.complete .sbjs-album-badge{border-color:color-mix(in srgb,var(--sc,#38f2ff) 75%,transparent);color:#fff3c4;background:color-mix(in srgb,var(--sc,#38f2ff) 22%,transparent);}
.sbjs-album-progress{display:flex;align-items:center;gap:6px;}
.sbjs-album-bar{width:78px;height:6px;border-radius:999px;background:rgba(255,255,255,.08);overflow:hidden;}
.sbjs-album-bar i{display:block;height:100%;width:0%;background:linear-gradient(90deg,var(--sc,#38f2ff),#f5c451);}
.sbjs-album-progress span{font:800 9.5px/1 ui-monospace,Menlo,monospace;color:#c0d7ec;}
.sbjs-tracks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;}
.sbjs-tracks .sbx-card{margin:0;position:relative;min-width:0;}
.sbjs-tracks .sbx-card.track-locked{border-style:dashed;border-color:rgba(148,163,184,.24);background:rgba(10,16,30,.72);}
.sbjs-track-meta{display:flex;align-items:center;gap:5px;flex:none;}
.sbjs-track-lock{font:900 8.5px/1 ui-monospace,Menlo,monospace;padding:2px 6px;border-radius:999px;background:rgba(8,12,22,.82);border:1px solid rgba(255,255,255,.18);color:#9fb4cb;white-space:nowrap;}
.sbjs-tracks .sbx-card.track-heard .sbjs-track-lock{color:#a5f3ff;border-color:rgba(165,243,255,.4);}
.sbjs-tracks .sbx-card.track-locked .sbx-btn{border:1px solid rgba(56,242,255,.35);}
@media(max-width:760px){.sbjs-tracks{grid-template-columns:1fr;}}
`;

export class JukeboxSeasonsMode {
  constructor(game, hub = null) {
    this.game = game;
    this.hub = hub || (typeof window !== "undefined" ? window.__STARBLADE_HUB__ : null);
    this.state = this._load();
    this.listener = createListenTracker(JUKEBOX_LISTEN_CONFIRM_SEC);
    this._playLog = [];
    this._tickMs = 80;
    this._timer = null;
    this._injectStyles();
    if (typeof window !== "undefined") {
      window.__STARBLADE_JUKEBOX_SEASONS__ = this;
      this._timer = setInterval(() => this._tickListening(), this._tickMs);
    }
  }
  _load() {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(JUKEBOX_HEARD_SAVE_KEY) : null;
      const heard = parseHeardSave(raw);
      const s = createSeasonCollection(heard);
      if (s.history) s.history.push({ kind: "load", count: heard.length, at: Date.now() });
      return s;
    } catch { return createSeasonCollection([]); }
  }
  _save() {
    try { localStorage.setItem(JUKEBOX_HEARD_SAVE_KEY, serializeHeardSave(this.state)); } catch {}
  }
  _injectStyles() {
    if (document.getElementById("jukebox-seasons-style")) return;
    const st = document.createElement("style");
    st.id = "jukebox-seasons-style";
    st.textContent = SEASON_CSS;
    document.head.appendChild(st);
  }
  getState() { return { heard: [...this.state.heard], history: (this.state.history || []).slice(-10) }; }
  getAlbums() { return buildSeasonAlbums(this.state); }
  getSummary() { return getSeasonSummary(this.state); }
  getCurrentTrackId() {
    const hub = this.hub || window.__STARBLADE_HUB__;
    const jb = hub?.jukebox || window.__STARBLADE_JUKEBOX__;
    return jb?.getTrack?.()?.id || null;
  }
  _getPlayingTrackId() {
    const hub = this.hub || window.__STARBLADE_HUB__;
    const jb = hub?.jukebox || window.__STARBLADE_JUKEBOX__;
    const a = this.game?.audio;
    if (!jb || !a?.ctx || a.ctx.state !== "running") return null;
    const id = jb.getTrack?.()?.id || null;
    if (!id) return null;
    const active = !!(a.bgmRunning || a.iceSea?.running || jb.timer);
    return active ? id : null;
  }
  _tickListening() {
    const trackId = this._getPlayingTrackId();
    if (!trackId) {
      if (this.listener.trackId) { this.listener.trackId = null; this.listener.elapsed = 0; this.listener.unlocked = false; }
      return;
    }
    if (isTrackHeard(this.state, trackId)) {
      this.listener.trackId = trackId; this.listener.unlocked = true;
      return;
    }
    const res = accumulateListen(this.listener, { trackId, dt: this._tickMs / 1000 });
    if (res.reached) this.markHeard(trackId, { source: "listening" });
  }
  recordListeningTime(trackId, seconds) {
    if (!trackId) return { reached: false };
    const res = accumulateListen(this.listener, { trackId, dt: seconds });
    if (res.reached && !isTrackHeard(this.state, trackId)) this.markHeard(trackId, { source: "listening" });
    return res;
  }
  markHeard(trackId, { source = "api" } = {}) {
    const res = markTrackHeard(this.state, trackId);
    if (!res.ok) return res;
    if (res.newlyUnlocked) {
      this._save();
      this._playLog.push({ trackId, albumId: res.album?.id || null, source, at: Date.now(), albumNewlyUnlocked: res.albumNewlyUnlocked, albumNewlyComplete: res.albumNewlyComplete });
      if (this._playLog.length > 40) this._playLog.shift();
      const hub = this.hub || window.__STARBLADE_HUB__;
      if (hub && hub.open && hub.activeTab === "jukebox" && typeof hub.renderBody === "function") {
        try { hub.renderBody(); } catch {}
      }
    }
    return res;
  }
  refreshUI() {
    const hub = this.hub || window.__STARBLADE_HUB__;
    if (hub && hub.open && hub.activeTab === "jukebox" && typeof hub.renderBody === "function") hub.renderBody();
  }
  renderTrackCardsHtml() {
    const cur = this.getCurrentTrackId();
    const playing = this._getPlayingTrackId();
    return buildSeasonAlbums(this.state).map(a => a.tracks.map(t => {
      const on = t.id === cur;
      const locked = !t.heard;
      const btnLabel = t.heard ? (on ? "♪ 正在播放 / 选定" : "立即切歌试听") : (t.id === playing ? "♪ 试听中… 听过解锁" : "试听并解锁");
      const btnCls = t.heard ? (on ? "ghost" : "") : (on ? "" : "ghost");
      return `<div class="sbx-card${on ? " equipped" : ""} track-${t.heard ? "heard" : "locked"}" data-season="${a.id}" data-track-id="${t.id}" data-track-locked="${locked ? "1" : "0"}" data-track-heard="${t.heard ? "1" : "0"}">
        <div class="sbx-swatch" style="background:${t.color}"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <strong>${t.name}</strong>
          <div class="sbjs-track-meta">
            <span class="sbx-tag" style="color:${t.color}">${t.bpm} 拍/分</span>
            <span class="sbjs-track-lock">${t.heard ? "已解锁" : "未听过"}</span>
          </div>
        </div>
        <p>${t.desc}</p>
        <button type="button" class="sbx-btn ${btnCls}" data-track="${t.id}">${btnLabel}</button>
      </div>`;
    }).join("")).join("");
  }
  renderSummaryHtml() {
    const sum = getSeasonSummary(this.state);
    return `<div class="sbjs-summary" id="sbx-seasons-summary" data-heard="${sum.tracksHeard}" data-total="${sum.tracksTotal}" data-albums-unlocked="${sum.albumsUnlocked}" data-albums-complete="${sum.albumsComplete}">
      <div class="sbjs-sum-title">${iconSvg("nova")}<span>点唱机分季 · 每季配乐成一辑 · 听过才解锁</span></div>
      <div class="sbjs-sum-meta">已听 <b>${sum.tracksHeard}/${sum.tracksTotal}</b> 曲 · 已解锁分辑 <b>${sum.albumsUnlocked}/${sum.albumsTotal}</b> · 整辑收录 <b>${sum.albumsComplete}/${sum.albumsTotal}</b>${sum.allUnlocked ? " · 全辑解锁" : ""}</div>
      <div class="sbjs-sum-next">${sum.nextLockedTrack ? `下一首待听：<b>${sum.nextLockedTrack.name}</b>（点击试听即可解锁收录）` : "所有曲目已听过，分辑全部收录。"}</div>
    </div>`;
  }
  renderAlbumsHtml() {
    const albums = this.getAlbums();
    const cur = this.getCurrentTrackId();
    const playing = this._getPlayingTrackId();
    return `<div class="sbjs-wrap" id="sbx-seasons">
      ${this.renderSummaryHtml()}
      <div class="sbjs-albums">
        ${albums.map(a => `
          <section class="sbjs-season ${a.unlocked ? "unlocked" : "locked"} ${a.complete ? "complete" : ""}" data-season-album="${a.id}" data-season-label="${a.label}" data-season-unlocked="${a.unlocked ? "1" : "0"}" data-season-complete="${a.complete ? "1" : "0"}" data-season-heard="${a.heardCount}" data-season-total="${a.total}" style="--sc:${a.color}">
            <div class="sbjs-album-head">
              <div class="sbjs-album-id">
                <div class="sbjs-disc">${iconSvg(a.icon)}</div>
                <div class="sbjs-album-titles">
                  <strong><em>${a.label}</em>${a.name}</strong>
                  <small>${a.desc}</small>
                </div>
              </div>
              <div class="sbjs-album-side">
                <span class="sbjs-album-badge">${a.statusLabel}</span>
                <div class="sbjs-album-progress"><div class="sbjs-album-bar"><i style="width:${a.progressPercent}%"></i></div><span>${a.heardCount}/${a.total}</span></div>
              </div>
            </div>
            <div class="sbjs-tracks">
              ${a.tracks.map(t => {
                const on = t.id === cur;
                const locked = !t.heard;
                const btnLabel = t.heard ? (on ? "♪ 正在播放 / 选定" : "立即切歌试听") : (t.id === playing ? "♪ 试听中… 听过解锁" : "试听并解锁");
                const btnCls = t.heard ? (on ? "ghost" : "") : (on ? "" : "ghost");
                return `<div class="sbx-card${on ? " equipped" : ""} track-${t.heard ? "heard" : "locked"}" data-season="${a.id}" data-track-id="${t.id}" data-track-locked="${locked ? "1" : "0"}" data-track-heard="${t.heard ? "1" : "0"}">
                  <div class="sbx-swatch" style="background:${t.color}"></div>
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                    <strong>${t.name}</strong>
                    <div class="sbjs-track-meta">
                      <span class="sbx-tag" style="color:${t.color}">${t.bpm} 拍/分</span>
                      <span class="sbjs-track-lock">${t.heard ? "已解锁" : "未听过"}</span>
                    </div>
                  </div>
                  <p>${t.desc}</p>
                  <button type="button" class="sbx-btn ${btnCls}" data-track="${t.id}">${btnLabel}</button>
                </div>`;
              }).join("")}
            </div>
          </section>
        `).join("")}
      </div>
    </div>`;
  }
  getDiagnostics() {
    const sum = getSeasonSummary(this.state);
    const listener = { ...this.listener };
    return {
      heard: [...this.state.heard], tracksHeard: sum.tracksHeard, tracksTotal: sum.tracksTotal, tracksLocked: sum.tracksLocked,
      albumsTotal: sum.albumsTotal, albumsUnlocked: sum.albumsUnlocked, albumsComplete: sum.albumsComplete, allUnlocked: sum.allUnlocked,
      albums: sum.albums.map(a => ({ id: a.id, label: a.label, name: a.name, unlocked: a.unlocked, complete: a.complete, heardCount: a.heardCount, total: a.total, lockedCount: a.lockedCount, remainingTracks: a.remainingTracks, statusLabel: a.statusLabel })),
      nextLockedTrack: sum.nextLockedTrack, listener, playLog: this._playLog.slice(-6), saveKey: JUKEBOX_HEARD_SAVE_KEY,
      savedHeard: (() => { try { return parseHeardSave(localStorage.getItem(JUKEBOX_HEARD_SAVE_KEY)); } catch { return []; } })(),
      currentTrack: this.getCurrentTrackId(), playingTrack: this._getPlayingTrackId(),
    };
  }
  destroy() { if (this._timer) { clearInterval(this._timer); this._timer = null; } }
}
