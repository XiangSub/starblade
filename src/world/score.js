// 冒险模式的配乐。同一个主旋律有几种编法：平时听笛子和古筝，被发现就换成鼓和唢呐，首领战再换一套。
// 曲子放在 assets/music/，用到哪张图才加载哪首；加载不到时继续用原来的合成配乐，不会没声音。
import { weaveSeamlessLoop, scheduleEqualPowerFade } from "../music/cinematic-bgm.js";
const ROOT = "assets/music/";
// 每首的循环点（秒）由 scripts/music-loops.mjs 量出来，写在 index.json 里
const ZONE_STAY = 2.5, ZONE_FADE = 1.8; // 在新的区站稳这么久才换曲，沿着交界走不会来回跳；换的时候淡多久
const HEAT = { explore: 0, battle: 1, boss: 2, final: 2 }, CALM_SECONDS = 5;

// 把循环点前面两拍的混响尾音用等功率（cos/sin）叠进结尾，跳回去零咔哒、零能量凹陷
function weave(buffer, spec) {
  return weaveSeamlessLoop(buffer, { ...(spec || {}), overlapBeats: 2 });
}

export class Score {
  constructor(game) {
    this.game = game; this.buffers = new Map(); this.lanes = {}; this.old = {}; this.calms = new Map(); this.zone = ""; this.mood = ""; this.steady = ""; this.calm = 0; this.on = false;
    // V0075 小节线切换：记录请求、边界排队与切换日志，供混音器与自动检查读取
    this.pendingMood = null; this.pendingAt = 0; this.lastSwitch = null; this.switchLog = []; this.currentBpmValue = 132;
  }
  // 城里五个区平时各放各的（index.json 的 zones），没写的放城里那首。打架和首领不分区
  setZone(id) {
    if (!id || id === this.zone) { this.nextZone = null; return; }
    const now = this.game.audio.ctx?.currentTime ?? 0;
    if (this.nextZone?.id !== id) { this.nextZone = { id, at: now }; return; }
    if (now - this.nextZone.at < ZONE_STAY) return;
    this.zone = id; this.nextZone = null;
    this._changeCalm().catch(error => console.warn("这个区的曲子没有换成，先接着放原来的", error)); // 音乐出错不打断游戏
  }
  _calmSpec() { return this.want?.zones?.[this.zone] || this.want?.explore; }
  async _changeCalm() {
    const { token, zone } = this, spec = this._calmSpec(); if (!this.on || !spec || spec.file === this.lanes.explore?.spec.file) return;
    const buffer = await this._load(spec); if (!buffer || token !== this.token || zone !== this.zone || !this.on) return;
    const old = this.lanes.explore, at = this.barInfo().nextBar, lane = this.calms.get(spec.file) || { spec, buffer, calm: true };
    this.calms.set(spec.file, lane); if (old) this.calms.set(old.spec.file, old);
    this.lanes = { ...this.lanes, explore: lane };
    if (this.mood !== "explore" || !old?.source) return; // 正在打架：等打完再从新的这首接
    this._fadeAt(old, 0, ZONE_FADE, at); this._start(lane, at); if (lane.gain) scheduleEqualPowerFade(lane.gain.gain, 0, spec.gain || 2, at, ZONE_FADE);
    this.lastSwitch = { from: "explore", to: "explore", zone, at, aligned: true };
  }
  _activeLane() {
    const cur = this.lanes[this.mood];
    if (cur && cur.source) return cur;
    return Object.values(this.lanes).find(l => l.source) || this.lanes.explore || Object.values(this.lanes)[0] || null;
  }
  barInfo() {
    const ac = this.game.audio.ctx, now = ac ? ac.currentTime : 0;
    const lane = this._activeLane();
    const bpm = lane?.spec?.bpm || this.currentBpmValue || 132;
    const barLen = 240 / bpm;
    const origin = lane?.from != null ? lane.from + (lane.spec.start || 0) : now; // 循环点在小节线上；接着上次停的地方放时，开始的那一刻不在
    const nextBar = origin + (Math.floor((now - origin) / barLen + 1e-7) + 1) * barLen;
    return { bpm, barLen, origin, now, nextBar };
  }

  // 进一张图：准备这张图要用的三首
  async enter(tune, zone = "") {
    this.zone = zone; this.nextZone = null; this.calms = new Map();
    this.calmDown(); this.missing = false;
    const token = this.token = Symbol(); this.on = false; this.index ||= await fetch(`${ROOT}index.json`).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    const want = this.index[tune] || this.index.city; if (!want || token !== this.token) return;
    // 先载探索那首，一好就响；战斗和首领的随后补上。三首一起等，进城要安静好几秒
    this.want = want;
    const load = async mood => { const spec = mood === "explore" ? this._calmSpec() : want[mood]; return [mood, spec, await this._load(spec)]; }, first = await load("explore"); if (token !== this.token || !this.game.world) return;
    const add = ([mood, spec, buffer]) => { if (buffer) this.lanes = { ...this.lanes, [mood]: this.old[mood]?.buffer === buffer ? this.old[mood] : { spec, buffer, calm: mood === "explore" } }; };
    this.old = this.lanes; this.lanes = {}; add(first);
    for (const lane of Object.values(this.old)) if (lane !== this.lanes.explore) this._fade(lane, 0, 0.8);
    this.mood = ""; this.pendingMood = null; this.lastSwitch = null;
    if (first[2]) this._begin();
    for (const track of await Promise.all(["battle", "boss"].map(load))) if (token === this.token && this.game.world) { add(track); if (track[2] && this.steady === track[0]) this.mood = ""; /* 已经打起来了，这首一到就换上 */ }
    if (token !== this.token || !this.game.world) return;
    if (Object.keys(this.lanes).length) { if (!this.on) this._begin(); } else { this.token = null; this.missing = true; this.game.audio.startBgm("explore"); } // 一首都载不到：用合成器，不能没声音
  }
  // 王座那一战有自己的曲子，只有城里有；巨像要出来了才载
  async prepareFinal() {
    const { token, want } = this, spec = want?.final; if (!spec || this.lanes.final) return;
    const buffer = await this._load(spec); if (!buffer || token !== this.token || !this.game.world) return;
    this.lanes = { ...this.lanes, final: { spec, buffer } }; if (this.steady === "final") this.mood = "";
  }
  _begin() { const a = this.game.audio; this.on = true; a.scoreActive = true; a.scoreThin = !!this.lanes.explore?.spec.thin; a.stopBgm(); const shape = a.layers?.pending?.target || a.layers?.applied; /* 排着队还没生效的那次优先 */ if (shape && a.ctx) a.applyAdaptiveShape?.(shape, a.ctx.currentTime); }
  // 正在放的曲子比 A 小调高几个半音，短乐句跟着移，叠上去才不打架
  get key() { return (this.on && this._activeLane()?.spec?.key) || 0; }
  leave() { this.token = null; this.calmDown(); for (const lane of Object.values(this.lanes)) this._fade(lane, 0, 0.4); this.lanes = {}; this.mood = ""; this.on = false; if (this.game.audio && !this.game.audio.cinematic?.activeTrack) this.game.audio.scoreActive = false; }

  _load(spec) {
    if (!spec) return null; const ac = this.game.audio.ctx; if (!ac) return null;
    if (!this.buffers.has(spec.file)) this.buffers.set(spec.file, fetch(ROOT + spec.file).then(r => { if (!r.ok) throw Error(r.status); return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).then(b => weave(b, spec)).catch(() => { this.buffers.delete(spec.file); return null; }));
    return this.buffers.get(spec.file);
  }
  _start(lane, startAt = null) {
    const a = this.game.audio, ac = a.ctx; if (!ac) return null;
    const source = ac.createBufferSource(), gain = ac.createGain(); source.buffer = lane.buffer; source.loop = true; source.loopStart = lane.spec.start || 0; source.loopEnd = lane.spec.end || lane.buffer.duration;
    // 每次开战从不同的乐句切入（四小节一句），不会老听同一个开头
    const four = 960 / (lane.spec.bpm || 120), first = source.loopStart - Math.floor(Math.max(0, source.loopStart - 2.5) / four) * four, lines = Math.max(1, Math.floor((source.loopEnd - first) / four) - 1);
    const at = lane.pos ?? (lane === this.lanes.battle ? first + (this.turn = ((this.turn ?? -1) + 1) % lines) * four : 0);
    const when = startAt == null ? ac.currentTime : Math.max(startAt, ac.currentTime);
    gain.gain.value = 0; source.connect(gain); gain.connect(a.bgmGain);
    try { source.start(when, at); } catch { source.start(0, at); }
    Object.assign(lane, { source, gain, from: when - at, startedAt: when, offset: at });
    this.currentBpmValue = lane.spec.bpm || 132;
    a.layers?.rebase(when, this.currentBpmValue);
    return { when, at };
  }
  _fadeAt(lane, to, time, at = null) {
    const ac = this.game.audio.ctx; if (!lane.gain || !ac) return;
    const when = at == null ? ac.currentTime : Math.max(at, ac.currentTime);
    const g = lane.gain.gain;
    scheduleEqualPowerFade(g, g.value, to, when, time);
    if (!to) {
      const { source } = lane;
      if (source) {
        if (lane.calm && lane.from != null) { const p = Math.max(lane.offset || 0, ac.currentTime - lane.from) /* 排在下一小节、还没响就又换走，算出来会比起点还早，再放时浏览器报错 */, s = source.loopStart, e = source.loopEnd; lane.pos = p < e ? p : s + (p - s) % (e - s); }
        try { source.stop(when + time + 0.05); } catch { /* 已停止 */ }
      }
      lane.source = lane.gain = null;
    }
  }
  _fade(lane, to, time) { this._fadeAt(lane, to, time, null); }

  // V0075：把切换排到下一小节线；WebAudio 增益与启动时间都在该边界生效
  _switchMood(mood, at) {
    const ac = this.game.audio.ctx; if (!ac) { this.mood = mood; return; }
    const from = this.mood;
    const lane = this.lanes[mood] || (mood === "final" && this.lanes.boss) || this.lanes.battle || this.lanes.explore; if (!lane) return;
    const bpm = lane.spec.bpm || this.currentBpmValue || 132, barLen = 240 / bpm;
    for (const [name, other] of Object.entries(this.lanes)) if (other !== lane && (other.gain || other.source)) this._fadeAt(other, 0, name === "explore" ? 0.5 : 0.35, at);
    if (!lane.source) {
      this._start(lane, at);
      if (lane.gain) {
        const g = lane.gain.gain, target = lane.spec.gain || 2;
        scheduleEqualPowerFade(g, 0, target, at, mood === "explore" ? 1.1 : 0.16);
      }
    } else if (lane.gain) {
      const g = lane.gain.gain, target = lane.spec.gain || 2;
      scheduleEqualPowerFade(g, g.value, target, at, mood === "explore" ? 1.1 : 0.35);
    }
    this.mood = mood; this.currentBpmValue = bpm;
    this.lastSwitch = { from, to: mood, at, barLength: barLen, bpm, aligned: true };
    this.switchLog.push(this.lastSwitch); if (this.switchLog.length > 30) this.switchLog.shift();
    this.game.audio.layers?.rebase(at, bpm);
  }

  // 倒下或换场时直接重来，不用等安静 5 秒
  calmDown() { this.steady = ""; this.calm = 0; }

  // 气氛升得快、降得慢：打斗间隙闪一下「平时」不会让曲子掉下去又弹回来
  _steady(dt, mood) {
    if (!this.steady || HEAT[mood] >= HEAT[this.steady]) { this.steady = mood; this.calm = 0; return mood; }
    this.calm += dt;
    if (this.calm >= CALM_SECONDS) { this.steady = mood; this.calm = 0; }
    return this.steady;
  }

  // 每帧调用：该是什么气氛就淡到哪首，打完一阵不会马上切回去；同时同步全作原创主题编曲（探索/战斗/Boss）
  update(dt, wanted) {
    if (this.game.audio?.cinematic?.activeTrack === "ending") return;
    const mood = this._steady(dt, wanted);
    this.game.audio?.setMusicMode?.(mood === "final" ? "boss" : mood);
    if (!this.on) return; if (this.game.audio.bgmRunning || window.__STARBLADE_JUKEBOX__?.timer) return this.leave(); // 玩家按 N 自己点了歌，就让位
    const ac = this.game.audio.ctx, now = ac ? ac.currentTime : 0;
    if (!this.mood) { this._switchMood(mood, now); this.pendingMood = null; return; }
    if (mood === this.mood) { this.pendingMood = null; return; }
    // 新目标先排队到当前乐曲的下一小节线；临近小节线才真正启动/淡入，确保落在小节线
    if (this.pendingMood !== mood) {
      this.pendingMood = mood;
      const info = this.barInfo();
      this.pendingAt = info.nextBar;
      this.lastPlan = { from: this.mood, to: mood, at: this.pendingAt, barLength: info.barLen, bpm: info.bpm, origin: info.origin, aligned: true };
    }
    this.settle();
  }
  // 排好的换曲，到了小节线就换。暂停时也会来叫（game/flow.js），不然首领刚倒下就按暂停，首领曲会一直放
  settle() {
    const ac = this.game.audio.ctx, now = ac ? ac.currentTime : 0;
    if (!this.on || !this.pendingMood || now < this.pendingAt - 0.06) return;
    const to = this.pendingMood;
    this.pendingMood = null;
    this._switchMood(to, Math.max(this.pendingAt, now));
  }
}
