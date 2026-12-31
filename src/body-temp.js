// V0101 体温槽：在寒区停留或挨冻气会持续下降，归零时冻结 1.0 秒（破冰后回温保护），攻击命中与击杀可主动回温；与 V0177 体温心跳呼吸声无缝联动。

export const BODY_TEMP_MAX = 100;
export const BODY_TEMP_FREEZE_SEC = 1.0;
export const BODY_TEMP_THAW_RECOVERY = 38;
export const BODY_TEMP_COLD_DRAIN_PER_SEC = 7.5;    // Base cold zone drain
export const BODY_TEMP_ICE_EXTRA_DRAIN = 5.5;       // Extra drain standing on ice sheets / cryo gas
export const BODY_TEMP_WARM_RECOVER_PER_SEC = 14.0; // Passive warming when outside cold zone
export const BODY_TEMP_CHILL_HOLD = 2.5; // 水厂里刚挨过冻气，这么多秒内不自己回暖，不然带寒气的敌人就没有压力了
export const BODY_TEMP_HIT_WARM = 6.5;
export const BODY_TEMP_CRIT_WARM = 10.5;
export const BODY_TEMP_KILL_WARM = 18.0;
export const BODY_TEMP_BOSS_KILL_WARM = 32.0;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function createBodyTempState(initialTemp = BODY_TEMP_MAX) {
  const t = clamp(Number(initialTemp) || BODY_TEMP_MAX, 0, BODY_TEMP_MAX);
  return {
    temp: t,
    maxTemp: BODY_TEMP_MAX,
    frozen: false,
    freezeTimer: 0,
    freezeCount: 0,
    inColdZone: false,
    lastDelta: 0,
    totalWarmFromHits: 0,
    totalWarmFromKills: 0,
    totalColdFromFrost: 0,
    frozenX: 0,
    frozenY: 0,
  };
}

export function applyFrostChill(st, amount = 18) {
  if (!st || st.frozen) return { frozenNow: false, temp: st?.temp ?? 0 };
  const drop = Math.max(0, Number(amount) || 0);
  st.temp = clamp(st.temp - drop, 0, st.maxTemp);
  st.totalColdFromFrost = +(st.totalColdFromFrost + drop).toFixed(2);
  st.lastDelta = -drop;
  if (st.temp <= 0) {
    st.temp = 0;
    st.frozen = true;
    st.freezeTimer = BODY_TEMP_FREEZE_SEC;
    st.freezeCount++;
    return { frozenNow: true, temp: 0 };
  }
  return { frozenNow: false, temp: +st.temp.toFixed(2) };
}

export function warmBodyTemp(st, amount = BODY_TEMP_HIT_WARM, reason = "hit") {
  if (!st || st.frozen) return { gained: 0, temp: st?.temp ?? 0 };
  const before = st.temp;
  st.temp = clamp(st.temp + Math.max(0, Number(amount) || 0), 0, st.maxTemp);
  const gained = +(st.temp - before).toFixed(2);
  if (reason === "kill") st.totalWarmFromKills = +(st.totalWarmFromKills + gained).toFixed(2);
  else st.totalWarmFromHits = +(st.totalWarmFromHits + gained).toFixed(2);
  if (gained > 0) st.lastDelta = gained;
  return { gained, temp: +st.temp.toFixed(2) };
}

export function stepBodyTemp(st, dt, { inColdZone = false, onIceOrCryo = false, inWarmZone = false, coldDrainMult = 1.0, breathHolding = false, stillChilled = false } = {}) {
  if (!st) return { froze: false, thawed: false };
  const d = Math.max(0, Math.min(0.1, Number(dt) || 0));
  st.inColdZone = !!(inColdZone || onIceOrCryo);
  const mult = Math.max(1, Number(coldDrainMult) || 1);

  if (st.frozen) {
    st.freezeTimer = Math.max(0, st.freezeTimer - d);
    if (st.freezeTimer <= 0) {
      st.frozen = false;
      st.freezeTimer = 0;
      st.temp = BODY_TEMP_THAW_RECOVERY;
      return { froze: false, thawed: true };
    }
    return { froze: false, thawed: false };
  }

  let rate = 0;
  if (inWarmZone && !breathHolding) {
    rate = BODY_TEMP_WARM_RECOVER_PER_SEC * 1.8;
  } else if (st.inColdZone) {
    rate = -(BODY_TEMP_COLD_DRAIN_PER_SEC + (onIceOrCryo ? BODY_TEMP_ICE_EXTRA_DRAIN : 0)) * mult;
  } else if (breathHolding) {
    rate = -4.5 * mult;
  } else if (st.temp < st.maxTemp && !stillChilled) {
    rate = BODY_TEMP_WARM_RECOVER_PER_SEC;
  }

  if (rate !== 0) {
    st.temp = clamp(st.temp + rate * d, 0, st.maxTemp);
    st.lastDelta = +(rate * d).toFixed(3);
  }
  if (st.temp <= 0) {
    st.temp = 0;
    st.frozen = true;
    st.freezeTimer = BODY_TEMP_FREEZE_SEC;
    st.freezeCount++;
    return { froze: true, thawed: false };
  }
  return { froze: false, thawed: false };
}

const TEMP_CSS = `
#hud-temp-row{display:flex;align-items:center;gap:6px;margin-top:3px;}
#hud-temp-row.hidden{display:none!important;}
#hud-temp-row .bar-label.temp{color:#7dd3fc;}
#hud-temp-row.hypo .bar-label.temp{color:#ff6b7a;animation:tempPulse .6s ease-in-out infinite alternate;}
#hud-temp-row .temp-track{background:rgba(6,16,28,.85);border:1px solid rgba(125,211,252,.36);}
#temp-fill{height:100%;width:100%;border-radius:99px;background:linear-gradient(90deg,#38bdf8,#fbbf24,#ff7a28);transition:width .08s linear;}
#hud-temp-row.cold #temp-fill{background:linear-gradient(90deg,#0284c7,#38bdf8,#a5f3ff);}
#hud-temp-row.hypo #temp-fill{background:linear-gradient(90deg,#1d4ed8,#38f2ff,#ffffff);}
#temp-text{min-width:44px;text-align:right;color:#bceaff;}
#hud-temp-row.hypo #temp-text{color:#ff9ea8;}
#frost-screen-rim{position:fixed;inset:0;pointer-events:none;z-index:34;opacity:0;transition:opacity .18s ease;box-shadow:inset 0 0 95px rgba(56,214,255,.45),inset 0 0 28px rgba(186,242,255,.32);}
@keyframes tempPulse{from{opacity:.65;}to{opacity:1;}}
`;

export class BodyTempMode {
  constructor(game) {
    this.game = game;
    this.state = createBodyTempState(BODY_TEMP_MAX);
    this._forceColdZone = false;
    this._injectStyles();
    this._mountDom();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_BODY_TEMP__ = this;
  }
  _injectStyles() {
    if (typeof document === "undefined" || document.getElementById("body-temp-style")) return;
    const st = document.createElement("style");
    st.id = "body-temp-style";
    st.textContent = TEMP_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (typeof document === "undefined") return;
    const bars = document.querySelector(".vital-bars");
    if (bars && !document.getElementById("hud-temp-row")) {
      const row = document.createElement("div");
      row.id = "hud-temp-row";
      row.className = "bar-row hidden";
      row.innerHTML = `<span class="bar-label temp">体温</span><div class="bar-track temp-track"><div id="temp-fill" class="bar-fill"></div></div><span id="temp-text" class="bar-val">100%</span>`;
      bars.appendChild(row);
    }
    if (!document.getElementById("frost-screen-rim")) {
      const rim = document.createElement("div");
      rim.id = "frost-screen-rim";
      document.body.appendChild(rim);
    }
  }
  _detectEnvironment() {
    const g = this.game;
    const p = g?.player;
    if (!p) return { inColdZone: false, onIceOrCryo: false, inWarmZone: false };
    if (this._forceColdZone) return { inColdZone: true, onIceOrCryo: !!p.onIceSheet, inWarmZone: false };

    const world = g.world;
    if (world?.map?.id === "city") {
      const z = world.map?.area?.(p.x, p.y);
      const cold = z === "ice"; // 水厂算冷的地方（屏息、破冰下劈能用），但走路站着都不掉体温：一直被冻住很烦，音乐也听不完整。敌人的冻气照旧
      const inWarm = z === "forge";
      return { cold, safe: true, inColdZone: false, onIceOrCryo: false, inWarmZone: inWarm };
    }
    if (world?.map && (world.map.weather === "snow" || world.map.weather === "blizzard" || /ice|frost|snow/i.test(world.map.id || ""))) {
      return { inColdZone: true, onIceOrCryo: !!p.onIceSheet, inWarmZone: false };
    }
    if (window.__STARBLADE_EXPEDITION__?.active) {
      return { inColdZone: true, onIceOrCryo: !!p.onIceSheet, inWarmZone: false };
    }
    return { inColdZone: false, onIceOrCryo: !world && !!p.onIceSheet, inWarmZone: false };
  }

  // 第一次走进冷的地方才讲体温是什么
  _explainOnce(p) {
    const world = this.game.world, save = world?.save;
    if (!save || !p.inCold || save.seenCold) return;
    save.seenCold = true; world._persist?.();
    this.game.ui?.showToast?.("这里很冷，留意体温", "体温掉光会冻住一秒。打倒敌人或离开冷的地方会回暖，站定不动会掉得更快", "#7dd3fc");
  }

  chill(amount = 20, reason = "frost_gas") {
    const g = this.game;
    const p = g?.player;
    this._chilledAt = g?.time ?? 0;
    const res = applyFrostChill(this.state, amount);
    if (res.frozenNow && p) this._onFreezeStart(p);
    else if (p && amount >= 10) {
      g.vfx?.addText?.(p.x, p.y - 34, `寒气 -${Math.round(amount)}°`, "#7dd3fc", 14, -34, 0.55);
    }
    this._syncPlayerAndHud();
    return res;
  }

  _onFreezeStart(p) {
    const g = this.game;
    this.state.frozenX = p.x;
    this.state.frozenY = p.y;
    p.vx = 0; p.vy = 0;
    p.frozen = true;
    p.freezeTimer = BODY_TEMP_FREEZE_SEC;
    g?.audio?.playShieldBreak?.();
    g?.vfx?.addRing?.(p.x, p.y, 76, "#7dd3fc", 5, 0.32);
    g?.vfx?.spawnSparks?.(p.x, p.y, 18, "#bae6fd", null, Math.PI * 2, 90, 220);
    g?.vfx?.addText?.(p.x, p.y - 46, "失温冻结 1.0 秒!", "#7dd3fc", 20, -28, 0.95);
    g?.events?.emit?.("player:frozen", { duration: BODY_TEMP_FREEZE_SEC, freezeCount: this.state.freezeCount });
  }

  _onThaw(p) {
    const g = this.game;
    p.frozen = false;
    p.freezeTimer = 0;
    g?.audio?.playPickup?.(true);
    g?.vfx?.addRing?.(p.x, p.y, 68, "#e0f2fe", 4, 0.24);
    g?.vfx?.spawnSparks?.(p.x, p.y, 16, "#e0f2fe", null, Math.PI * 2, 110, 260);
    g?.vfx?.addText?.(p.x, p.y - 42, "破冰回温!", "#ffd166", 17, -36, 0.72);
    g?.events?.emit?.("player:thawed", { temp: this.state.temp });
  }

  _syncPlayerAndHud() {
    const g = this.game;
    const p = g?.player;
    const st = this.state;
    const frac = clamp(st.temp / st.maxTemp, 0, 1);

    if (p) {
      p.bodyTemp = +frac.toFixed(3);
      p.bodyTemperature = p.bodyTemp;
      p.frozen = st.frozen;
      p.freezeTimer = +st.freezeTimer.toFixed(3);
    }

    if (typeof document === "undefined") return;
    const row = document.getElementById("hud-temp-row");
    const fill = document.getElementById("temp-fill");
    const txt = document.getElementById("temp-text");
    const rim = document.getElementById("frost-screen-rim");
    const visible = g?.mode === "playing" && (st.inColdZone || st.frozen || (!!p?.breathHolding && p.tempDrains !== false) || st.temp < 82);

    if (row) {
      row.classList.toggle("hidden", !visible);
      row.classList.toggle("cold", st.temp <= 60 && st.temp > 30);
      row.classList.toggle("hypo", st.temp <= 30 || st.frozen);
    }
    if (fill) fill.style.width = `${Math.round(frac * 100)}%`;
    if (txt) txt.textContent = st.frozen ? `冻结 ${st.freezeTimer.toFixed(1)} 秒` : p?.breathHolding ? `${Math.round(st.temp)}% ×2` : `${Math.round(st.temp)}%`;
    if (rim) {
      const frostVis = visible && (st.frozen || st.temp < 42)
        ? (st.frozen ? 0.92 : clamp((42 - st.temp) / 42, 0, 0.75))
        : 0;
      rim.style.opacity = frostVis.toFixed(2);
    }
  }

  _drawFrozenIceBlock(ctx, isBloom) {
    const p = this.game?.player;
    const st = this.state;
    if (!ctx || !p) return;
    if (!st.frozen && !(st.inColdZone && st.temp < 35)) return;

    const t = Number(this.game.time) || 0;
    ctx.save();
    ctx.translate(p.x, p.y);

    if (st.frozen) {
      // Crystalline hexagonal translucent ice prism encasing the frozen hero!
      const prog = clamp(st.freezeTimer / BODY_TEMP_FREEZE_SEC, 0, 1);
      ctx.beginPath();
      ctx.moveTo(0, -38); ctx.lineTo(25, -18); ctx.lineTo(22, 20);
      ctx.lineTo(0, 30); ctx.lineTo(-22, 20); ctx.lineTo(-25, -18);
      ctx.closePath();

      if (isBloom) {
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 6.5;
        ctx.globalAlpha = 0.75;
        ctx.stroke();
      } else {
        const ig = ctx.createLinearGradient(-22, -36, 22, 28);
        ig.addColorStop(0, "rgba(186, 236, 255, 0.36)");
        ig.addColorStop(0.5, "rgba(56, 189, 248, 0.24)");
        ig.addColorStop(1, "rgba(14, 116, 144, 0.42)");
        ctx.fillStyle = ig;
        ctx.fill();
        ctx.strokeStyle = "#082f49";
        ctx.lineWidth = 4.2;
        ctx.stroke();
        ctx.strokeStyle = "#bae6fd";
        ctx.lineWidth = 2.0;
        ctx.stroke();

        // Internal ice crystal facets
        ctx.strokeStyle = "rgba(255,255,255,0.65)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -38); ctx.lineTo(-6, -4); ctx.lineTo(22, 20);
        ctx.moveTo(25, -18); ctx.lineTo(-6, -4); ctx.lineTo(-22, 20);
        ctx.stroke();

        // Crisp 1.0s thaw countdown bar cleanly below ice crystal
        const bw = 54, by = 38;
        ctx.fillStyle = "rgba(6, 14, 26, 0.88)";
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.roundRect(-bw * 0.5, by, bw, 8, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#38f2ff";
        ctx.beginPath(); ctx.roundRect(-bw * 0.5 + 1.5, by + 1.5, (bw - 3) * prog, 5, 3); ctx.fill();
      }
    } else if (!isBloom) {
      // Shivering frost breath aura around hero below 35% body temp
      const pulse = 0.4 + Math.sin(t * 9) * 0.2;
      ctx.strokeStyle = `rgba(125, 211, 252, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, (p.r || 18) + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;

    g.events.on("start", () => {
      this.state = createBodyTempState(BODY_TEMP_MAX);
      this._forceColdZone = false;
      this._syncPlayerAndHud();
    });
    g.events.on("title", () => {
      this.state = createBodyTempState(BODY_TEMP_MAX);
      this._forceColdZone = false;
      this._syncPlayerAndHud();
    });

    // Attacking and killing enemies actively warm body temperature back up!
    g.events.on("hit", ev => {
      if (this.state.frozen) return;
      warmBodyTemp(this.state, ev?.isCrit ? BODY_TEMP_CRIT_WARM : BODY_TEMP_HIT_WARM, "hit");
      this._syncPlayerAndHud();
    });
    g.events.on("kill", ev => {
      if (this.state.frozen) return;
      const amt = ev?.enemy?.isBoss || ev?.enemy?.elite ? BODY_TEMP_BOSS_KILL_WARM : BODY_TEMP_KILL_WARM;
      warmBodyTemp(this.state, amt, "kill");
      this._syncPlayerAndHud();
    });

    // External frost gas / cryo attack event hook
    g.events.on("player:frost_hit", ev => {
      this.chill(ev?.amount ?? 22, ev?.reason || "frost_gas");
    });

    g.events.on("step", ({ realDt = 1 / 60 } = {}) => {
      if (g.mode !== "playing" || !g.player) return;
      const p = g.player;
      if (g.world?.down > 0) {
        if (this.state.frozen || this.state.temp < BODY_TEMP_MAX) {
          this.state = createBodyTempState(BODY_TEMP_MAX);
          this._syncPlayerAndHud();
        }
        return;
      }
      const wasCold = !!this.state.inColdZone;
      const env = this._detectEnvironment();
      p.inCold = !!(env.cold || env.inColdZone);
      p.tempDrains = !env.safe;
      if (env.inColdZone) this._explainOnce(p);
      // Leaving a cold zone immediately clears lingering cold-zone tutorial toast
      if (wasCold && !env.inColdZone && typeof document !== "undefined") {
        document.querySelectorAll("#toast-stack .toast-item").forEach(el => {
          if (el.querySelector("strong")?.textContent?.includes("这里很冷")) el.remove();
        });
      }
      env.coldDrainMult = p.breathTempDrainMult || 1.0;
      env.breathHolding = !!p.breathHolding && !env.safe;
      const sinceChill = g.time - (this._chilledAt ?? -Infinity);
      env.stillChilled = !!env.safe && sinceChill >= 0 && sinceChill < BODY_TEMP_CHILL_HOLD;
      const ev = stepBodyTemp(this.state, realDt, env);
      if (ev.froze) this._onFreezeStart(p);
      else if (ev.thawed) this._onThaw(p);

      // Hold player locked inside ice crystal while frozen for 1.0s!
      if (this.state.frozen) {
        p.x = this.state.frozenX;
        p.y = this.state.frozenY;
        p.vx = 0; p.vy = 0;
        p.dashTimer = 0;
        p.slashCd = Math.max(p.slashCd || 0, 0.08);
      }
      this._syncPlayerAndHud();
    });

    g.events.on("draw", ({ ctx, isBloom }) => {
      this._drawFrozenIceBlock(ctx, !!isBloom);
    });
  }

  getDiagnostics() {
    return { ...this.state, forceColdZone: this._forceColdZone };
  }
}
