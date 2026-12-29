// 冒险模式的配乐。同一个主旋律有几种编法：平时听笛子和古筝，被发现就换成鼓和唢呐，首领战再换一套。
// 曲子放在 assets/music/，用到哪张图才加载哪首；加载不到时继续用原来的合成配乐，不会没声音。
const ROOT = "assets/music/";
// 每首的循环点（秒）由 scripts/music-loops.mjs 量出来，写在 index.json 里
const HEAT = { explore: 0, battle: 1, boss: 2 }, CALM_SECONDS = 5;

// 把循环点前面那一小段叠进结尾，跳回去时像自然接上，不会咔哒一声
function weave(buffer, { start, end, bpm = 120 }) {
  if (!start || !end) return buffer; const sr = buffer.sampleRate, n = Math.min(Math.round(60 / bpm * sr), Math.floor(start * sr)), a = Math.round(start * sr) - n, b = Math.round(end * sr) - n;
  for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < n && b + i < d.length; i++) { const k = i / n * Math.PI / 2; d[b + i] = d[b + i] * Math.cos(k) + d[a + i] * Math.sin(k); } }
  return buffer;
}

export class Score {
  constructor(game) {
    this.game = game; this.buffers = new Map(); this.lanes = {}; this.mood = ""; this.steady = ""; this.calm = 0; this.on = false;
    // V0075 小节线切换：记录请求、边界排队与切换日志，供混音器与自动检查读取
    this.pendingMood = null; this.pendingAt = 0; this.lastSwitch = null; this.switchLog = []; this.currentBpmValue = 132;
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
    const origin = lane?.startedAt ?? now;
    const nextBar = origin + (Math.floor((now - origin) / barLen + 1e-7) + 1) * barLen;
    return { bpm, barLen, origin, now, nextBar };
  }

  // 进一张图：准备这张图要用的三首
  async enter(tune) {
    this.calmDown();
    const token = this.token = Symbol(); this.on = false; this.index ||= await fetch(`${ROOT}index.json`).then(r => r.ok ? r.json() : {}).catch(() => ({}));
    const want = this.index[tune] || this.index.city; if (!want || token !== this.token) return;
    const list = await Promise.all(["explore", "battle", "boss"].map(async mood => [mood, want[mood], await this._load(want[mood])])); if (token !== this.token || !this.game.world) return;
    const next = {}; for (const [mood, spec, buffer] of list) if (buffer) next[mood] = this.lanes[mood]?.buffer === buffer ? this.lanes[mood] : { spec, buffer }; for (const [mood, lane] of Object.entries(this.lanes)) if (next[mood] !== lane) this._fade(lane, 0, 0.8);
    this.lanes = next; this.mood = ""; this.pendingMood = null; this.lastSwitch = null; if (Object.keys(next).length) { this.on = true; this.game.audio.stopBgm(); }
  }
  leave() { this.token = null; this.calmDown(); for (const lane of Object.values(this.lanes)) this._fade(lane, 0, 0.4); this.lanes = {}; this.mood = ""; this.on = false; }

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
    try { if (g.cancelScheduledValues) g.cancelScheduledValues(when); if (g.setValueAtTime) g.setValueAtTime(g.value, when); if (g.linearRampToValueAtTime) g.linearRampToValueAtTime(to, when + time); else g.value = to; } catch { g.value = to; }
    if (!to) {
      const { source } = lane;
      if (source) {
        if (lane === this.lanes.explore && lane.from != null) { const p = ac.currentTime - lane.from, s = source.loopStart, e = source.loopEnd; lane.pos = p < e ? p : s + (p - s) % (e - s); }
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
    const lane = this.lanes[mood] || this.lanes.battle || this.lanes.explore; if (!lane) return;
    const bpm = lane.spec.bpm || this.currentBpmValue || 132, barLen = 240 / bpm;
    for (const [name, other] of Object.entries(this.lanes)) if (other !== lane && (other.gain || other.source)) this._fadeAt(other, 0, name === "explore" ? 0.5 : 0.35, at);
    if (!lane.source) {
      this._start(lane, at);
      if (lane.gain) {
        const g = lane.gain.gain, target = lane.spec.gain || 2;
        try { g.setValueAtTime(0, at); g.linearRampToValueAtTime(target, at + (mood === "explore" ? 1.1 : 0.12)); } catch { g.value = target; }
      }
    } else if (lane.gain) {
      const g = lane.gain.gain, target = lane.spec.gain || 2;
      try { g.setValueAtTime(g.value, at); g.linearRampToValueAtTime(target, at + (mood === "explore" ? 1.1 : 0.35)); } catch { g.value = target; }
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
    const mood = this._steady(dt, wanted);
    this.game.audio?.setMusicMode?.(mood);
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
    if (now >= this.pendingAt - 0.06) {
      const at = Math.max(this.pendingAt, now), to = this.pendingMood;
      this.pendingMood = null;
      this._switchMood(to, at);
    }
  }
}
