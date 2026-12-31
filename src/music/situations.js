// V0073 六大处境曲（反击 / 不屈 / 势均力敌 / 压迫 / 追逐 / 胜利）：
// 全部基于全作 A 小调五声主旋律基因创作，每段拥有鲜明的音高轮廓、节奏型与音色，一听即知战局变化！

const midiToHz = m => 440 * (2 ** ((m - 69) / 12));

export const SITUATION_CUES = {
  counter: {
    id: "counter",
    name: "反击",
    en: "COUNTER",
    color: "#38f2ff",
    duration: 1.65,
    cooldown: 3.5,
    desc: "凌厉上行四音刃鸣（E5→A5→C6→E6）配清脆军鼓切入，宣告反攻时刻",
    notes: [[0.0, 76, 0.14], [0.13, 81, 0.14], [0.26, 84, 0.18], [0.44, 88, 0.65]],
    voice: "blade_fanfare",
    bass: [45, 52],
  },
  unyielding: {
    id: "unyielding",
    name: "不屈",
    en: "UNYIELDING",
    color: "#ff9f43",
    duration: 2.35,
    cooldown: 9.0,
    desc: "低沉心跳双鼓叠加弦乐昂扬爬升（A4→C5→D5→E5→A5）与温暖合唱，绝境反扑",
    notes: [[0.0, 69, 0.34], [0.34, 72, 0.32], [0.66, 74, 0.3], [0.96, 76, 0.36], [1.32, 81, 0.85]],
    voice: "heroic_bow",
    bass: [33, 40],
  },
  even_match: {
    id: "even_match",
    name: "势均力敌",
    en: "EVEN MATCH",
    color: "#ffd166",
    duration: 2.0,
    cooldown: 8.5,
    desc: "高音竹笛与低音拨弦交替对峙呼应，紧绷节拍如剑客试招僵持",
    notes: [[0.0, 76, 0.2], [0.25, 79, 0.18], [0.48, 76, 0.22], [0.85, 64, 0.2], [1.1, 67, 0.18], [1.35, 64, 0.26]],
    voice: "duel_call_response",
    bass: [40, 45],
  },
  oppressive: {
    id: "oppressive",
    name: "压迫",
    en: "OPPRESSIVE",
    color: "#ff4d5a",
    duration: 2.4,
    cooldown: 8.5,
    desc: "极低频半音压迫（A2→Bb2→A2）与沉重战鼓、摩擦金属弦音，强敌逼近",
    notes: [[0.0, 45, 0.65], [0.68, 46, 0.62], [1.34, 45, 0.85]],
    voice: "dread_sub",
    bass: [33, 34, 33],
  },
  chase: {
    id: "chase",
    name: "追逐",
    en: "CHASE",
    color: "#c084fc",
    duration: 1.9,
    cooldown: 6.5,
    desc: "152 拍/分十六分急促疾驰琶音与紧迫脉冲鼓点，高速追击逃脱",
    notes: [
      [0.0, 69, 0.12], [0.1, 72, 0.12], [0.2, 76, 0.12], [0.3, 81, 0.14],
      [0.44, 76, 0.12], [0.54, 74, 0.12], [0.64, 79, 0.12], [0.74, 84, 0.18],
      [0.94, 81, 0.12], [1.04, 79, 0.12], [1.14, 76, 0.12], [1.24, 81, 0.35],
    ],
    voice: "chase_arp",
    bass: [33, 36, 38, 40],
  },
  victory: {
    id: "victory",
    name: "胜利",
    en: "VICTORY",
    color: "#5ef2c2",
    duration: 2.6,
    cooldown: 4.0,
    desc: "明亮五声大调辉光（E5-A5-B5-E6-A6）配古筝琶音与金光和弦落幕",
    notes: [[0.0, 76, 0.2], [0.2, 81, 0.2], [0.4, 83, 0.22], [0.64, 88, 0.36], [1.02, 93, 1.25]],
    voice: "victory_fanfare",
    bass: [45, 52, 57],
  },
  clutch_kill: {
    key: 2, // 这一句写在 B 小调上
    id: "clutch_kill",
    name: "极限反杀",
    en: "CLUTCH COMEBACK",
    color: "#ffd166",
    duration: 4.2,
    cooldown: 6.0,
    desc: "残血斩杀强敌瞬间掀开低通滤镜，爆出明亮高音弦乐清鸣与收刃回响",
    notes: [[0.0, 71, 0.22], [0.16, 78, 0.24], [0.34, 83, 0.32], [0.58, 86, 0.45], [0.96, 90, 1.85]],
    voice: "clutch_release",
    bass: [47, 54, 59],
  },
  flawless_clear: {
    key: 2, // 这一句写在 B 小调上
    id: "flawless_clear",
    name: "无伤归鞘",
    en: "FLAWLESS MASTERY",
    color: "#7ff2ff",
    duration: 5.2,
    cooldown: 6.0,
    desc: "零受击通关或无伤斩首领：晶莹钢琴泛音 + 高贵大九和弦 + 清脆归鞘金属鸣响",
    notes: [[0.0, 78, 0.32], [0.28, 83, 0.34], [0.56, 85, 0.38], [0.88, 90, 0.65], [1.45, 95, 2.2]],
    voice: "flawless_sheathe",
    bass: [47, 54, 59, 61],
  },
  fallen_elegy: {
    key: 2, // 这一句写在 B 小调上
    id: "fallen_elegy",
    name: "落刃短挽歌",
    en: "FALLEN ELEGY",
    color: "#ff6b81",
    duration: 2.6,
    cooldown: 3.0,
    desc: "倒地瞬间低沉大提琴下行叹息配渐弱心跳，契合 2 秒重生节奏不硬掐长曲",
    notes: [[0.0, 54, 0.55], [0.52, 52, 0.52], [1.02, 50, 0.55], [1.55, 49, 0.92]],
    voice: "fallen_cello",
    bass: [42, 40, 38, 37],
  },
};

export const SITUATION_IDS = ["counter", "unyielding", "even_match", "oppressive", "chase", "victory"];
export const MILESTONE_CUE_IDS = ["clutch_kill", "flawless_clear", "fallen_elegy"];

export function renderSituationCue(ac, out, cueId, t0 = ac.currentTime + 0.02, masterVol = 0.55, shift = 0) { // shift：整句移几个半音
  const cue = SITUATION_CUES[cueId];
  if (!cue || !ac || !out) return null;
  const sr = ac.sampleRate;

  const bus = ac.createGain();
  bus.gain.setValueAtTime(masterVol, t0);
  bus.connect(out);

  const mkNoise = (sec, decay) => {
    const len = Math.max(1, Math.round(sr * sec));
    const b = ac.createBuffer(1, len, sr), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-(i / sr) * decay);
    return b;
  };

  const playTone = (type, freq, start, dur, vol, filterHz = 5200, detune = 0) => {
    const o = ac.createOscillator(), flt = ac.createBiquadFilter(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq * 2 ** (shift / 12), start);
    if (detune) o.detune.setValueAtTime(detune, start);
    flt.type = "lowpass"; flt.frequency.setValueAtTime(filterHz, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + Math.min(0.018, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0006, start + dur + 0.06);
    o.connect(flt); flt.connect(g); g.connect(bus);
    o.start(start); o.stop(start + dur + 0.1);
  };

  const playDrum = (start, f0, f1, dur, vol) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(f0, start);
    o.frequency.exponentialRampToValueAtTime(f1, start + dur * 0.7);
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0008, start + dur);
    o.connect(g); g.connect(bus);
    o.start(start); o.stop(start + dur + 0.03);
  };

  if (cueId === "counter") {
    // Crisp metallic blade-ring + soaring ascending 4-note triad counter fanfare + snare snap!
    for (const [f, a] of [[1480, 0.16], [2220, 0.11], [3320, 0.08]]) playTone("sine", f, t0, 0.45, a, 7000);
    const sn = ac.createBufferSource(); sn.buffer = mkNoise(0.12, 22);
    const sg = ac.createGain(); sg.gain.setValueAtTime(0.28, t0);
    sn.connect(sg); sg.connect(bus); sn.start(t0);
    for (const [off, m, d] of cue.notes) {
      playTone("sawtooth", midiToHz(m), t0 + off, d, 0.24, 4800);
      playTone("triangle", midiToHz(m + 12), t0 + off, d * 0.9, 0.12, 6200);
    }
    playDrum(t0, 140, 42, 0.18, 0.42);
    playDrum(t0 + 0.44, 150, 40, 0.22, 0.48);
  } else if (cueId === "unyielding") {
    // Double heartbeat pulse + rising heroic string bow + warm choir fifth
    for (const beat of [0, 0.22, 0.85, 1.07, 1.7]) playDrum(t0 + beat, 95, 36, 0.28, 0.46);
    for (const [off, m, d] of cue.notes) {
      playTone("sawtooth", midiToHz(m), t0 + off, d, 0.22, 2600, -5);
      playTone("sawtooth", midiToHz(m), t0 + off, d, 0.22, 2600, 6);
    }
    for (const m of [57, 64, 69]) playTone("triangle", midiToHz(m), t0 + 1.25, 1.0, 0.12, 1800);
  } else if (cueId === "even_match") {
    // High flute call vs low plucked string response + taut rhythmic clicks
    cue.notes.forEach(([off, m, d], idx) => {
      const isCall = idx < 3;
      playTone(isCall ? "triangle" : "sawtooth", midiToHz(m), t0 + off, d, isCall ? 0.28 : 0.22, isCall ? 4200 : 1900);
    });
    for (let i = 0; i < 8; i++) {
      const n = ac.createBufferSource(); n.buffer = mkNoise(0.03, 95);
      const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 3200;
      const ng = ac.createGain(); ng.gain.setValueAtTime(i % 2 === 0 ? 0.2 : 0.1, t0 + i * 0.22);
      n.connect(hp); hp.connect(ng); ng.connect(bus); n.start(t0 + i * 0.22);
    }
  } else if (cueId === "oppressive") {
    // Deep heavy tritone/minor-2nd dread sub-bass + booming slow war drums
    for (const [off, m, d] of cue.notes) {
      playTone("sawtooth", midiToHz(m), t0 + off, d, 0.34, 420, -9);
      playTone("sine", midiToHz(m - 12), t0 + off, d, 0.42, 240);
    }
    playDrum(t0, 80, 28, 0.55, 0.62);
    playDrum(t0 + 0.68, 76, 26, 0.55, 0.58);
    playDrum(t0 + 1.34, 72, 24, 0.72, 0.66);
  } else if (cueId === "chase") {
    // High-BPM galloping 16th-note pursuit ostinato + driving kick/hat pulse
    for (const [off, m, d] of cue.notes) {
      playTone("sawtooth", midiToHz(m), t0 + off, d, 0.2, 4600);
    }
    for (let i = 0; i < 8; i++) {
      const st = t0 + i * 0.197; // 152 BPM 8ths
      if (i % 2 === 0) playDrum(st, 155, 44, 0.12, 0.42);
      const n = ac.createBufferSource(); n.buffer = mkNoise(0.035, 90);
      const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 6400;
      const ng = ac.createGain(); ng.gain.setValueAtTime(0.16, st + 0.098);
      n.connect(hp); hp.connect(ng); ng.connect(bus); n.start(st + 0.098);
    }
  } else if (cueId === "victory") {
    // Shimmering upward glissando + radiant pentatonic triumph fanfare + golden chord resolve
    const gliss = [57, 60, 64, 67, 69, 72, 76, 81];
    gliss.forEach((m, i) => playTone("triangle", midiToHz(m), t0 + i * 0.045, 0.45, 0.14, 5800));
    for (const [off, m, d] of cue.notes) {
      playTone("triangle", midiToHz(m), t0 + off, d, 0.25, 6500);
      playTone("sine", midiToHz(m + 12), t0 + off, d * 0.9, 0.12, 7800);
    }
    for (const m of [57, 61, 64, 69]) playTone("triangle", midiToHz(m), t0 + 1.0, 1.45, 0.14, 3400);
    playDrum(t0 + 1.02, 130, 44, 0.35, 0.38);
  } else if (cueId === "clutch_kill") {
    // Crisp steel flash + soaring heroic B-minor/D-major fifth release + bright choral halo
    for (const [f, a] of [[1975, 0.14], [2960, 0.11], [4435, 0.07]]) playTone("sine", f, t0, 0.72, a, 9000);
    playDrum(t0, 150, 38, 0.45, 0.52);
    for (const [off, m, d] of cue.notes) {
      playTone("sawtooth", midiToHz(m), t0 + off, d, 0.18, 5200, -4);
      playTone("triangle", midiToHz(m), t0 + off, d * 1.05, 0.22, 7200, 4);
    }
    for (const m of [59, 66, 71, 74, 78]) playTone("triangle", midiToHz(m), t0 + 0.92, 2.4, 0.12, 4800);
  } else if (cueId === "flawless_clear") {
    // Crystalline high piano harmonics + noble add9 chord + crisp scabbard "shing!" at 1.45s
    const arp = [59, 66, 71, 73, 78, 83, 85, 90];
    arp.forEach((m, i) => playTone("sine", midiToHz(m), t0 + i * 0.075, 1.15, 0.13, 8400));
    for (const [off, m, d] of cue.notes) {
      playTone("triangle", midiToHz(m), t0 + off, d, 0.21, 7600);
      playTone("sine", midiToHz(m + 12), t0 + off, d * 0.85, 0.09, 9200);
    }
    for (const m of [59, 66, 73, 74, 78]) playTone("triangle", midiToHz(m), t0 + 1.45, 2.9, 0.11, 4200);
    // Crisp metallic blade-into-scabbard shimmer at climax
    for (const [f, a] of [[2489, 0.13], [3729, 0.1], [5588, 0.06]]) playTone("sine", f, t0 + 1.45, 0.9, a, 10000);
    const sh = ac.createBufferSource(); sh.buffer = mkNoise(0.14, 28);
    const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 4800;
    const sg = ac.createGain(); sg.gain.setValueAtTime(0.18, t0 + 1.45);
    sh.connect(hp); hp.connect(sg); sg.connect(bus); sh.start(t0 + 1.45);
  } else if (cueId === "fallen_elegy") {
    // Weeping low cello descent + fading double heartbeat + quiet dusk breath
    for (const [off, m, d] of cue.notes) {
      playTone("sawtooth", midiToHz(m), t0 + off, d, 0.2, 920, -5);
      playTone("triangle", midiToHz(m - 12), t0 + off, d * 1.1, 0.22, 480, 4);
    }
    playDrum(t0 + 0.06, 72, 32, 0.28, 0.42);
    playDrum(t0 + 0.34, 58, 28, 0.32, 0.26);
    playDrum(t0 + 1.15, 52, 26, 0.38, 0.16);
  }
  return { cue, bus };
}

export class SituationCueSystem {
  constructor(soundEngine) {
    this.sound = soundEngine;
    this.lastPlayed = {};
    this.activeCue = null;
    this.activeUntil = 0;
    this.history = [];
    if (typeof window !== "undefined") window.__STARBLADE_SITUATIONS__ = this;
  }

  trigger(cueId, force = false) {
    const cue = SITUATION_CUES[cueId];
    if (!cue) return false;
    const now = performance.now() / 1000;
    if (!force && this.lastPlayed[cueId] && (now - this.lastPlayed[cueId]) < cue.cooldown) return false;
    this.lastPlayed[cueId] = now;
    this.activeCue = cue;
    this.activeUntil = now + cue.duration;
    this.history.push({ id: cueId, at: now });
    if (this.history.length > 24) this.history.shift();

    if (this.sound?.ctx && !this.sound.muted) {
      renderSituationCue(this.sound.ctx, this.sound.bgmGain || this.sound.master, cueId, this.sound.ctx.currentTime + 0.015, 0.62, (this.sound.game?.world?.score?.key || 0) - (cue.key || 0));
    }
    return true;
  }

  get current() {
    if (!this.activeCue) return null;
    return (performance.now() / 1000) <= this.activeUntil ? this.activeCue : null;
  }

  bindGame(game) {
    if (!game?.events || game.__situationsBound) return;
    game.__situationsBound = true;
    const said = new WeakMap();
    let surrounded = false;

    // 1. 反击 (counter): Perfect parry or graze dodge turnaround
    game.events.on("parry", () => this.trigger("counter"));
    game.events.on("dodge", () => this.trigger("counter"));

    // 2. 不屈 (unyielding): Critical low HP (< 28%) while standing and fighting
    let fightDamageTaken = false;
    game.events.on("start", () => { fightDamageTaken = false; });
    game.events.on("hurt", () => {
      fightDamageTaken = true;
      const p = game.player;
      if (p && p.hp > 0 && p.hp / Math.max(1, p.maxHp) <= 0.28) this.trigger("unyielding");
    });

    // 3. 胜利 / 无伤归鞘 / 极限反杀
    game.events.on("clear", () => {
      if (!fightDamageTaken && game.stageDamageTaken === 0) this.trigger("flawless_clear");
      else this.trigger("victory");
      fightDamageTaken = false;
    });
    game.events.on("kill", ({ enemy }) => {
      const p = game.player;
      const lowHpClutch = !!(p && p.hp > 0 && p.hp / Math.max(1, p.maxHp) <= 0.28);
      if (enemy?.isBoss || enemy?.isLord) {
        if (lowHpClutch) {
          this.sound?.snapFilterOpen?.();
          this.trigger("clutch_kill");
        } else if (!fightDamageTaken) {
          this.trigger("flawless_clear");
        } else {
          this.trigger("victory");
        }
        fightDamageTaken = false;
      } else if (enemy?.isElite && lowHpClutch) {
        this.sound?.snapFilterOpen?.();
        this.trigger("clutch_kill");
      }
    });

    // 4. 压迫 / 势均力敌 / 追逐 dynamic combat evaluation
    game.events.on("step", () => {
      if (game.mode !== "playing") return;
      const p = game.player;
      if (!p) return;
      const bosses = game.enemies.filter(e => e.isBoss && e.hp > 0 && (!e.post || e.alert));
      const alerted = game.enemies.filter(e => e.hp > 0 && (!e.post || e.alert) && Math.hypot(e.x - p.x, e.y - p.y) < 760);

      // 压迫: Boss phase >= 2 OR 6+ swarming enemies
      // 每个首领每到一个新阶段响一次，势均力敌一场一次；被围住也只在刚围上的那一刻响。原来是每 8.5 秒响一遍，一整场都在重复
      const crowded = alerted.length >= 6, fresh = (b, what) => { const seen = said.get(b) || new Set(); if (seen.has(what)) return false; said.set(b, new Set([...seen, what])); return true; };
      const risen = bosses.find(b => (b.phase || 1) >= 2 && fresh(b, b.phase)), even = !risen && bosses.find(b => b.hp / Math.max(1, b.maxHp) <= 0.72 && b.hp / Math.max(1, b.maxHp) >= 0.32 && fresh(b, "even"));
      if (risen || (crowded && !surrounded)) this.trigger("oppressive");
      else if (even) this.trigger("even_match");
      surrounded = crowded || (surrounded && alerted.length >= 4);

      // 追逐: Active pursuit / escort / timed chase side quest or street event
      const w = game.world;
      const evId = w?.streetEvents?.active?.def?.id;
      const sqId = w?.sideQuests?.activeQuest?.id;
      if (evId === "ev_neon_gang" || evId === "ev_fleeing_thief" || sqId === "sq_recover_ledger" || sqId === "sq_escort_cart" || sqId === "sq_puzzle_runes") {
        this.trigger("chase");
      } else if (w?.streetEvents?.active?.kind === "duel") {
        this.trigger("even_match");
      }
    });
  }
}
