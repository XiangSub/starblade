// V0270 王朝通关奖励：通关熔铸王朝挑战（战役通关 / 守炉 15 波 / 角斗 10 场 / 铁匠 12 步）后解锁暴君面具、熔岩涂装、熔炉版标题画面。
import { iconSvg } from "./icons.js";
import { skinStore } from "./skins.js";

export const DYNASTY_CLEAR_SAVE_KEY = "starblade_dynasty_clear_rewards_v1";

// Custom vector emblems (zero Emoji)
export const TYRANT_MASK_SVG = `<svg class="ic" viewBox="0 0 32 32" fill="none" aria-hidden="true">
  <path d="M5 7C4 12 6 16 9 18L11 26L16 29L21 26L23 18C26 16 28 12 27 7C25 10 22 11 19 10L16 7L13 10C10 11 7 10 5 7Z" fill="rgba(255,107,53,.22)" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>
  <path d="M11 16L14.5 17.6L11.5 19.2Z" fill="#ffd166"/>
  <path d="M21 16L17.5 17.6L20.5 19.2Z" fill="#ffd166"/>
  <path d="M16 11V24" stroke="#ffd166" stroke-width="1.4" stroke-linecap="round" opacity=".85"/>
  <path d="M12.5 23.2H19.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
</svg>`;

export const LAVA_COAT_SVG = `<svg class="ic" viewBox="0 0 32 32" fill="none" aria-hidden="true">
  <polygon points="16,3 27,9.5 27,22.5 16,29 5,22.5 5,9.5" fill="rgba(244,63,94,.2)" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>
  <path d="M16 5L13 13L19 16L14 26" stroke="#ffd166" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M8 12L13 13M24 12L19 16M23 22L16.5 20.5" stroke="#ff6b35" stroke-width="1.4" stroke-linecap="round"/>
</svg>`;

export const FURNACE_TITLE_SVG = `<svg class="ic" viewBox="0 0 32 32" fill="none" aria-hidden="true">
  <rect x="4" y="6" width="24" height="20" rx="3" fill="rgba(255,159,28,.16)" stroke="currentColor" stroke-width="1.9"/>
  <path d="M4 21H28" stroke="#ff6b35" stroke-width="1.6"/>
  <path d="M10 21V13L16 9L22 13V21" stroke="#ffd166" stroke-width="1.7" stroke-linejoin="round"/>
  <path d="M14 21V16.5C14 15.2 18 15.2 18 16.5V21" fill="#ff6b35"/>
</svg>`;

export const DYNASTY_REWARDS = Object.freeze([
  {
    id: "tyrantMask",
    name: "暴君面具 · 熔炉铁面",
    en: "MASK · FURNACE TYRANT VISOR",
    color: "#ffd166",
    svg: TYRANT_MASK_SVG,
    desc: "为出战主角佩戴锻铁双角暴君面具与熔金目裂光效，标题名牌同步加冕「熔炉暴君」徽印与赤金头像环。",
  },
  {
    id: "lavaCoat",
    name: "熔岩涂装 · 炽熔黑曜甲",
    en: "COAT · MOLTEN OBSIDIAN ARMOR",
    color: "#ff5a36",
    svg: LAVA_COAT_SVG,
    desc: "解锁赤炎涂装并在实战中为机体覆上六片黑曜熔壳与流淌岩浆裂隙，奔跑冲刺拖曳炽热熔滴火星尾迹。",
  },
  {
    id: "furnaceTitle",
    name: "熔炉版标题画面",
    en: "TITLE SCREEN · FORGE DYNASTY",
    color: "#ff9f1c",
    svg: FURNACE_TITLE_SVG,
    desc: "将标题画面切换为地心熔炉版：双侧巨型铁砧塔剪影、底部炽熔岩浆河、漫天升腾炉灰火星与铸铁金边标题卡。",
  },
]);
export const DYNASTY_REWARD_IDS = Object.freeze(DYNASTY_REWARDS.map(r => r.id));
export const DYNASTY_REWARD_BY_ID = Object.freeze(Object.fromEntries(DYNASTY_REWARDS.map(r => [r.id, r])));

export function createDynastyClearData(raw) {
  const out = {
    unlocked: false,
    unlockedAt: 0,
    source: "",
    tyrantMask: { unlocked: false, equipped: true },
    lavaCoat: { unlocked: false, equipped: true },
    furnaceTitle: { unlocked: false, equipped: true },
    updatedAt: 0,
  };
  if (!raw || typeof raw !== "object") return out;
  out.unlocked = !!raw.unlocked;
  out.unlockedAt = Number(raw.unlockedAt) || 0;
  out.source = String(raw.source || "").slice(0, 60);
  for (const id of DYNASTY_REWARD_IDS) {
    const r = raw[id];
    if (r && typeof r === "object") {
      out[id] = {
        unlocked: out.unlocked ? (r.unlocked !== false) : !!r.unlocked,
        equipped: out.unlocked ? (r.equipped !== false) : !!r.equipped,
      };
    } else if (out.unlocked) {
      out[id] = { unlocked: true, equipped: true };
    }
  }
  out.updatedAt = Number(raw.updatedAt) || 0;
  return out;
}

export function unlockDynastyClearRewards(data, opts = {}) {
  if (!data || typeof data !== "object") return { ok: false };
  const first = !data.unlocked;
  const now = Number(opts.time) || Date.now();
  if (first) {
    data.unlocked = true;
    data.unlockedAt = now;
    data.source = String(opts.source || "dynasty_victory").slice(0, 60);
    for (const id of DYNASTY_REWARD_IDS) data[id] = { unlocked: true, equipped: true };
  } else {
    for (const id of DYNASTY_REWARD_IDS) {
      data[id] ||= { unlocked: true, equipped: true };
      data[id].unlocked = true;
    }
  }
  data.updatedAt = now;
  return { ok: true, firstTime: first, unlocked: true };
}

export function toggleDynastyClearReward(data, id) {
  if (!data?.unlocked || !DYNASTY_REWARD_BY_ID[id] || !data[id]?.unlocked) return { ok: false, reason: "locked" };
  data[id].equipped = !data[id].equipped;
  data.updatedAt = Date.now();
  return { ok: true, id, equipped: data[id].equipped };
}

export function isDynastyRewardEquipped(data, id) {
  return !!(data?.unlocked && data[id]?.unlocked && data[id]?.equipped);
}

export class DynastyClearStore {
  constructor() {
    this.data = this._load();
  }
  _load() {
    try { return createDynastyClearData(JSON.parse(localStorage.getItem(DYNASTY_CLEAR_SAVE_KEY) || "null")); }
    catch { return createDynastyClearData(null); }
  }
  save() {
    try { localStorage.setItem(DYNASTY_CLEAR_SAVE_KEY, JSON.stringify(this.data)); } catch {}
  }
  unlock(opts) {
    const res = unlockDynastyClearRewards(this.data, opts);
    if (res.ok) this.save();
    return res;
  }
  toggle(id) {
    const res = toggleDynastyClearReward(this.data, id);
    if (res.ok) this.save();
    return res;
  }
}
export const dynastyClearStore = new DynastyClearStore();

// Live combat canvas renderer for Tyrant Mask + Molten Obsidian Lava Coating
export function drawDynastyCombatCosmetics(ctx, game, isBloom = false, data = dynastyClearStore.data) {
  const p = game?.player;
  if (!ctx || !p || !data?.unlocked) return;
  const hasMask = isDynastyRewardEquipped(data, "tyrantMask");
  const hasLava = isDynastyRewardEquipped(data, "lavaCoat");
  if (!hasMask && !hasLava) return;

  const t = Number(game.time) || 0;
  ctx.save();

  // 1) 熔岩涂装 · 炽熔黑曜甲（岩浆滴落尾迹 + 六片黑曜熔壳裂隙光环）
  if (hasLava) {
    if (!isBloom) {
      if (!Array.isArray(p._dynastyLavaTrail)) p._dynastyLavaTrail = [];
      const last = p._dynastyLavaTrail[p._dynastyLavaTrail.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 5) {
        p._dynastyLavaTrail.push({ x: p.x, y: p.y, t });
        if (p._dynastyLavaTrail.length > 18) p._dynastyLavaTrail.shift();
      }
    }
    const trail = p._dynastyLavaTrail || [];
    if (trail.length >= 2) {
      ctx.save();
      ctx.lineCap = "round";
      for (let i = 1; i < trail.length; i++) {
        const frac = i / trail.length;
        ctx.strokeStyle = frac > 0.65 ? "#ffd166" : frac > 0.3 ? "#ff5a36" : "#b91c1c";
        ctx.globalAlpha = frac * (isBloom ? 0.56 : 0.72);
        ctx.lineWidth = (isBloom ? 14 : 7.5) * frac;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y + 8);
        ctx.lineTo(trail[i].x, trail[i].y + 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    const pulse = 0.8 + Math.sin(t * 7.2) * 0.2;
    const gRad = isBloom ? 56 : 46;
    const lavaGlow = ctx.createRadialGradient(0, 2, 12, 0, 2, gRad);
    lavaGlow.addColorStop(0, "rgba(255, 209, 102, 0)");
    lavaGlow.addColorStop(0.55, `rgba(255, 90, 54, ${(isBloom ? 0.42 : 0.26) * pulse})`);
    lavaGlow.addColorStop(0.84, `rgba(220, 38, 38, ${(isBloom ? 0.26 : 0.16) * pulse})`);
    lavaGlow.addColorStop(1, "rgba(220, 38, 38, 0)");
    ctx.fillStyle = lavaGlow;
    ctx.beginPath();
    ctx.arc(0, 2, gRad, 0, Math.PI * 2);
    ctx.fill();

    // 6 volcanic obsidian armor shards with incandescent magma fissures
    for (let k = 0; k < 6; k++) {
      const a0 = t * 1.15 + (k * Math.PI) / 3;
      const a1 = a0 + 0.36;
      const rIn = 31;
      const rOut = 39 + Math.sin(t * 6 + k) * 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, rOut, a0, a1);
      ctx.arc(0, 0, rIn, a1, a0, true);
      ctx.closePath();
      if (!isBloom) {
        ctx.fillStyle = "rgba(22, 16, 20, 0.92)";
        ctx.fill();
      }
      ctx.strokeStyle = k % 2 === 0 ? "#ffd166" : "#ff5a36";
      ctx.lineWidth = isBloom ? 4.2 : 1.9;
      ctx.globalAlpha = (isBloom ? 0.84 : 0.96) * pulse;
      ctx.stroke();

      // Magma fissure spark at plate gap
      const fx = Math.cos(a1 + 0.08) * 35;
      const fy = Math.sin(a1 + 0.08) * 35;
      ctx.fillStyle = "#fff3b0";
      ctx.beginPath();
      ctx.arc(fx, fy, isBloom ? 4.4 : 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2) 暴君面具 · 熔炉铁面（主角头顶双角锻铁暴君面甲 + 炽金怒目裂纹 + 悬空冠冕光环）
  if (hasMask) {
    ctx.save();
    ctx.translate(p.x, p.y - 24);
    const breath = Math.sin(t * 5.2) * 1.4;
    ctx.translate(0, breath);

    // Fiery tyrant aura behind mask
    const mg = ctx.createRadialGradient(0, -2, 3, 0, -2, isBloom ? 34 : 24);
    mg.addColorStop(0, "rgba(255, 224, 130, 0.82)");
    mg.addColorStop(0.55, "rgba(255, 90, 54, 0.38)");
    mg.addColorStop(1, "rgba(255, 90, 54, 0)");
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, -2, isBloom ? 34 : 24, 0, Math.PI * 2);
    ctx.fill();

    // Twin sweeping obsidian-steel tyrant horns
    ctx.lineJoin = "round";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 9, -4);
      ctx.quadraticCurveTo(side * 20, -10, side * 24, -22);
      ctx.quadraticCurveTo(side * 15, -15, side * 12, -1);
      ctx.closePath();
      ctx.fillStyle = isBloom ? "#ff9f1c" : "#1f1b24";
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = isBloom ? 3.2 : 1.8;
      ctx.fill();
      ctx.stroke();
    }

    // Forged iron faceplate + crown brow ridge
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(0, -12);
    ctx.lineTo(12, -5);
    ctx.lineTo(10, 6);
    ctx.lineTo(0, 12);
    ctx.lineTo(-10, 6);
    ctx.closePath();
    ctx.fillStyle = isBloom ? "rgba(255, 110, 48, 0.52)" : "#17141d";
    ctx.strokeStyle = "#ff9f1c";
    ctx.lineWidth = isBloom ? 3.4 : 2;
    ctx.fill();
    ctx.stroke();

    // Glowing molten gold tyrant eyes + vertical nose furnace slit
    ctx.fillStyle = "#fff5b8";
    ctx.beginPath();
    ctx.moveTo(-8, -2); ctx.lineTo(-2.5, 0.5); ctx.lineTo(-7, 2.2); ctx.closePath();
    ctx.moveTo(8, -2); ctx.lineTo(2.5, 0.5); ctx.lineTo(7, 2.2); ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#ff5a36";
    ctx.lineWidth = isBloom ? 3.0 : 1.7;
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(0, 8);
    ctx.stroke();

    ctx.restore();
  }

  ctx.restore();
}

const DYNASTY_CLEAR_CSS = `
.title-overlay.furnace-title-theme{
  background:
    radial-gradient(ellipse at 50% 106%,rgba(255,90,40,.46),rgba(190,42,18,.22) 40%,transparent 68%),
    radial-gradient(ellipse at 16% 18%,rgba(255,168,54,.22),transparent 46%),
    radial-gradient(ellipse at 86% 16%,rgba(244,63,94,.2),transparent 44%),
    linear-gradient(175deg,rgba(16,12,18,.84),rgba(24,11,10,.9) 56%,rgba(14,5,4,.96))!important;
}
.title-overlay.furnace-title-theme .title-card{
  position:relative!important;
  z-index:2!important;
  border-color:rgba(255,159,28,.68)!important;
  box-shadow:0 28px 90px rgba(0,0,0,.78),0 0 48px rgba(255,90,54,.26),inset 0 0 0 1px rgba(255,209,102,.18)!important;
  background:linear-gradient(165deg,rgba(26,15,13,.94),rgba(12,8,10,.96))!important;
}
.title-overlay.furnace-title-theme > *:not(#furnace-title-scene){position:relative;z-index:2;}
.title-overlay.furnace-title-theme .title-kicker{color:#ffd166!important;text-shadow:0 0 14px rgba(255,159,28,.55);}
.title-overlay.furnace-title-theme .game-title{color:#fff6e5!important;text-shadow:0 0 24px rgba(255,90,54,.65),0 0 8px rgba(255,209,102,.45);}
.title-overlay.furnace-title-theme .game-title span{color:#ff9f1c!important;}
.title-overlay.furnace-title-theme .game-tagline{color:#ffd8b0!important;}
.title-overlay.furnace-title-theme .btn-hero{background:linear-gradient(120deg,#d9381e,#ff9f1c)!important;border-color:#ffd166!important;color:#1a0905!important;box-shadow:0 0 26px rgba(255,112,52,.42)!important;}

#furnace-title-scene{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0;display:none;}
.title-overlay.furnace-title-theme #furnace-title-scene{display:block;}
#furnace-title-scene .fn-hearth{position:absolute;left:-10%;right:-10%;bottom:-8%;height:44%;background:radial-gradient(ellipse at 50% 95%,rgba(255,176,62,.48),rgba(255,68,22,.3) 44%,transparent 76%);filter:blur(26px);animation:fnHearth 5.2s ease-in-out infinite alternate;}
#furnace-title-scene .fn-spire{position:absolute;bottom:0;width:23%;height:76%;background:linear-gradient(180deg,rgba(32,20,18,.88),rgba(12,6,6,.97));opacity:.92;}
#furnace-title-scene .fn-spire.left{left:-1%;clip-path:polygon(0 100%,0 8%,28% 8%,38% 22%,58% 22%,64% 36%,40% 50%,48% 100%);box-shadow:inset -2px 0 14px rgba(255,130,52,.25);}
#furnace-title-scene .fn-spire.right{right:-1%;clip-path:polygon(100% 100%,100% 6%,72% 6%,60% 20%,42% 20%,36% 34%,58% 48%,50% 100%);box-shadow:inset 2px 0 14px rgba(255,130,52,.25);}
#furnace-title-scene .fn-lava-river{position:absolute;left:-4%;right:-4%;bottom:0;height:14%;background:radial-gradient(ellipse at 22% 80%,rgba(255,214,102,.42),transparent 48%),radial-gradient(ellipse at 76% 74%,rgba(255,152,48,.46),transparent 52%),linear-gradient(180deg,transparent 0%,rgba(255,86,28,.28) 38%,rgba(194,38,14,.74) 76%,rgba(116,18,8,.92) 100%);filter:blur(2px);}
#furnace-title-scene .fn-embers{position:absolute;inset:0;width:100%;height:100%;opacity:.88;animation:fnEmberFloat 7.5s ease-in-out infinite alternate;}
@keyframes fnHearth{from{opacity:.74;transform:scaleY(.96);}to{opacity:1;transform:scaleY(1.06);}}
@keyframes fnEmberFloat{from{transform:translateY(8px);}to{transform:translateY(-14px);}}

#title-dynasty-mask-badge{display:none;margin-top:4px;padding:3px 9px;border-radius:999px;border:1px solid rgba(255,209,102,.65);background:linear-gradient(120deg,rgba(255,90,54,.24),rgba(255,209,102,.16));color:#fff4c8;font-size:10.5px;font-weight:900;letter-spacing:.45px;box-shadow:0 0 14px rgba(255,140,66,.26);width:fit-content;}
#title-dynasty-mask-badge .ic{width:14px;height:14px;color:#ffd166;}
.title-overlay.dynasty-has-mask #title-dynasty-mask-badge{display:inline-flex;align-items:center;gap:5px;}
body.tyrant-mask-active #hero-avatar-frame{border-color:#ffd166!important;box-shadow:0 0 16px rgba(255,140,66,.65)!important;}

#title-dynasty-lava-badge{display:none;margin-top:6px;align-items:center;gap:8px;padding:5px 9px;border-radius:11px;border:1px solid rgba(255,90,54,.58);background:linear-gradient(135deg,rgba(255,90,54,.2),rgba(24,10,10,.88));width:fit-content;max-width:100%;}
#title-dynasty-lava-badge .ic{width:22px;height:22px;color:#ff6b35;flex:0 0 22px;}
#title-dynasty-lava-badge b{display:block;font-size:11px;color:#ffe6c4;font-weight:900;}
#title-dynasty-lava-badge small{display:block;font-size:9px;color:#f7b48b;}
body.lava-coat-active #title-dynasty-lava-badge{display:flex;}
body.lava-coat-active #title-hero-badge{border-color:rgba(255,107,53,.7)!important;box-shadow:0 0 0 1px rgba(255,209,102,.2),0 0 24px rgba(255,90,54,.28);}

#dynasty-reward-overlay{position:fixed;inset:0;z-index:105;background:rgba(8,4,6,.88);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:14px;}
#dynasty-reward-overlay.hidden{display:none!important;}
.dcr-modal{width:min(1000px,96vw);max-height:94vh;display:flex;flex-direction:column;gap:10px;padding:15px 18px;border-radius:18px;background:radial-gradient(circle at 50% 0%,rgba(124,38,18,.58),rgba(18,12,14,.98) 46%,rgba(10,7,9,.99));border:1px solid rgba(255,159,28,.54);box-shadow:0 24px 90px rgba(0,0,0,.74),inset 0 0 0 1px rgba(255,209,102,.06);color:#fff4e6;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;overflow:hidden;}
.dcr-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;}
.dcr-kicker{font:900 10px/1.2 ui-monospace,Menlo,monospace;letter-spacing:1.8px;color:#ffd166;}
.dcr-title{margin:2px 0 0;font-size:21px;font-weight:900;color:#fff7e8;}
.dcr-head-right{display:flex;align-items:center;gap:8px;margin-left:auto;flex-wrap:wrap;}
.dcr-stat{display:flex;align-items:center;gap:6px;padding:6px 11px;border-radius:10px;background:rgba(255,159,28,.12);border:1px solid rgba(255,159,28,.38);font-size:11px;color:#ffe2b5;}
.dcr-stat b{font:900 13px/1 ui-monospace,Menlo,monospace;color:#fff;}
.dcr-x{width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#ffe8cc;font-size:18px;line-height:1;cursor:pointer;}
.dcr-banner{padding:9px 12px;border-radius:11px;border:1px solid rgba(255,159,28,.3);background:rgba(24,12,10,.8);font-size:11.5px;line-height:1.55;color:#ffdcb8;}
.dcr-banner.unlocked{border-color:rgba(255,209,102,.56);background:rgba(255,159,28,.11);color:#fff4d0;}
.dcr-banner.locked{border-color:rgba(255,255,255,.16);color:#c2b0a4;}
.dcr-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}
.dcr-card{padding:12px 13px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:rgba(20,12,14,.86);display:flex;flex-direction:column;gap:8px;min-width:0;}
.dcr-card.unlocked{border-color:color-mix(in srgb,var(--rc,#ff9f1c) 54%,transparent);background:linear-gradient(155deg,color-mix(in srgb,var(--rc,#ff9f1c) 14%,rgba(24,14,14,.92)),rgba(12,8,10,.95));}
.dcr-card.equipped{box-shadow:inset 0 0 26px color-mix(in srgb,var(--rc,#ff9f1c) 14%,transparent);}
.dcr-card-head{display:flex;gap:10px;align-items:center;}
.dcr-ic{width:40px;height:40px;flex:0 0 40px;border-radius:11px;display:flex;align-items:center;justify-content:center;border:1px solid color-mix(in srgb,var(--rc,#ff9f1c) 55%,transparent);color:var(--rc,#ff9f1c);background:color-mix(in srgb,var(--rc,#ff9f1c) 13%,rgba(20,12,14,.9));}
.dcr-card:not(.unlocked) .dcr-ic{border-style:solid;border-color:rgba(148,163,184,.28);color:#94a3b8;background:#131c2e;}
.dcr-ic .ic{width:24px;height:24px;}
.dcr-name{font-size:13.5px;font-weight:900;line-height:1.25;color:#fff7eb;}
.dcr-desc{font-size:11px;line-height:1.58;color:#d6bfb0;flex:1;}
.dcr-status{font-size:10px;font-weight:900;color:#a89b94;}
.dcr-card.unlocked .dcr-status{color:#86efac;}
.dcr-btn{padding:7px 10px;border-radius:8px;border:1px solid rgba(255,159,28,.48);background:rgba(255,159,28,.16);color:#fff4dc;font-size:11px;font-weight:900;cursor:pointer;}
.dcr-btn:hover:not(:disabled){border-color:#ffd166;background:rgba(255,159,28,.28);}
.dcr-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.28);color:#94a3b8;}
.dcr-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:10.5px;color:#bfa698;}
.dcr-foot small{margin-right:auto;}
.dcr-act{padding:7px 13px;border-radius:9px;border:1px solid rgba(255,159,28,.45);background:rgba(255,159,28,.14);color:#fff2d6;font-size:11px;font-weight:900;cursor:pointer;}
.dcr-act.primary{border-color:rgba(255,209,102,.65);background:linear-gradient(120deg,rgba(217,56,30,.36),rgba(255,159,28,.3));color:#fff8e0;}
.dcr-act:disabled{opacity:1;cursor:not-allowed;background:#172033;border-color:rgba(148,163,184,.28);color:#94a3b8;}
`;

export class DynastyClearRewardsMode {
  constructor(game) {
    this.game = game;
    this.store = dynastyClearStore;
    this.overlay = null;
    this._from = "foundry";
    this._titleOriginals = null;
    this._injectStyles();
    this._mountDom();
    this._bind();
    this._hookEvents();
    this.applyTitleRewards();
    if (typeof window !== "undefined") window.__STARBLADE_DYNASTY_REWARDS__ = this;
  }
  _injectStyles() {
    if (document.getElementById("dynasty-reward-style")) return;
    const st = document.createElement("style");
    st.id = "dynasty-reward-style";
    st.textContent = DYNASTY_CLEAR_CSS;
    document.head.appendChild(st);
  }
  _mountDom() {
    if (document.getElementById("dynasty-reward-overlay")) {
      this.overlay = document.getElementById("dynasty-reward-overlay");
      return;
    }
    const el = document.createElement("div");
    el.id = "dynasty-reward-overlay";
    el.className = "overlay hidden";
    el.innerHTML = `
      <div class="dcr-modal">
        <header class="dcr-head">
          <div>
            <div class="dcr-kicker">王朝通关奖励</div>
            <h2 class="dcr-title">熔铸王朝通关礼</h2>
          </div>
          <div class="dcr-head-right">
            <span class="dcr-stat">解锁状态 <b id="dyn-reward-state">未解锁</b></span>
            <button id="dyn-reward-close-x" class="dcr-x" type="button" title="返回">×</button>
          </div>
        </header>
        <div id="dyn-reward-banner" class="dcr-banner locked"></div>
        <div id="dyn-reward-cards" class="dcr-cards"></div>
        <div class="dcr-foot">
          <small>通关战役、守炉 15 波、角斗合约 10 场或完成铁匠 12 步任务线均可解锁三件永久奖励 · Esc 返回</small>
          <button id="dyn-preview-title" class="dcr-act primary" type="button">返回标题查看外观</button>
          <button id="dyn-reward-close-btn" class="dcr-act" type="button">返回工坊</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    this.overlay = el;
  }
  _bind() {
    this.overlay?.addEventListener("click", e => {
      const btn = e.target?.closest?.("[data-dyn-toggle]");
      if (btn && !btn.disabled) { this.toggle(btn.dataset.dynToggle); return; }
      if (e.target?.closest?.("#dyn-preview-title")) {
        this._from = "title";
        this.close();
        this.applyTitleRewards();
        return;
      }
      if (e.target?.closest?.("#dyn-reward-close-x") || e.target?.closest?.("#dyn-reward-close-btn")) {
        this.close();
        return;
      }
    });
    window.addEventListener("keydown", e => {
      if (!this.isOpen()) return;
      if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); }
    }, true);
  }
  _hookEvents() {
    const g = this.game;
    const tryUnlock = (src) => {
      const first = this.unlockNow(src);
      if (first) {
        g?.ui?.showToast?.("王朝通关奖励解锁！", "暴君面具 · 熔岩涂装 · 熔炉版标题画面", "#ff9f1c");
        g?.audio?.playSynergy?.();
      }
    };
    g?.events?.on?.("victory", () => tryUnlock("campaign_victory"));
    g?.events?.on?.("furnace:finish", ev => { if (ev?.victory) tryUnlock("furnace_defense_15"); });
    g?.events?.on?.("gladiator:finish", ev => { if (ev?.victory) tryUnlock("gladiator_10"); });
    window.addEventListener("starblade:blacksmith-quest-claim", e => {
      if (e.detail?.allCompleted) tryUnlock("blacksmith_quest_12");
    });
    g?.events?.on?.("title", () => this.applyTitleRewards());
    g?.events?.on?.("draw", ({ ctx, isBloom }) => {
      if (!ctx || !g.player) return;
      drawDynastyCombatCosmetics(ctx, g, !!isBloom, this.store.data);
    });
  }
  unlockNow(source = "dynasty_victory") {
    const res = this.store.unlock({ source });
    if (res.ok) {
      // Unlock abyssal_ember lava armor skin alongside the permanent volcanic coating
      try {
        if (skinStore?.data && !skinStore.data.unlocked.includes("abyssal_ember")) {
          skinStore.data.unlocked.push("abyssal_ember");
          skinStore.save?.();
        }
      } catch {}
      this.applyTitleRewards();
      if (this.isOpen()) this.render();
    }
    return res.firstTime;
  }
  toggle(id) {
    const res = this.store.toggle(id);
    if (res.ok) {
      this.game?.audio?.playUpgradePick?.();
      this.applyTitleRewards();
      this.render();
    }
    return res;
  }
  isOpen() { return !!this.overlay && !this.overlay.classList.contains("hidden"); }
  open(from = "foundry") {
    this._from = from;
    for (const id of ["title-overlay", "stronghold-overlay", "foundry-overlay", "mkt-overlay", "bsq-overlay", "legacy-overlay"]) {
      document.getElementById(id)?.classList.add("hidden");
    }
    this.overlay?.classList.remove("hidden");
    this.render();
    return this.store.data;
  }
  close() {
    this.overlay?.classList.add("hidden");
    if (this._from === "foundry" && window.__STARBLADE_FOUNDRY__) {
      window.__STARBLADE_FOUNDRY__.open();
    } else {
      document.getElementById("title-overlay")?.classList.remove("hidden");
      this.applyTitleRewards();
    }
  }
  _ensureTitleDom() {
    const title = document.getElementById("title-overlay");
    if (!title) return null;
    const card = title.querySelector(".title-card");
    if (!card) return null;
    if (!this._titleOriginals) {
      this._titleOriginals = {
        kicker: title.querySelector(".title-kicker")?.textContent || "雨夜屋顶 · 裂渊城",
        titleSub: title.querySelector(".game-title span")?.textContent || "STARBLADE · ABYSSAL OVERDRIVE",
      };
    }
    if (!document.getElementById("furnace-title-scene")) {
      const scene = document.createElement("div");
      scene.id = "furnace-title-scene";
      scene.innerHTML = `<div class="fn-hearth"></div><div class="fn-spire left"></div><div class="fn-spire right"></div><div class="fn-lava-river"></div><svg class="fn-embers" viewBox="0 0 1280 720" preserveAspectRatio="none" aria-hidden="true">
        <defs><filter id="fn-em-glow"><feGaussianBlur stdDeviation="2.2"/></filter></defs>
        <g filter="url(#fn-em-glow)" opacity=".9">
          <circle cx="96" cy="590" r="3.4" fill="#ffd166"/><circle cx="178" cy="462" r="2.2" fill="#ff7b3b"/><circle cx="234" cy="614" r="4.1" fill="#ffe699"/>
          <circle cx="142" cy="318" r="2.6" fill="#ff9f1c"/><circle cx="288" cy="542" r="2.1" fill="#ff5a36"/><circle cx="74" cy="214" r="1.9" fill="#ffd166"/>
          <circle cx="316" cy="260" r="2.5" fill="#ff9f1c"/><circle cx="195" cy="145" r="1.7" fill="#ffe2a8"/><circle cx="1040" cy="580" r="3.8" fill="#ffd166"/>
          <circle cx="1118" cy="436" r="2.4" fill="#ff6b35"/><circle cx="1186" cy="558" r="3.2" fill="#ffe699"/><circle cx="984" cy="492" r="2.0" fill="#ff9f1c"/>
          <circle cx="1152" cy="284" r="2.8" fill="#ffd166"/><circle cx="1028" cy="216" r="1.8" fill="#ff7b3b"/><circle cx="1214" cy="176" r="2.3" fill="#ff9f1c"/>
          <circle cx="428" cy="642" r="2.7" fill="#ffe699"/><circle cx="614" cy="662" r="3.1" fill="#ffd166"/><circle cx="842" cy="638" r="2.9" fill="#ff9f1c"/>
          <circle cx="512" cy="96" r="1.6" fill="#ffd166"/><circle cx="776" cy="112" r="1.8" fill="#ff8c42"/>
        </g>
        <g stroke-linecap="round" opacity=".68">
          <line x1="128" y1="628" x2="144" y2="574" stroke="#ffd166" stroke-width="1.8"/>
          <line x1="256" y1="496" x2="270" y2="454" stroke="#ff7b3b" stroke-width="1.4"/>
          <line x1="1076" y1="612" x2="1062" y2="560" stroke="#ffd166" stroke-width="1.9"/>
          <line x1="1164" y1="472" x2="1152" y2="432" stroke="#ff7b3b" stroke-width="1.4"/>
          <line x1="946" y1="650" x2="958" y2="614" stroke="#ffe699" stroke-width="1.5"/>
          <line x1="348" y1="648" x2="338" y2="612" stroke="#ff9f1c" stroke-width="1.5"/>
        </g>
      </svg>`;
      title.insertBefore(scene, card);
    }
    if (!document.getElementById("title-dynasty-mask-badge")) {
      const badge = document.createElement("div");
      badge.id = "title-dynasty-mask-badge";
      badge.innerHTML = `${TYRANT_MASK_SVG}<span>暴君面具 · 熔炉王朝霸主</span>`;
      title.querySelector(".title-kicker")?.insertAdjacentElement("afterend", badge);
    }
    if (!document.getElementById("title-dynasty-lava-badge")) {
      const lava = document.createElement("div");
      lava.id = "title-dynasty-lava-badge";
      lava.innerHTML = `${LAVA_COAT_SVG}<div><b>熔岩涂装 · 炽熔黑曜装甲</b><small>熔铸王朝限定实战涂装</small></div>`;
      title.querySelector(".title-hero-badge")?.insertAdjacentElement("afterend", lava);
    }
    return title;
  }
  applyTitleRewards() {
    const d = this.store.data;
    const title = document.getElementById("title-overlay");
    if (!d.unlocked) {
      title?.classList.remove("furnace-title-theme", "dynasty-has-mask");
      document.body.classList.remove("tyrant-mask-active", "lava-coat-active", "furnace-theme-active");
      return;
    }
    const mounted = this._ensureTitleDom();
    if (!mounted) return;
    const themeOn = isDynastyRewardEquipped(d, "furnaceTitle");
    const maskOn = isDynastyRewardEquipped(d, "tyrantMask");
    const lavaOn = isDynastyRewardEquipped(d, "lavaCoat");

    if (themeOn) {
      mounted.classList.remove("ice-title-theme");
      const iceScene = document.getElementById("ice-title-scene");
      if (iceScene) iceScene.style.display = "none";
    }
    mounted.classList.toggle("furnace-title-theme", themeOn);
    mounted.classList.toggle("dynasty-has-mask", maskOn);
    document.body.classList.toggle("tyrant-mask-active", maskOn);
    document.body.classList.toggle("lava-coat-active", lavaOn);
    document.body.classList.toggle("furnace-theme-active", themeOn);

    const scene = document.getElementById("furnace-title-scene");
    if (scene) scene.style.display = themeOn ? "block" : "none";
    const maskBadge = document.getElementById("title-dynasty-mask-badge");
    if (maskBadge) maskBadge.style.display = maskOn ? "inline-flex" : "none";
    const lavaBadge = document.getElementById("title-dynasty-lava-badge");
    if (lavaBadge) lavaBadge.style.display = lavaOn ? "flex" : "none";

    const kicker = mounted.querySelector(".title-kicker");
    const sub = mounted.querySelector(".game-title span");
    if (themeOn) {
      if (kicker) kicker.textContent = "地心熔炉 · 熔铸王朝";
      if (sub) sub.textContent = "STARBLADE · FORGE DYNASTY EDITION";
    } else if (!mounted.classList.contains("ice-title-theme")) {
      if (kicker && this._titleOriginals) kicker.textContent = this._titleOriginals.kicker;
      if (sub && this._titleOriginals) sub.textContent = this._titleOriginals.titleSub;
      window.__STARBLADE_ICE_REWARDS__?.applyTitleRewards?.();
    }
  }
  render() {
    if (!this.overlay) return;
    const $ = id => this.overlay.querySelector("#" + id);
    const d = this.store.data;
    $("dyn-reward-state").textContent = d.unlocked ? "已解锁 (3/3)" : "未解锁";
    const banner = $("dyn-reward-banner");
    banner.className = `dcr-banner ${d.unlocked ? "unlocked" : "locked"}`;
    banner.innerHTML = d.unlocked
      ? `<b>熔铸王朝通关达成：</b>三件限定通关奖励已全部解锁！可随时单独启用或停用；<strong>暴君面具</strong>与<strong>熔岩涂装</strong>将在实战中实时渲染于主角身周，<strong>熔炉版标题画面</strong>立即接管主界面背景。`
      : `<b>尚未解锁：</b>完成任意一项王朝终极试炼（战役最终通关 / 守炉模式 15 波 / 角斗合约 10 场全胜 / 铁匠 12 步任务线），即可永久解锁<strong>暴君面具</strong>、<strong>熔岩涂装</strong>与<strong>熔炉版标题画面</strong>。`;
    $("dyn-reward-cards").innerHTML = DYNASTY_REWARDS.map(r => {
      const unlocked = !!d[r.id]?.unlocked;
      const equipped = isDynastyRewardEquipped(d, r.id);
      return `<article class="dcr-card ${unlocked ? "unlocked" : ""} ${equipped ? "equipped" : ""}" data-dyn-reward="${r.id}" style="--rc:${r.color}">
        <div class="dcr-card-head">
          <span class="dcr-ic">${r.svg || iconSvg("nova")}</span>
          <div><div class="dcr-name">${r.name}</div></div>
        </div>
        <div class="dcr-desc">${r.desc}</div>
        <div class="dcr-status" data-dyn-status="${r.id}">${unlocked ? (equipped ? "已解锁 · 佩戴中" : "已解锁 · 已停用") : "未解锁 · 王朝通关限定"}</div>
        <button type="button" class="dcr-btn" data-dyn-toggle="${r.id}" ${unlocked ? "" : "disabled"}>${unlocked ? (equipped ? "停用" : "启用") : "尚未解锁"}</button>
      </article>`;
    }).join("");
    const prevBtn = $("dyn-preview-title");
    if (prevBtn) prevBtn.disabled = !d.unlocked;
  }
}
