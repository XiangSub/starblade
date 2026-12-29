// V0011: Katana Iaijutsu (太刀居合) — Sheath after 0.6s idle -> +60% Range Draw Slash, Guaranteed Crit on Just-Frame Glint!
// V0012: Katana Lingering Blade (太刀留刃) — Hold attack on 3rd combo hit -> outbound slice, 1.2s stationary spin, then recall slice!

function getIaiState(p) {
  if (!p.iaijutsu) {
    p.iaijutsu = { idle: 0, ready: false, flashTimer: 0, lastDraw: null };
  }
  return p.iaijutsu;
}

function getLingerList(p) {
  if (!Array.isArray(p.lingerBlades)) p.lingerBlades = [];
  return p.lingerBlades;
}

function ensureKatanaHooks(game) {
  if (game.__KATANA_HOOKS__ || !game.events?.on) return;
  game.__KATANA_HOOKS__ = true;

  game.events.on("start", ({ player }) => {
    if (player) {
      player.lingerBlades = [];
      player.iaijutsu = { idle: 0, ready: false, flashTimer: 0, lastDraw: null };
    }
  });

  game.events.on("draw", ({ ctx, isBloom }) => {
    if (game.mode !== "playing") return;
    const p = game.player;
    if (!p) return;

    // 1. Iaijutsu stance aura (only when holding Katana)
    if (game.weapon?.id === "katana" && p.iaijutsu) {
      const st = p.iaijutsu;
      ctx.save();
      // Keep the charge indicator below the boots, clear of the face and blade.
      const isJust = st.ready && st.flashTimer > 0;
      const prog = st.ready ? 1 : Math.min(1, st.idle / 0.6);
      ctx.translate(p.x, p.y + (game.world ? 31 : 22));
      if (st.ready || (!isBloom && st.idle > 0.12)) {
        ctx.lineWidth = isBloom ? 4 : 2;
        ctx.strokeStyle = isJust ? "#fffbe4" : st.ready ? "#ffd166" : "#38f2ff";
        const r = game.world ? 39 : 28;
        for (const side of [-1, 1]) {
          ctx.save(); ctx.scale(side, 1);
          ctx.beginPath();
          ctx.ellipse(0, 0, r, r * 0.35, 0, -1.5, -1.5 + prog * 2.38);
          ctx.stroke();
          if (isJust) {
            ctx.fillStyle = "#ffe399";
            ctx.beginPath(); ctx.moveTo(r - 6, 0); ctx.lineTo(r, -10);
            ctx.lineTo(r + 6, 0); ctx.lineTo(r, 10); ctx.fill();
          }
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // 2. V0012 Lingering Spinning Sword-Aura rendering
    const blades = p.lingerBlades;
    if (!blades || !blades.length) return;
    for (const b of blades) {
      ctx.save();
      if (b.phase === "return") {
        ctx.strokeStyle = isBloom ? "rgba(245,196,81,0.45)" : "rgba(245,196,81,0.32)";
        ctx.lineWidth = isBloom ? 4 : 1.8;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.translate(b.x, b.y);
      ctx.rotate(b.spin);

      // Outer glowing vortex ring
      ctx.strokeStyle = b.phase === "return" ? "#f5c451" : "#38f2ff";
      ctx.lineWidth = isBloom ? 10 : 4.2;
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 0.85, 0, Math.PI * 2);
      ctx.stroke();

      // Twin opposing crescent blades
      for (let k = 0; k < 2; k++) {
        ctx.save();
        ctx.rotate(k * Math.PI);
        ctx.strokeStyle = k === 0 ? "#38f2ff" : "#f5c451";
        ctx.lineWidth = isBloom ? 12 : 5.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, b.r, -0.85, 0.85);
        ctx.stroke();
        if (!isBloom) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }
  });
}

function updateLingerBlades(game, dt) {
  const p = game.player;
  const blades = getLingerList(p);
  if (!blades.length) return;

  for (let i = blades.length - 1; i >= 0; i--) {
    const b = blades[i];
    b.spin += dt * (b.phase === "spin" ? 28 : 22);

    if (b.phase === "out") {
      const dx = b.targetX - b.x;
      const dy = b.targetY - b.y;
      const dist = Math.hypot(dx, dy);
      const step = b.outSpeed * dt;
      if (dist <= step) {
        b.x = b.targetX;
        b.y = b.targetY;
        b.phase = "spin";
        b.spinTimer = 1.2; // Exact V0012 spec: spin stationary for 1.2 seconds!
        b.tickCd = 0.22;
        game.vfx?.addRing?.(b.x, b.y, b.r * 1.4, "#38f2ff", 5, 0.22);
      } else {
        b.x += (dx / dist) * step;
        b.y += (dy / dist) * step;
      }

      // Outbound hit check (each enemy judged once on outbound!)
      for (const e of game.enemies.slice()) {
        if (e.hp <= 0 || b.outHitSet.has(e.id)) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) <= b.r + e.r) {
          b.outHitSet.add(e.id);
          b.outHits++;
          game.damageEnemy(e, b.outDmg, false, Math.cos(b.angle) * 140, Math.sin(b.angle) * 140, false);
          game.vfx?.impact?.(e.x, e.y, b.angle, "#38f2ff", false);
        }
      }
    } else if (b.phase === "spin") {
      b.spinTimer -= dt;
      b.tickCd -= dt;
      if (b.tickCd <= 0) {
        b.tickCd = 0.24;
        game.vfx?.spawnSparks?.(b.x, b.y, 4, "#f5c451", null, Math.PI * 2, 60, 160);
        for (const e of game.enemies.slice()) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - b.x, e.y - b.y) <= b.r + e.r + 6) {
            b.spinHits++;
            game.damageEnemy(e, b.tickDmg, false, 0, 0, false);
          }
        }
      }
      if (b.spinTimer <= 0) {
        b.phase = "return";
        game.audio?.playDash?.(true);
        game.vfx?.addRing?.(b.x, b.y, b.r * 1.5, "#f5c451", 5, 0.24);
      }
    } else if (b.phase === "return") {
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const dist = Math.hypot(dx, dy) || 1;
      const step = 980 * dt;
      if (dist <= Math.max(36, step)) {
        // Caught by player!
        p.energy = Math.min(100, p.energy + 4);
        game.vfx?.spawnSparks?.(p.x, p.y, 8, "#f5c451");
        p.lastLingerStats = { outHits: b.outHits, spinHits: b.spinHits, returnHits: b.returnHits };
        blades.splice(i, 1);
        continue;
      }
      b.x += (dx / dist) * step;
      b.y += (dy / dist) * step;

      // Return-trip hit check (each enemy judged once on return!)
      for (const e of game.enemies.slice()) {
        if (e.hp <= 0 || b.returnHitSet.has(e.id)) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) <= b.r + e.r) {
          b.returnHitSet.add(e.id);
          b.returnHits++;
          const retAng = Math.atan2(dy, dx);
          game.damageEnemy(e, b.returnDmg, true, Math.cos(retAng) * 180, Math.sin(retAng) * 180, true);
          game.vfx?.impact?.(e.x, e.y, retAng, "#f5c451", true);
        }
      }
    }
  }
}

export const katana = {
  id: "katana",
  name: "星光太刀",
  en: "STARBLADE KATANA",
  icon: "blade",
  color: "#38f2ff",
  heavyColor: "#f5c451",
  tag: "居合拔刀 · 留刃旋切",
  desc: "停手 0.6 秒收刀进入居合（+60% 范围，闪光瞬间必暴）；第三刀按住不放留刃旋转 1.2 秒后召回，去回双判！",
  comboLen: 3,
  baseDmg: 24,
  heavyDmg: 45,
  baseRange: 94,
  heavyRange: 120,
  baseArc: 2.08,
  heavyArc: 2.58,
  cd: 0.165,
  heavyCd: 0.30,
  lunge: 185,
  heavyLunge: 280,
  knock: 250,
  heavyKnock: 460,
  critBonus: 0,
  speedMult: 1.0,
  style: "arc",

  update(game, dt) {
    ensureKatanaHooks(game);
    const p = game.player;
    if (!p) return;

    updateLingerBlades(game, dt);

    const st = getIaiState(p);
    if (p.slashSwingTimer > 0) {
      st.idle = 0;
      return;
    }

    if (!st.ready) {
      st.idle += dt;
      const needIdle = window.__STARBLADE_MASTERY__?.hasVariant?.("katana", "fast_sheath") ? 0.42 : 0.6;
      if (st.idle >= needIdle) {
        st.ready = true;
        st.flashTimer = 0.35;
        game.audio?.playParryWhiff?.();
        game.vfx?.addRing?.(p.x, p.y, 68, "#f5c451", 4, 0.24);
        game.vfx?.spawnSparks?.(p.x, p.y, 10, "#ffffff", null, Math.PI * 2, 70, 170);
        game.vfx?.addText?.(p.x, p.y - (game.world ? 80 : 59), "居合就绪!", "#f5c451", 15, -36, 0.45);
      }
    } else if (st.flashTimer > 0) {
      st.flashTimer = Math.max(0, st.flashTimer - dt);
    }
  },

  onSlash(game, attack) {
    ensureKatanaHooks(game);
    const p = game.player;
    const st = getIaiState(p);
    st.idle = 0;

    // V0012: 3rd combo hit while holding attack -> launch Lingering Spinning Sword-Aura!
    if (attack.isHeavy && game.mouseDown) {
      const blades = getLingerList(p);
      if (blades.length < 2) {
        const aim = attack.aim;
        const dist = 190;
        const tx = Math.max(60, Math.min(game.arenaW - 60, p.x + Math.cos(aim) * dist));
        const ty = Math.max(60, Math.min(game.arenaH - 60, p.y + Math.sin(aim) * dist));
        blades.push({
          x: p.x + Math.cos(aim) * 28,
          y: p.y + Math.sin(aim) * 28,
          targetX: tx,
          targetY: ty,
          angle: aim,
          r: 56,
          spin: aim,
          phase: "out",
          outSpeed: 980,
          spinTimer: 1.2,
          tickCd: 0.22,
          outDmg: Math.round(30 * p.dmgMult),
          tickDmg: Math.round(14 * p.dmgMult),
          returnDmg: Math.round(38 * p.dmgMult),
          outHitSet: new Set(),
          returnHitSet: new Set(),
          outHits: 0,
          spinHits: 0,
          returnHits: 0,
        });
        game.vfx?.addText?.(p.x, p.y - (game.world ? 86 : 65), "留刃旋斩!", "#38f2ff", 18, -42, 0.65);
      }
    }

    if (!st.ready) return;

    const isJust = st.flashTimer > 0;
    st.ready = false;
    st.flashTimer = 0;

    attack.rangeMult *= 1.6;
    attack.damageMult *= isJust ? 1.55 : 1.25;
    if (isJust) attack.forceCrit = true;

    const aim = attack.aim;
    const reach = (attack.isHeavy ? this.heavyRange : this.baseRange) * p.rangeMult * attack.rangeMult;
    p.vx += Math.cos(aim) * (isJust ? 290 : 210);
    p.vy += Math.sin(aim) * (isJust ? 290 : 210);

    const col = isJust ? "#f5c451" : "#38f2ff";
    game.vfx?.addSlash?.({
      x: p.x + Math.cos(aim) * 20,
      y: p.y + Math.sin(aim) * 20,
      angle: aim,
      arc: 2.75,
      radius: reach,
      dir: 1,
      color: col,
      core: "#ffffff",
      width: isJust ? 44 : 34,
      life: 0.28,
    });
    game.vfx?.addBeam?.(
      p.x + Math.cos(aim) * 24,
      p.y + Math.sin(aim) * 24,
      p.x + Math.cos(aim) * (reach + 28),
      p.y + Math.sin(aim) * (reach + 28),
      col,
      isJust ? 13 : 8,
      0.22
    );
    game.vfx?.addRing?.(p.x, p.y, reach * 0.9, col, isJust ? 7 : 5, 0.28);
    game.vfx?.addShake?.(isJust ? 12 : 7, Math.cos(aim), Math.sin(aim));
    if (isJust) {
      game.audio?.playExecute?.();
      game.vfx?.addText?.(p.x, p.y - (game.world ? 92 : 71), "真·居合拔刀斩!!", "#f5c451", 23, -52, 0.8);
    } else {
      game.vfx?.addText?.(p.x, p.y - (game.world ? 86 : 65), "居合拔刀斩!", "#38f2ff", 19, -46, 0.65);
    }

    st.lastDraw = { isJust, rangeMult: attack.rangeMult, damageMult: attack.damageMult, forceCrit: attack.forceCrit };
  },
};
