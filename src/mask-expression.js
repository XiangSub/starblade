// V0290 面罩表情：主角面罩纹路随实战状态实时变化——平静/交锋/残血裂开（裂纹渗光+断续目闪）/狂热发亮（炽光眼尾+充能符纹）/裂面狂热，同步呈现在浪人面部与左上头像框。

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export const MASK_STATES = Object.freeze({
  calm:            { id: "calm",            label: "平静",     color: "#38f2ff", cracked: false, glowing: false, glowStrength: 0.25 },
  battle:          { id: "battle",          label: "交锋",     color: "#7dd3fc", cracked: false, glowing: false, glowStrength: 0.55 },
  frenzy:          { id: "frenzy",          label: "狂热发亮", color: "#ffd166", cracked: false, glowing: true,  glowStrength: 1.0  },
  cracked:         { id: "cracked",         label: "残血裂开", color: "#ff4d5a", cracked: true,  glowing: false, glowStrength: 0.72 },
  berserk_cracked: { id: "berserk_cracked", label: "裂面狂热", color: "#ff9f1c", cracked: true,  glowing: true,  glowStrength: 1.25 },
  parry:           { id: "parry",           label: "弹反闪目", color: "#fff2a8", cracked: false, glowing: true,  glowStrength: 1.15 },
});

export function resolveMaskExpression(game) {
  const p = game?.player;
  if (!p) return { ...MASK_STATES.calm, hpRatio: 1, combo: 0, energy: 0, crackDepth: 0 };
  const hp = Math.max(0, Number(p.hp) || 0);
  const maxHp = Math.max(1, Number(p.maxHp) || hp || 1);
  const hpRatio = clamp(hp / maxHp, 0, 1);
  const combo = Math.max(0, Number(game.combo) || 0);
  const energy = clamp(Number(p.energy) || 0, 0, 100);
  const parryActive = (Number(p.parryActive) || 0) > 0;
  const riposte = (Number(p.riposte) || 0) > 0;
  const bloodrush = (Number(p.chainsawState?.mastery?.bloodrushTimer) || 0) > 0;

  const isLowHp = hpRatio <= 0.35;
  const isFrenzy = combo >= 12 || energy >= 100 || riposte || bloodrush;
  const crackDepth = isLowHp ? +clamp((0.38 - hpRatio) / 0.35, 0.35, 1).toFixed(3) : 0;

  let base = MASK_STATES.calm;
  if (parryActive) base = MASK_STATES.parry;
  else if (isLowHp && isFrenzy) base = MASK_STATES.berserk_cracked;
  else if (isLowHp) base = MASK_STATES.cracked;
  else if (isFrenzy) base = MASK_STATES.frenzy;
  else if (combo >= 3) base = MASK_STATES.battle;

  return {
    ...base,
    hpRatio: +hpRatio.toFixed(3),
    combo,
    energy: Math.round(energy),
    crackDepth,
  };
}

const MASK_HUD_CSS = `
#hero-avatar-frame{position:relative;overflow:hidden;transition:border-color .18s,box-shadow .18s;}
#hero-avatar-frame.mask-cracked{border-color:#ff4d5a!important;box-shadow:0 0 16px rgba(255,77,90,.65),inset 0 0 12px rgba(255,77,90,.4)!important;}
#hero-avatar-frame.mask-frenzy{border-color:#ffd166!important;box-shadow:0 0 20px rgba(255,209,102,.85),inset 0 0 14px rgba(255,209,102,.48)!important;}
#hud-mask-expr-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;}
#hud-mask-pill{display:inline-flex;align-items:center;margin-left:8px;padding:1.5px 7px;border-radius:999px;font-size:10px;font-weight:900;letter-spacing:.3px;vertical-align:middle;border:1px solid rgba(255,209,102,.6);color:#fff5d6;background:rgba(16,20,34,.9);}
#hud-mask-pill.hidden{display:none!important;}
#hud-mask-pill.cracked{border-color:#ff4d5a;color:#ffd8dc;background:rgba(92,14,24,.94);box-shadow:0 0 12px rgba(255,77,90,.48);}
#hud-mask-pill.frenzy{border-color:#ffd166;color:#fff9d2;background:rgba(96,54,8,.94);box-shadow:0 0 14px rgba(255,209,102,.55);}
`;

function buildAvatarOverlaySvg(expr) {
  if (!expr) return "";
  if (expr.id === "calm" || expr.id === "battle") {
    return `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path d="M10 10H18M54 10H46M10 54H18M54 54H46" stroke="${expr.color}" stroke-width="1.6" opacity="${expr.id === "battle" ? "0.8" : "0.35"}"/>
    </svg>`;
  }
  const crackSvg = expr.cracked ? `
    <g stroke-linecap="round" stroke-linejoin="round">
      <path d="M44 4L36 17L42 25L28 38L34 48L22 60" stroke="#080406" stroke-width="4.2" opacity=".88"/>
      <path d="M44 4L36 17L42 25L28 38L34 48L22 60" stroke="#ff4d5a" stroke-width="2.1"/>
      <path d="M42 25L56 31M28 38L12 34M36 17L24 14" stroke="#ff9f1c" stroke-width="1.6"/>
      <circle cx="28" cy="38" r="2.6" fill="#fff2c2"/>
    </g>` : "";
  const frenzySvg = expr.glowing ? `
    <g>
      <rect x="2" y="2" width="60" height="60" rx="8" stroke="${expr.color}" stroke-width="2.6" opacity=".88"/>
      <path d="M10 26L26 22L16 30Z" fill="#fff6c8" opacity=".88"/>
      <path d="M54 26L38 22L48 30Z" fill="#fff6c8" opacity=".88"/>
      <path d="M18 52L32 45L46 52" stroke="${expr.color}" stroke-width="2.2" stroke-linecap="round" opacity=".9"/>
    </g>` : "";
  return `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">${frenzySvg}${crackSvg}</svg>`;
}

export class MaskExpressionMode {
  constructor(game) {
    this.game = game;
    this.current = resolveMaskExpression(null);
    this.drawCount = 0;
    this.stateChanges = 0;
    this._lastHudKey = "";
    this._injectStyles();
    this._mountHudDom();
    this._hookGame();
    if (typeof window !== "undefined") window.__STARBLADE_MASK_EXPR__ = this;
  }
  _injectStyles() {
    if (typeof document === "undefined" || document.getElementById("mask-expr-style")) return;
    const st = document.createElement("style");
    st.id = "mask-expr-style";
    st.textContent = MASK_HUD_CSS;
    document.head.appendChild(st);
  }
  _mountHudDom() {
    if (typeof document === "undefined") return;
    const frame = document.getElementById("hero-avatar-frame");
    if (frame && !document.getElementById("hud-mask-expr-svg")) {
      const box = document.createElement("div");
      box.id = "hud-mask-expr-svg";
      frame.appendChild(box);
    }
    const host = document.querySelector(".hud-hero-line") || document.querySelector(".hud-status-row");
    if (host && !document.getElementById("hud-mask-pill")) {
      const pill = document.createElement("span");
      pill.id = "hud-mask-pill";
      pill.className = "hidden";
      host.appendChild(pill);
    }
  }
  sync() {
    const next = resolveMaskExpression(this.game);
    if (next.id !== this.current.id) {
      this.stateChanges++;
      this.game?.events?.emit?.("player:mask_expression", next);
    }
    this.current = next;
    this._syncHudDom(next);
    return next;
  }
  _syncHudDom(expr) {
    if (typeof document === "undefined") return;
    const key = `${expr.id}:${expr.cracked ? 1 : 0}:${expr.glowing ? 1 : 0}`;
    if (key === this._lastHudKey) return;
    this._lastHudKey = key;

    const frame = document.getElementById("hero-avatar-frame");
    if (frame) {
      frame.classList.toggle("mask-cracked", !!expr.cracked);
      frame.classList.toggle("mask-frenzy", !!expr.glowing && !expr.cracked);
    }
    const svgHost = document.getElementById("hud-mask-expr-svg");
    if (svgHost) svgHost.innerHTML = buildAvatarOverlaySvg(expr);

    const pill = document.getElementById("hud-mask-pill");
    if (pill) {
      if (expr.id === "calm" || expr.id === "battle") {
        pill.className = "hidden";
      } else {
        const cls = expr.cracked ? "cracked" : "frenzy";
        pill.className = cls;
        pill.textContent = `面罩 · ${expr.label}`;
      }
    }
  }

  // Drawn directly inside src/world/ronin.js head() in exact face-local coordinates [-12..12, -8..10]!
  drawOnMask(g, isBloom = false) {
    const expr = this.current;
    if (!g || !expr) return false;
    const t = Number(this.game?.time) || 0;
    this.drawCount++;

    g.save();
    // 1. Calm / Battle subtle tactical cheek-rune chevron markings
    if (!isBloom && (expr.id === "calm" || expr.id === "battle")) {
      g.strokeStyle = expr.color;
      g.globalAlpha = expr.id === "battle" ? 0.72 : 0.34;
      g.lineWidth = 1.0;
      g.beginPath();
      g.moveTo(-4, 3.2); g.lineTo(-1, 4.6); g.lineTo(2, 3.4);
      g.stroke();
      g.restore();
      return true;
    }

    // 2. FRENZY / PARRY / BERSERK_CRACKED: Blazing illuminated mask runes + sweeping luminous visor flames!
    if (expr.glowing) {
      const pulse = 0.8 + Math.sin(t * 16) * 0.2;
      const col = expr.color;

      // Sweeping incandescent eye-trail energy flare streaming off visor
      g.strokeStyle = col;
      g.lineCap = "round";
      g.lineWidth = isBloom ? 4.4 : 2.2;
      g.globalAlpha = (isBloom ? 0.92 : 0.96) * pulse;
      g.beginPath();
      g.moveTo(1, 0);
      g.quadraticCurveTo(10, -3.5, 19 + Math.sin(t * 22) * 3, -7.5);
      g.moveTo(2, 1.5);
      g.quadraticCurveTo(9, 0.2, 15 + Math.cos(t * 19) * 2.2, -2.5);
      g.stroke();

      // Blazing white-gold visor eye core
      g.fillStyle = "#ffffff";
      g.globalAlpha = 0.96 * pulse;
      g.beginPath();
      g.ellipse(4.5, -0.5, isBloom ? 5.8 : 4.2, isBloom ? 2.4 : 1.5, -0.14, 0, Math.PI * 2);
      g.fill();

      // Illuminated geometric warrior cheek & jaw rune stripes glowing bright!
      g.strokeStyle = isBloom ? col : "#fff4b8";
      g.lineWidth = isBloom ? 2.6 : 1.4;
      g.globalAlpha = (isBloom ? 0.85 : 0.95) * pulse;
      g.beginPath();
      g.moveTo(-5, 2.5); g.lineTo(-1, 5.2); g.lineTo(4, 3.8);
      g.moveTo(-3, 5.8); g.lineTo(2, 8.2); g.lineTo(6.5, 6.2);
      g.stroke();
    }

    // 3. LOW-HP CRACKED / BERSERK_CRACKED: Shattered mask fracture lines bleeding crimson-orange light + flickering spark!
    if (expr.cracked) {
      const flicker = 0.65 + Math.sin(t * 26) * 0.35;
      const depth = expr.crackDepth || 0.8;

      // Deep dark jagged fracture gap splitting across mask plate & cheek
      if (!isBloom) {
        g.strokeStyle = "#080306";
        g.lineWidth = 2.6;
        g.lineCap = "round";
        g.lineJoin = "round";
        g.beginPath();
        g.moveTo(6, -4.5); g.lineTo(2.5, 0.2); g.lineTo(5.2, 3.8); g.lineTo(1.2, 8.8);
        g.moveTo(2.5, 0.2); g.lineTo(-4.5, 2.8);
        g.moveTo(5.2, 3.8); g.lineTo(9.5, 5.2);
        g.stroke();
      }

      // Incandescent crimson-orange light bleeding straight through the shattered mask cracks!
      g.strokeStyle = isBloom ? "#ff4d5a" : "#ff6b35";
      g.lineWidth = isBloom ? 3.4 : 1.5;
      g.globalAlpha = clamp(depth * flicker, 0.45, 1);
      g.beginPath();
      g.moveTo(6, -4.5); g.lineTo(2.5, 0.2); g.lineTo(5.2, 3.8); g.lineTo(1.2, 8.8);
      g.moveTo(2.5, 0.2); g.lineTo(-4.5, 2.8);
      g.moveTo(5.2, 3.8); g.lineTo(9.5, 5.2);
      g.stroke();

      // Tiny bright fracture spark node at central crack junction
      g.fillStyle = "#fff1c2";
      g.globalAlpha = flicker;
      g.beginPath();
      g.arc(2.5, 0.2, isBloom ? 3.2 : 1.5, 0, Math.PI * 2);
      g.fill();
    }

    g.restore();
    return true;
  }

  _hookGame() {
    const g = this.game;
    if (!g?.events?.on) return;
    g.events.on("step", () => this.sync());
    g.events.on("hurt", () => this.sync());
    g.events.on("hit", () => this.sync());
    g.events.on("parry", () => this.sync());
    g.events.on("start", () => this.sync());
    g.events.on("title", () => this.sync());
  }
  getDiagnostics() {
    return {
      current: { ...this.current },
      drawCount: this.drawCount,
      stateChanges: this.stateChanges,
    };
  }
}
