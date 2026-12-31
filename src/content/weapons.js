// Shared Weapon Mastery Hooks (V0013–V0017) — zero edits to game.js!
import { STEP, sharpen, shadowStep, drawStep, isOpen } from "./dagger-step.js";
import { WEAPON_ART } from "../world/hero-weapons.js";
import { pressHook, updateHook, rewardKill, drawSouls, hookStatus } from "./scythe-hook.js";
import { BRACE, pressBrace, updateBrace, braceStatus } from "./lance-brace.js";
import { pressRecall, updateRecall, recallStatus } from "./chakram-recall.js";
import { pressPunch, punchStatus } from "./gauntlet-punch.js";
function getPinState(p) {
  if (!p.shadowPin) p.shadowPin = { proj: null, pinned: null, timer: 0, lastWarp: null };
  return p.shadowPin;
}

function getScytheSoul(p) {
  if (!p.scytheSoul) p.scytheSoul = { stacks: 0, timer: 0, whirlWindow: false, whirlCount: 0, upgradedThisSwing: false };
  return p.scytheSoul;
}

function getLanceThrow(p) {
  if (!p.lanceThrow) {
    p.lanceThrow = {
      charge: 0, state: "held", x: 0, y: 0, vx: 0, vy: 0, angle: 0,
      stuckTimer: 0, hitSet: null, pierceHits: 0, kicksUsed: 0, pickedUp: false, autoReturned: false,
    };
  }
  return p.lanceThrow;
}

function getChakramState(p) {
  if (!p.chakramMastery) {
    p.chakramMastery = { extraRings: 0, catchEmpowered: false, pendingBoost: false, caughtCount: 0, lastDamageMult: 1 };
  }
  return p.chakramMastery;
}

function getGauntletFury(p) {
  if (!p.gauntletFury) {
    p.gauntletFury = { ki: 0, maxKi: 10, decayTimer: 0, waves: [], detonations: 0, inWaveDmg: false };
  }
  return p.gauntletFury;
}

function triggerGauntletBurst(game, p, gf) {
  gf.ki = 0;
  gf.detonations++;
  const aim = p.aimAngle;
  gf.waves.push({
    x: p.x + Math.cos(aim) * 34,
    y: p.y + Math.sin(aim) * 34,
    vx: Math.cos(aim) * 760,
    vy: Math.sin(aim) * 760,
    angle: aim,
    halfW: 78,
    life: 0.58,
    maxLife: 0.58,
    hitSet: new Set(),
    pushedCount: 0,
  });
  game.audio?.playBossRoar?.();
  game.audio?.playExecute?.();
  game.vfx?.addFlash?.("#fb923c", 0.34, 0.2);
  game.vfx?.addRing?.(p.x, p.y, 200, "#f5c451", 9, 0.36);
  game.vfx?.addShake?.(16, Math.cos(aim), Math.sin(aim));
  game.vfx?.spawnSparks?.(p.x, p.y, 28, "#f5c451", aim, 1.3, 180, 480);
  game.vfx?.addText?.(p.x, p.y - 54, "爆气裂星冲击波!!", "#f5c451", 24, -52, 0.92);
}

function launchRailgunLance(game, p, aim) {
  const lt = getLanceThrow(p);
  lt.charge = 0;
  lt.state = "flying";
  lt.x = p.x + Math.cos(aim) * 28;
  lt.y = p.y + Math.sin(aim) * 28;
  lt.vx = Math.cos(aim) * 1480;
  lt.vy = Math.sin(aim) * 1480;
  lt.angle = aim;
  lt.hitSet = new Set();
  lt.pierceHits = 0;
  lt.pickedUp = false;
  lt.autoReturned = false;
  game.audio?.playLaser?.();
  game.vfx?.addShake?.(10, Math.cos(aim), Math.sin(aim));
  game.vfx?.addRing?.(p.x, p.y, 96, "#38bdf8", 6, 0.24);
  game.vfx?.addText?.(p.x, p.y - 48, "星矛贯场投掷!!", "#38bdf8", 21, -46, 0.78);
}

function ensureWeaponMasteryHooks(game) {
  if (game.__WEAPON_MASTERY_HOOKS__ || !game.events?.on) return;
  game.__WEAPON_MASTERY_HOOKS__ = true;

  game.events.on("start", ({ player }) => {
    if (!player) return;
    player.shadowPin = { proj: null, pinned: null, timer: 0, lastWarp: null };
    player.scytheSoul = { stacks: 0, timer: 0, whirlWindow: false, whirlCount: 0, upgradedThisSwing: false };
    player.lanceThrow = {
      charge: 0, state: "held", x: 0, y: 0, vx: 0, vy: 0, angle: 0,
      stuckTimer: 0, hitSet: null, pierceHits: 0, kicksUsed: 0, pickedUp: false, autoReturned: false,
    };
    player.chakramMastery = { extraRings: 0, catchEmpowered: false, pendingBoost: false, caughtCount: 0, lastDamageMult: 1 };
    player.gauntletFury = { ki: 0, maxKi: 10, decayTimer: 0, waves: [], detonations: 0, inWaveDmg: false };
  });

  // 影钉只有双匕能用：换了兵器就收走，不然标记一直挂在敌人身上，还写着按左键瞬杀
  game.events.on("step", () => {
    const pin = game.player?.shadowPin;
    if (pin && game.weapon?.id !== "daggers") Object.assign(pin, { proj: null, pinned: null, timer: 0 });
  });

  // V0017: Gauntlets accumulate 1 Fist Ki per consecutive hit; right-click spends it (gauntlet-punch.js)
  game.events.on("hit", ({ isBarrelKill }) => {
    if (isBarrelKill || game.weapon?.id !== "gauntlets" || !game.player) return;
    const gf = getGauntletFury(game.player);
    if (gf.inWaveDmg) return; // never recursively feed Ki from the shockwave itself
    const before = gf.ki, p = game.player;
    gf.ki = Math.min(gf.maxKi, gf.ki + 1);
    gf.decayTimer = 5.0;
    if (gf.ki >= gf.maxKi && before < gf.maxKi) { // 攒满提醒一声，什么时候打由玩家定
      game.audio.playGuardReady();
      game.vfx.addRing(p.x, p.y, 74, "#f5c451", 5, 0.26);
    }
  });

  // V0016: Perfect Graze grants +1 Chakram Ring (up to 3 simultaneous rings on field!)
  game.events.on("dodge", ({ player }) => {
    if (!player || game.weapon?.id !== "chakram") return;
    const cm = getChakramState(player);
    if (cm.extraRings < 2) {
      cm.extraRings++;
      game.vfx?.addRing?.(player.x, player.y, 88, "#1ed760", 5, 0.28);
      game.vfx?.addText?.(player.x, player.y - 48, `相位增环! (${1 + cm.extraRings}/3)`, "#1ed760", 18, -42, 0.72);
    }
  });

  // [T] reserved weapon secondary key: instant charged Lance throw when holding Lance!
  if (typeof window !== "undefined" && !window.__SB_WEAPON_T_BOUND__) {
    window.__SB_WEAPON_T_BOUND__ = true;
    window.addEventListener("keydown", e => {
      if (e.code === "KeyT" && !e.repeat && game.mode === "playing" && game.weapon?.id === "lance") {
        const lt = getLanceThrow(game.player);
        if (lt.state === "held") launchRailgunLance(game, game.player, game.player.aimAngle);
      }
    });
  }

  game.events.on("kill", () => { if (game.weapon?.id === "scythe" && game.player) rewardKill(game); });

  // V0014: Track Scythe hits for Soul Siphon stacks & 8s decay refresh
  game.events.on("hit", ({ isBarrelKill }) => {
    if (isBarrelKill || game.weapon?.id !== "scythe" || !game.player) return;
    const soul = getScytheSoul(game.player);
    if (soul.stacks > 0) soul.timer = 8.0;
    if (soul.whirlWindow) {
      soul.whirlCount++;
      if (soul.whirlCount >= 3 && !soul.upgradedThisSwing) {
        soul.upgradedThisSwing = true;
        soul.timer = 8.0;
        if (soul.stacks < 3) {
          soul.stacks++;
          const p = game.player;
          game.audio?.playSynergy?.();
          game.vfx?.addRing?.(p.x, p.y, 120 + soul.stacks * 28, "#ff3b6b", 7, 0.34);
          game.vfx?.spawnSparks?.(p.x, p.y, 16, "#f5c451", null, Math.PI * 2, 120, 280);
          game.vfx?.addText?.(p.x, p.y - 52, `重镰吸魂 ${soul.stacks} 层!`, "#ff3b6b", 21, -48, 0.85);
        }
      }
    }
  });

  game.events.on("draw", ({ ctx, isBloom }) => {
    if (game.mode !== "playing") return;
    const p = game.player;
    if (!p) return;

    if (p.shadowStep?.trail) drawStep(ctx, p.shadowStep.trail, isBloom);
    if (game.weapon?.id === "scythe") drawSouls(ctx, p, isBloom);

    // V0013: Shadow Pin projectile & pinned enemy tether/mark
    const pin = p.shadowPin;
    if (pin?.proj) {
      const pr = pin.proj;
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(pr.angle);
      ctx.strokeStyle = "#c084fc";
      ctx.fillStyle = "#ffffff";
      ctx.lineWidth = isBloom ? 8 : 3;
      ctx.beginPath();
      ctx.moveTo(18, 0); ctx.lineTo(-12, -6); ctx.lineTo(-6, 0); ctx.lineTo(-12, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    if (pin?.pinned && pin.pinned.hp > 0 && pin.timer > 0) {
      const e = pin.pinned;
      ctx.save();
      // Violet shadow tether line from player to pinned target
      ctx.strokeStyle = isBloom ? "rgba(192,132,252,0.55)" : "rgba(192,132,252,0.38)";
      ctx.lineWidth = isBloom ? 4 : 1.8;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(e.x, e.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Spinning Shadow Pin cross-mark on target
      ctx.translate(e.x, e.y);
      ctx.rotate(game.time * 4.5);
      ctx.strokeStyle = "#c084fc";
      ctx.lineWidth = isBloom ? 6 : 2.6;
      const r = e.r + 12;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.moveTo(-r - 5, 0); ctx.lineTo(r + 5, 0);
      ctx.moveTo(0, -r - 5); ctx.lineTo(0, r + 5);
      ctx.stroke();
      if (!isBloom) game.prompts?.offer({ kind: "strike", text: "影钉 · 左键瞬杀", key: "shadow-pin", x: e.x, y: e.y - r - 22, color: "#e9d5ff" });
      ctx.restore();
    }

    // V0014: Scythe Soul Siphon orbiting crimson-gold orbs & blade expansion halo
    if (game.weapon?.id === "scythe" && p.scytheSoul?.stacks > 0) {
      const soul = p.scytheSoul;
      ctx.save();
      ctx.translate(p.x, p.y);
      const haloR = 32 + soul.stacks * 10;
      ctx.strokeStyle = soul.stacks === 3 ? "#f5c451" : "#ff3b6b";
      ctx.lineWidth = isBloom ? 6 : 2.2;
      ctx.globalAlpha = isBloom ? 0.65 : 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.max(0, soul.timer / 8.0) * Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      for (let k = 0; k < soul.stacks; k++) {
        const a = game.time * 3.8 + (k * Math.PI * 2) / soul.stacks;
        const ox = Math.cos(a) * haloR, oy = Math.sin(a) * haloR;
        ctx.fillStyle = soul.stacks === 3 ? "#f5c451" : "#ff3b6b";
        ctx.beginPath();
        ctx.arc(ox, oy, isBloom ? 8 : 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // V0015: Railgun Lance throw charge bar + flying/stuck/returning spear visuals!
    const lt = p.lanceThrow;
    if (lt) {
      if (lt.state === "held" && game.weapon?.id === "lance" && lt.charge > 0.12 && !isBloom) {
        const prog = Math.min(1, lt.charge / 0.42);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.strokeStyle = prog >= 1 ? "#f5c451" : "#38bdf8";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 32, -Math.PI * 0.5, -Math.PI * 0.5 + prog * Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (lt.state !== "held") {
        ctx.save();
        if (lt.state === "returning") {
          ctx.strokeStyle = "rgba(56,189,248,0.42)";
          ctx.lineWidth = isBloom ? 5 : 2;
          ctx.setLineDash([8, 6]);
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(lt.x, lt.y); ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.translate(lt.x, lt.y);
        if (lt.state === "stuck") {
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = isBloom ? 6 : 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, 38, -Math.PI * 0.5, -Math.PI * 0.5 + Math.max(0, lt.stuckTimer / 1.5) * Math.PI * 2);
          ctx.stroke();
          if (!isBloom) game.prompts?.offer({ kind: "use", text: "走过去捡回星矛", key: "lance-stuck", teach: "lance-stuck", x: lt.x, y: lt.y - 56, color: "#7dd3fc" });
        }
        ctx.rotate(lt.angle);
        ctx.scale(1.06, 1.06);
        ctx.translate(-26, 0);
        if (isBloom) ctx.globalAlpha *= 0.65;
        WEAPON_ART.lance(ctx, game.time || 0, lt.state === "flying" ? "#f5c451" : "#38bdf8");
        ctx.restore();
      }
    }

    // V0016: Chakram extra-ring pips & catch-empowered gold-emerald halo
    if (game.weapon?.id === "chakram" && p.chakramMastery) {
      const cm = p.chakramMastery;
      ctx.save();
      ctx.translate(p.x, p.y);
      if (cm.catchEmpowered) {
        ctx.strokeStyle = "#f5c451";
        ctx.lineWidth = isBloom ? 7 : 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 34 + Math.sin(game.time * 24) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (cm.extraRings > 0) {
        const total = 1 + cm.extraRings;
        for (let k = 0; k < total; k++) {
          const a = -game.time * 4.2 + (k * Math.PI * 2) / total;
          ctx.strokeStyle = cm.catchEmpowered ? "#f5c451" : "#1ed760";
          ctx.lineWidth = isBloom ? 5 : 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * 38, Math.sin(a) * 38, 6, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // V0017: Gauntlets 10-segment Fist Ki Gauge & Bulldozer Shockwave Wall!
    const gf = p.gauntletFury;
    if (gf) {
      if (game.weapon?.id === "gauntlets" && gf.ki > 0 && !isBloom) {
        ctx.save();
        ctx.translate(p.x, p.y);
        const seg = (Math.PI * 2) / gf.maxKi;
        for (let k = 0; k < gf.maxKi; k++) {
          const a0 = -Math.PI * 0.5 + k * seg + 0.06;
          const a1 = a0 + seg - 0.12;
          ctx.strokeStyle = k < gf.ki ? (gf.ki >= 8 ? "#f5c451" : "#fb923c") : "rgba(255,255,255,0.14)";
          ctx.lineWidth = k < gf.ki ? 4 : 2;
          ctx.beginPath();
          ctx.arc(0, 0, 35, a0, a1);
          ctx.stroke();
        }
        ctx.restore();
      }
      for (const wv of gf.waves) {
        ctx.save();
        ctx.translate(wv.x, wv.y);
        ctx.rotate(wv.angle);
        const alpha = Math.max(0.2, wv.life / wv.maxLife);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = "#f5c451";
        ctx.lineWidth = isBloom ? 18 : 8;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(-34, 0, wv.halfW + 18, -0.92, 0.92);
        ctx.stroke();
        ctx.strokeStyle = "#fb923c";
        ctx.lineWidth = isBloom ? 12 : 5;
        ctx.beginPath();
        ctx.arc(-52, 0, wv.halfW, -0.82, 0.82);
        ctx.stroke();
        if (!isBloom) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(-34, 0, wv.halfW + 18, -0.78, 0.78);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  });
}

export const weapons = [
  {
    id: "daggers",
    onEquip: ensureWeaponMasteryHooks, // 一装备就开始计数，不用等第一次出刀
    name: "双星影刃",
    en: "TWIN NEON DAGGERS",
    icon: "rapid",
    color: "#c084fc",
    heavyColor: "#38f2ff",
    tag: "影钉瞬杀 · 4 段连击",
    desc: "右键影步穿到敌后，立即接左键必暴。可存两次，背刺加快恢复。连斩第四下掷出影钉，再按左键瞬移追击。",
    comboLen: 4,
    baseDmg: 17,
    heavyDmg: 34,
    baseRange: 80,
    heavyRange: 102,
    baseArc: 1.85,
    heavyArc: 2.45,
    cd: 0.105,
    heavyCd: 0.21,
    lunge: 220,
    heavyLunge: 310,
    knock: 170,
    heavyKnock: 340,
    critBonus: 0.16,
    speedMult: 1.14,
    style: "twin",

    rightClick: shadowStep,
    rightName: "影步",
    // 用掉过才显示，回满就淡出
    status({ player: { shadowStep: s } }) {
      if (!s || (s.flash <= 0 && s.follow <= 0 && s.charges >= STEP.charges)) return null;
      if (s.follow > 0) return { icon: "rapid", label: "左键追击", frac: s.follow / STEP.follow, bright: true };
      const frac = (s.charges + s.t / STEP.refill) / STEP.charges;
      return { icon: "dodge", label: `影步 ${s.charges}`, frac, low: s.charges < 1, bright: s.flash > 0 };
    },

    update(game, dt) {
      ensureWeaponMasteryHooks(game);
      const p = game.player;
      if (!p) return;
      const pin = getPinState(p);

      if (pin.pinned) {
        pin.timer -= dt;
        if (pin.timer <= 0 || pin.pinned.hp <= 0 || !game.enemies.includes(pin.pinned)) {
          pin.pinned = null;
          pin.timer = 0;
        }
      }

      if (pin.proj) {
        const pr = pin.proj;
        pr.life -= dt;
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        if (pr.life <= 0 || pr.x < 12 || pr.x > game.arenaW - 12 || pr.y < 12 || pr.y > game.arenaH - 12) {
          game.vfx?.spawnSparks?.(pr.x, pr.y, 6, "#c084fc");
          pin.proj = null;
          return;
        }
        // Check hit on first enemy to pin!
        for (const e of game.enemies.slice()) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) <= e.r + 14) {
            pin.proj = null;
            game.damageEnemy(e, Math.round(26 * p.dmgMult), false, Math.cos(pr.angle) * 90, Math.sin(pr.angle) * 90, false);
            if (e.hp > 0) {
              pin.pinned = e;
              pin.timer = 3.4;
              if (!e.isBoss) e.stunTimer = Math.max(e.stunTimer || 0, 0.75);
              e.chillTimer = Math.max(e.chillTimer || 0, 2.0);
              game.audio?.playParryWhiff?.();
              game.vfx?.addRing?.(e.x, e.y, e.r + 36, "#c084fc", 5, 0.28);
              game.vfx?.addText?.(e.x, e.y - e.r - 22, "影钉锁定!", "#c084fc", 17, -42, 0.7);
            }
            return;
          }
        }
      }
    },

    onSlash(game, attack) {
      ensureWeaponMasteryHooks(game);
      const p = game.player;
      const pin = getPinState(p);
      sharpen(game, attack);

      // 1. If an enemy is currently Shadow-Pinned -> Instant Shadow Blink Backstab!
      if (pin.pinned && pin.pinned.hp > 0 && pin.timer > 0) {
        const target = pin.pinned;
        pin.pinned = null;
        pin.timer = 0;

        const ox = p.x, oy = p.y;
        const approach = Math.atan2(target.y - oy, target.x - ox);
        // Blink right in front of the pinned enemy along aim so the cleave slices straight through them!
        const destX = Math.max(48, Math.min(game.arenaW - 48, target.x - Math.cos(approach) * (target.r + 18)));
        const destY = Math.max(48, Math.min(game.arenaH - 48, target.y - Math.sin(approach) * (target.r + 18)));
        if (!isOpen(game, destX, destY)) return;
        p.x = destX;
        p.y = destY;
        p.invuln = Math.max(p.invuln || 0, 0.24);
        const strikeAim = Math.atan2(target.y - p.y, target.x - p.x);
        p.aimAngle = strikeAim;
        attack.aim = strikeAim;
        attack.rangeMult *= 1.45;
        attack.damageMult *= 1.85;
        attack.forceCrit = true;

        game.audio?.playExecute?.();
        game.vfx?.addBeam?.(ox, oy, destX, destY, "#c084fc", 18, 0.24);
        game.vfx?.addRing?.(ox, oy, 54, "#c084fc", 4, 0.2);
        game.vfx?.addRing?.(target.x, target.y, target.r + 56, "#38f2ff", 6, 0.26);
        game.vfx?.spawnSparks?.(target.x, target.y, 18, "#c084fc", strikeAim, 1.4, 150, 380);
        game.vfx?.addText?.(target.x, target.y - 44, "影步瞬杀!!", "#38f2ff", 22, -52, 0.78);
        pin.lastWarp = { targetId: target.id, fromX: ox, fromY: oy, toX: destX, toY: destY };
        return;
      }

      // 2. On 4th combo hit (isHeavy) -> throw Shadow Pin dagger!
      if (attack.isHeavy) {
        const a = attack.aim;
        pin.proj = {
          x: p.x + Math.cos(a) * 24,
          y: p.y + Math.sin(a) * 24,
          vx: Math.cos(a) * 1120,
          vy: Math.sin(a) * 1120,
          angle: a,
          life: 0.48,
        };
        game.vfx?.addText?.(p.x, p.y - 42, "掷出影钉!", "#c084fc", 16, -38, 0.55);
      }
    },
  },
  {
    id: "scythe",
    onEquip: ensureWeaponMasteryHooks, // 一装备就开始计数，不用等第一次出刀
    name: "裂渊重镰",
    en: "ABYSSAL SCYTHE",
    icon: "heavy",
    color: "#ff3b6b",
    heavyColor: "#f5c451",
    tag: "吸魂扩刃 · 360° 旋风",
    desc: "240° 宽幅横扫 + 第 3 刀 360° 吸怪旋风；旋风命中 ≥3 敌触发吸魂使镰刃变大一圈（最多 3 层，8 秒未命中缩回）。右键把身前一大片人勾到面前，接着的左键直接是旋风。",
    comboLen: 3,
    baseDmg: 35,
    heavyDmg: 66,
    baseRange: 122,
    heavyRange: 146,
    baseArc: 2.75,
    heavyArc: 6.1,
    cd: 0.25,
    heavyCd: 0.42,
    lunge: 145,
    heavyLunge: 210,
    knock: 390,
    heavyKnock: 640,
    critBonus: 0.05,
    speedMult: 0.94,
    style: "scythe",
    rightClick: pressHook,
    rightName: "勾魂",
    status: hookStatus,

    update(game, dt) {
      ensureWeaponMasteryHooks(game);
      const p = game.player;
      if (!p) return;
      updateHook(game, dt);
      const soul = getScytheSoul(p);
      soul.whirlWindow = false;
      soul.upgradedThisSwing = false;
      if (soul.stacks > 0) {
        soul.timer -= dt;
        if (soul.timer <= 0) {
          soul.stacks = 0;
          soul.timer = 0;
          game.vfx?.addRing?.(p.x, p.y, 70, "#94a3b8", 3, 0.22);
          game.vfx?.addText?.(p.x, p.y - 42, "吸魂消退", "#94a3b8", 14, -32, 0.55);
        }
      }
    },

    onSlash(game, attack) {
      ensureWeaponMasteryHooks(game);
      const p = game.player;
      const soul = getScytheSoul(p);
      // Apply current Soul Siphon blade growth (+18% range & +10% damage per stack, up to 3 stacks!)
      if (soul.stacks > 0) {
        attack.rangeMult *= 1 + soul.stacks * 0.18;
        attack.damageMult *= 1 + soul.stacks * 0.10;
      }
      // Enable whirlwind multi-hit tracker for 3rd hit (or riposte whirlwind)
      if (attack.isHeavy || attack.riposte) {
        soul.whirlWindow = true;
        soul.whirlCount = 0;
        soul.upgradedThisSwing = false;
      } else {
        soul.whirlWindow = false;
      }
      soul.lastRangeMult = attack.rangeMult;
    },
  },
  {
    id: "lance",
    onEquip: ensureWeaponMasteryHooks, // 一装备就开始计数，不用等第一次出刀
    name: "磁轨星矛",
    en: "RAILGUN LANCE",
    icon: "wave",
    color: "#38bdf8",
    heavyColor: "#f5c451",
    tag: "贯场投掷 · 空手飞踢",
    desc: "26 米破甲电磁穿刺；按住蓄力至第 3 击或按 [T] 掷出贯穿全场！空手期间左键改用高速旋踢，靠近捡回、按右键叫回或 1.5 秒自动飞回。右键按住架枪，冲上来的敌人自己撞上枪尖。",
    comboLen: 3,
    baseDmg: 28,
    heavyDmg: 56,
    baseRange: 230,
    heavyRange: 290,
    baseArc: 0.62,
    heavyArc: 0.92,
    cd: 0.20,
    heavyCd: 0.35,
    lunge: 240,
    heavyLunge: 320,
    knock: 300,
    heavyKnock: 520,
    critBonus: 0.08,
    speedMult: 1.02,
    armorBonus: 0.22,
    style: "lance",
    rightClick: game => pressBrace(game, getLanceThrow(game.player)),
    rightName: "架枪",
    status: braceStatus,
    moveMult: ({ player: p }) => (p.brace?.up ? BRACE.walk : 1),

    update(game, dt) {
      ensureWeaponMasteryHooks(game);
      const p = game.player;
      if (!p) return;
      updateBrace(game, dt);
      const lt = getLanceThrow(p);

      if (lt.state === "held") {
        if (game.mouseDown) lt.charge = Math.min(0.6, lt.charge + dt);
        else lt.charge = Math.max(0, lt.charge - dt * 2.5);
        return;
      }

      if (lt.state === "flying") {
        const px = lt.x, py = lt.y;
        lt.x += lt.vx * dt;
        lt.y += lt.vy * dt;
        game.vfx?.addBeam?.(px, py, lt.x, lt.y, "#38bdf8", 14, 0.14);

        for (const e of game.enemies.slice()) {
          if (e.hp <= 0 || lt.hitSet.has(e.id)) continue;
          if (Math.hypot(e.x - lt.x, e.y - lt.y) <= e.r + 24) {
            lt.hitSet.add(e.id);
            lt.pierceHits++;
            const bonus = (e.armor || e.isBoss || e.elite) ? 1.25 : 1;
            game.damageEnemy(e, Math.round(92 * p.dmgMult * bonus), true, Math.cos(lt.angle) * 420, Math.sin(lt.angle) * 420, true);
            game.vfx?.impact?.(e.x, e.y, lt.angle, "#f5c451", true);
          }
        }
        // Embed into arena wall when crossing bounds
        if (lt.x <= 34 || lt.x >= game.arenaW - 34 || lt.y <= 34 || lt.y >= game.arenaH - 34) {
          lt.x = Math.max(34, Math.min(game.arenaW - 34, lt.x));
          lt.y = Math.max(34, Math.min(game.arenaH - 34, lt.y));
          lt.state = "stuck";
          lt.stuckTimer = 1.5; // Exact V0015 spec: auto-return after 1.5s!
          game.vfx?.addRing?.(lt.x, lt.y, 110, "#38bdf8", 6, 0.3);
          game.vfx?.spawnSparks?.(lt.x, lt.y, 18, "#f5c451");
          game.vfx?.addShake?.(8);
        }
      } else if (lt.state === "stuck") {
        lt.stuckTimer -= dt;
        // Player can walk/dash over the stuck spear to pick it up immediately!
        if (Math.hypot(p.x - lt.x, p.y - lt.y) <= 56) {
          lt.state = "held";
          lt.pickedUp = true;
          p.slashCd = 0;
          p.energy = Math.min(100, p.energy + 12);
          game.audio?.playUpgradePick?.();
          game.vfx?.addRing?.(p.x, p.y, 84, "#38bdf8", 5, 0.24);
          game.vfx?.addText?.(p.x, p.y - 44, "回收星矛! +12能", "#38bdf8", 18, -42, 0.68);
          return;
        }
        if (lt.stuckTimer <= 0) {
          lt.state = "returning";
          lt.hitSet = new Set();
          game.audio?.playDash?.(true);
        }
      } else if (lt.state === "returning") {
        const dx = p.x - lt.x, dy = p.y - lt.y;
        const dist = Math.hypot(dx, dy) || 1;
        lt.angle = Math.atan2(dy, dx);
        const step = 1380 * dt;
        if (dist <= Math.max(40, step)) {
          lt.state = "held";
          lt.autoReturned = true;
          game.audio?.playParryWhiff?.();
          game.vfx?.addRing?.(p.x, p.y, 68, "#38bdf8", 4, 0.22);
          game.vfx?.addText?.(p.x, p.y - 44, "星矛归手!", "#38bdf8", 16, -38, 0.55);
          return;
        }
        lt.x += (dx / dist) * step;
        lt.y += (dy / dist) * step;
        for (const e of game.enemies.slice()) {
          if (e.hp <= 0 || lt.hitSet.has(e.id)) continue;
          if (Math.hypot(e.x - lt.x, e.y - lt.y) <= e.r + 22) {
            lt.hitSet.add(e.id);
            game.damageEnemy(e, Math.round(52 * p.dmgMult), false, (dx / dist) * 260, (dy / dist) * 260, false);
          }
        }
      }
    },

    onSlash(game, attack) {
      ensureWeaponMasteryHooks(game);
      const p = game.player;
      const lt = getLanceThrow(p);

      // Empty-handed -> Fast Unarmed Martial Kick!
      if (lt.state !== "held") {
        lt.kicksUsed++;
        attack.rangeMult *= 0.42;
        attack.damageMult *= 0.72;
        p.slashCd = 0.135;
        const a = attack.aim;
        game.vfx?.addSlash?.({
          x: p.x + Math.cos(a) * 18, y: p.y + Math.sin(a) * 18,
          angle: a, arc: 2.0, radius: 96, dir: 1, color: "#7dd3fc", core: "#ffffff", width: 22, life: 0.16,
        });
        game.vfx?.addText?.(p.x, p.y - 38, "空手飞踢!", "#7dd3fc", 15, -36, 0.45);
        return;
      }

      // Charged hold on 3rd combo hit -> Launch Railgun Lance across the entire arena!
      if (attack.isHeavy && (game.mouseDown || lt.charge >= 0.36)) {
        launchRailgunLance(game, p, attack.aim);
      }
    },
  },
  {
    id: "chakram",
    onEquip: ensureWeaponMasteryHooks, // 一装备就开始计数，不用等第一次出刀
    name: "相位回旋刃",
    en: "PHASE CHAKRAM",
    icon: "comet",
    color: "#1ed760",
    heavyColor: "#38f2ff",
    tag: "多环接掷 · 双段切割",
    desc: "投掷穿透光轮往返双切；擦弹额外增加 1 枚同场光环（最多 3 枚），亲手接住返回的环使下一掷伤害 +40%。右键把飞在外面的环立刻叫回来，又快又疼。",
    comboLen: 3,
    baseDmg: 16,
    heavyDmg: 30,
    baseRange: 96,
    heavyRange: 118,
    baseArc: 2.25,
    heavyArc: 2.75,
    cd: 0.175,
    heavyCd: 0.30,
    lunge: 140,
    heavyLunge: 205,
    knock: 210,
    heavyKnock: 360,
    critBonus: 0.12,
    speedMult: 1.08,
    style: "chakram",
    rightClick: pressRecall,
    rightName: "召回",
    status: recallStatus,

    update(game, dt) {
      ensureWeaponMasteryHooks(game);
      const p = game.player;
      if (!p) return;
      updateRecall(game, dt);
      const cm = getChakramState(p);

      // Apply +40% empowered catch boost to brand-new chakrams fired by game.js!
      if (cm.pendingBoost) {
        cm.pendingBoost = false;
        for (const b of game.bullets) {
          if (b.isChakram && !b.__masteryChecked) {
            b.__masteryChecked = true;
            b.dmg = Math.round(b.dmg * 1.4);
            b.color = "#f5c451";
            b.r += 3;
          }
        }
      }

      // Detect player manually catching any returning chakram ring (within 64px)!
      for (const b of game.bullets) {
        if (!b.isChakram) continue;
        b.__masteryChecked = true;
        if (b.returning && !b.__caughtByMastery) {
          const dist = Math.hypot(p.x - b.x, p.y - b.y);
          if (dist <= 66) {
            b.__caughtByMastery = true;
            cm.catchEmpowered = true;
            cm.caughtCount++;
            if (window.__STARBLADE_MASTERY__?.hasVariant?.("chakram", "catch_dash")) {
              p.stamina = Math.min(p.maxDashes, p.stamina + 1);
            }
            game.audio?.playParryWhiff?.();
            game.vfx?.addRing?.(p.x, p.y, 82, "#f5c451", 5, 0.26);
            game.vfx?.spawnSparks?.(p.x, p.y, 12, "#1ed760");
            game.vfx?.addText?.(p.x, p.y - 46, "接环增幅! 下一掷 +40%", "#f5c451", 17, -40, 0.68);
          }
        }
      }
    },

    onSlash(game, attack) {
      ensureWeaponMasteryHooks(game);
      const p = game.player;
      const cm = getChakramState(p);

      const empowered = cm.catchEmpowered;
      if (empowered) {
        cm.catchEmpowered = false;
        cm.pendingBoost = true;
        attack.damageMult *= 1.4;
        game.vfx?.addRing?.(p.x, p.y, 108, "#f5c451", 5, 0.24);
      }
      cm.lastDamageMult = attack.damageMult;

      // Enforce max 3 simultaneous chakram rings on field, adding extra rings earned from Graze!
      const liveCount = game.bullets.filter(b => b.isChakram).length;
      if (!attack.isHeavy && cm.extraRings > 0) {
        const canAdd = Math.min(cm.extraRings, Math.max(0, 2 - liveCount));
        const baseCkDmg = Math.round(this.baseDmg * 0.82 * p.dmgMult * (empowered ? 1.4 : 1));
        for (let k = 0; k < canAdd; k++) {
          const spread = (k === 0 ? 1 : -1) * 0.28;
          const a = attack.aim + spread;
          game.bullets.push({
            x: p.x + Math.cos(a) * 26, y: p.y + Math.sin(a) * 26,
            vx: Math.cos(a) * 790, vy: Math.sin(a) * 790,
            r: empowered ? 20 : 17, dmg: baseCkDmg, color: empowered ? "#f5c451" : this.color,
            friendly: true, pierce: true, hitSet: new Set(), life: 1.55,
            angle: a, spin: 0, isChakram: true, outTimer: 0.34, returning: false,
            __masteryChecked: true,
          });
        }
      }
    },
  },
  {
    id: "gauntlets",
    onEquip: ensureWeaponMasteryHooks, // 一装备就开始计数，不用等第一次出刀
    name: "裂星重拳",
    en: "NOVA GAUNTLETS",
    icon: "clash",
    color: "#fb923c",
    heavyColor: "#f5c451",
    tag: "爆气推排 · 火箭破韧",
    desc: "离子火箭重拳：左键命中攒拳劲，右键打出去。3 格击退、6 格碎甲、10 格放出裂星冲击波，推着整排敌人撞墙！",
    comboLen: 3,
    baseDmg: 32,
    heavyDmg: 72,
    baseRange: 92,
    heavyRange: 148,
    baseArc: 2.1,
    heavyArc: 6.1,
    cd: 0.19,
    heavyCd: 0.36,
    lunge: 310,
    heavyLunge: 440,
    knock: 430,
    heavyKnock: 720,
    critBonus: 0.10,
    speedMult: 1.04,
    armorBonus: 0.26,
    style: "gauntlets",
    rightClick(game) {
      const p = game.player, fury = getGauntletFury(p);
      return pressPunch(game, fury, () => triggerGauntletBurst(game, p, fury));
    },
    rightName: "重拳",
    status: punchStatus,

    update(game, dt) {
      ensureWeaponMasteryHooks(game);
      const p = game.player;
      if (!p) return;
      const gf = getGauntletFury(p);

      if (gf.ki > 0) {
        gf.decayTimer -= dt;
        if (gf.decayTimer <= 0) {
          gf.ki = Math.max(0, gf.ki - 1);
          gf.decayTimer = 0.85;
        }
      }

      // Advance active Bulldozer Shockwaves that carry & slam an entire row of enemies!
      for (let i = gf.waves.length - 1; i >= 0; i--) {
        const wv = gf.waves[i];
        wv.life -= dt;
        wv.x += wv.vx * dt;
        wv.y += wv.vy * dt;
        if (wv.life <= 0 || wv.x < 10 || wv.x > game.arenaW - 10 || wv.y < 10 || wv.y > game.arenaH - 10) {
          game.vfx?.addRing?.(wv.x, wv.y, 125, "#fb923c", 6, 0.28);
          gf.waves.splice(i, 1);
          continue;
        }

        const nx = Math.cos(wv.angle), ny = Math.sin(wv.angle);
        for (const e of game.enemies.slice()) {
          if (e.hp <= 0) continue;
          const dx = e.x - wv.x, dy = e.y - wv.y;
          const along = dx * nx + dy * ny;
          const across = Math.abs(-dx * ny + dy * nx);
          if (along >= -45 && along <= 54 + e.r && across <= wv.halfW + e.r) {
            // Physically push enemies forward with the shockwave wall!
            if (!e.knockImmune) {
              e.x = Math.max(36, Math.min(game.arenaW - 36, e.x + wv.vx * dt * 1.15));
              e.y = Math.max(36, Math.min(game.arenaH - 36, e.y + wv.vy * dt * 1.15));
              e.vx = wv.vx * 1.15;
              e.vy = wv.vy * 1.15;
              e.stunTimer = Math.max(e.stunTimer || 0, 0.35);
              e.carriedUntil = game.time + 0.1; // 被同一道墙推着走的敌人不会互相弹开
            }
            if (!wv.hitSet.has(e.id)) {
              wv.hitSet.add(e.id);
              wv.pushedCount++;
              gf.inWaveDmg = true;
              try {
                game.damageEnemy(e, Math.round(86 * p.dmgMult), true, nx * 820, ny * 820, true);
              } finally {
                gf.inWaveDmg = false;
              }
              game.vfx?.impact?.(e.x, e.y, wv.angle, "#f5c451", true);
            }
          }
        }
      }
    },

    onSlash(game) {
      ensureWeaponMasteryHooks(game);
    },
  },
];
