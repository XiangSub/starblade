import { streetLook } from "../content/street-thugs.js";
import { concealed, drawTrait } from "../content/elite-traits.js";
// V0096 主角、敌人与子弹实体绘制（从 src/game.js 拆分）
import { drawHit, ink } from "../combat-art.js";
import { drawPatrol, isPatrol } from "../content/patrol-art.js";
import { drawFlyingArrow } from "../world/bow-art.js";
import { drawRonin } from "../world/ronin.js";
import { drawChakramWheel } from "../world/hero-weapons.js";
import { unit } from "../registry.js";
import { drawRetro10Player, drawRetro10Enemy } from "../world/trial-gate.js";

// 子弹本身就是记号，不靠颜色也分得清：红色尖角要躲，金色菱形能弹反，自己的是细长光刃
const PROJECTILES = {
  danger: { shape: [[1.7, 0], [-0.95, -1.15], [-0.45, 0], [-0.95, 1.15]], fill: "#ff3b5c" },
  parry: { shape: [[1.45, 0], [0, -1.15], [-1.45, 0], [0, 1.15]], fill: "#f5c451" },
  ally: { shape: [[2.1, 0], [0, -0.62], [-1.3, 0], [0, 0.62]], fill: null },
};
function drawProjectile(ctx, b, isBloom) {
  const { shape, fill } = PROJECTILES[b.friendly ? "ally" : b.gold ? "parry" : "danger"], size = Math.max(7, b.r);
  const trace = scale => { ctx.beginPath(); for (const [x, y] of shape) ctx.lineTo(x * size * scale, y * size * scale); ctx.closePath(); };
  ctx.lineJoin = "round"; ctx.fillStyle = fill || b.color; trace(1);
  if (isBloom) { ctx.fill(); return; }
  ctx.lineWidth = 5; ctx.strokeStyle = "#070914"; ctx.stroke(); ctx.fill();
  ctx.fillStyle = "#fff6e6"; trace(0.42); ctx.fill();
}

export const renderEntityMethods = {
  _drawPlayer(ctx, isBloom) {
    if (this.world) return this.world.hero(ctx, isBloom);
    const p = this.player;
    if (!this.retroV1) drawRonin(ctx, this, isBloom);
    if (this.retroV1) {
      // 1. Subtle Cyber Ground Contact Shadow & Energy Aura
      if (!isBloom) {
        ctx.save();
        ctx.translate(p.x, p.y + 4);
        ctx.fillStyle = "rgba(2,5,12,0.58)";
        ctx.beginPath();
        ctx.ellipse(0, 0, 22, 16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2. Animated Neon Cyber-Cloak / Scarf Ribbon (tinted by equipped weapon / overdrive!)
      ctx.save();
      ctx.lineCap = "round";
      const scarfColor = p.energy >= 100 ? "#f5c451" : this.weapon.color;
      for (let i = 0; i < p.scarf.length - 1; i++) {
        const a = 1 - i / p.scarf.length;
        ctx.strokeStyle = scarfColor;
        ctx.globalAlpha = a * (isBloom ? 0.9 : 0.78);
        ctx.lineWidth = (9 - i * 0.9) * (isBloom ? 1.45 : 1);
        ctx.beginPath();
        ctx.moveTo(p.scarf[i].x, p.scarf[i].y);
        ctx.lineTo(p.scarf[i + 1].x, p.scarf[i + 1].y);
        ctx.stroke();
      }
      ctx.restore();

    }
    // 2b. Aegis Energy Shield Bubble + Orbiting Plasma Blades (bold comic-ink unified)
    if (p.mods.aegis > 0 && p.shieldReady) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + this.time * 1.2;
        const px = Math.cos(a) * 35, py = Math.sin(a) * 35;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (!isBloom) {
        ctx.fillStyle = "rgba(56,242,255,0.06)";
        ctx.fill();
        ctx.strokeStyle = "rgba(5,8,23,0.72)";
        ctx.lineWidth = 5;
        ctx.stroke();
      }
      ctx.strokeStyle = "#38f2ff";
      ctx.globalAlpha = isBloom ? 0.55 : 0.72;
      ctx.lineWidth = isBloom ? 3.8 : 2;
      ctx.stroke();
      ctx.restore();
    }
    if (p.mods.orbitBlades > 0) {
      const count = Math.min(6, 1 + p.mods.orbitBlades);
      const orbitR = 76;
      const bladeCol = p.synergies.has("orbital_storm") ? "#f5c451" : "#38f2ff";
      for (let k = 0; k < count; k++) {
        const a = p.orbitAngle + (k / count) * Math.PI * 2;
        const bx = p.x + Math.cos(a) * orbitR;
        const by = p.y + Math.sin(a) * orbitR;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(a + Math.PI * 0.5);
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(18, 0); ctx.lineTo(-10, -8); ctx.lineTo(-5, 0); ctx.lineTo(-10, 8);
        ctx.closePath();
        if (isBloom) {
          ctx.fillStyle = bladeCol;
          ctx.globalAlpha = 0.65;
          ctx.fill();
        } else {
          ctx.fillStyle = "#16243d";
          ctx.fill();
          ctx.lineWidth = 4.6;
          ctx.strokeStyle = "#050817";
          ctx.stroke();
          ctx.fillStyle = bladeCol;
          ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-7, -5.5); ctx.lineTo(-3, 0); ctx.lineTo(-7, 5.5); ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-2, -2.2); ctx.lineTo(-2, 2.2); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }
    }

    if (!this.retroV1) return;
    // 3. Diegetic Foot Ring (Dash pips + Parry ready aura + Overdrive halo)
    if (!isBloom) {
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.energy >= 100) {
        ctx.strokeStyle = "rgba(245,196,81,0.42)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 29 + Math.sin(this.time * 10) * 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Dash pips under feet
      for (let i = 0; i < p.maxDashes; i++) {
        const start = Math.PI * 0.6 + i * 0.42;
        ctx.strokeStyle = i < p.dashes ? "#38f2ff" : "rgba(255,255,255,0.16)";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 28, start, start + 0.3); ctx.stroke();
      }
      // Parry active golden guard arc
      if (p.parryActive > 0) {
        ctx.strokeStyle = "#f5c451";
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(0, 0, 38, p.aimAngle - 1.35, p.aimAngle + 1.35); ctx.stroke();
      }
      ctx.restore();
    }

    const swingKick = p.slashSwingTimer > 0 ? Math.min(1, p.slashSwingTimer / 0.14) : 0;
    const swingRot = swingKick * p.bladeSide * 0.34;
    const scalePulse = 1 + swingKick * 0.08;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.aimAngle + swingRot);
    ctx.scale(scalePulse, scalePulse);

    drawRetro10Player(ctx, p, this.weapon.color, isBloom, this.time);
    ctx.restore();
  },

  _drawEnemies(ctx, isBloom) {
    const p = this.player;
    const execThresh = p.mods.execute > 0 ? 0.24 + (p.mods.execute - 1) * 0.05 : 0;

    for (const e of this.enemies) {
      if (this.world && !this.world.sees(e)) continue;
      const cfg = streetLook(this.world, e) ?? unit(e.type);
      const sp = cfg.draw || isPatrol(e.type) ? null : this.sprites.get(cfg.sprite ?? e.type) || this.sprites.get("rusher");
      const flash = e.hitFlash > 0;
      const drawSize = Math.round(cfg.size * (e.mini ? 0.72 : e.elite ? 1.15 : 1));

      ctx.save();
      ctx.translate(e.x, e.y);

      if (!isBloom && !e.disguised) {
        const shadAlpha = e.veil != null ? Math.max(0.08, e.veil) : 1;
        ctx.fillStyle = `rgba(2,4,10,${(0.52 * shadAlpha).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(0, e.r * (this.world ? 0.78 : 0.2), e.r * 1.15, e.r * (this.world ? 0.4 : 0.85), 0, 0, Math.PI * 2); // 冒险里角色是站着的，影子在脚下
        ctx.fill();

        // Elite glowing crown ring
        if (e.affix?.icon) drawTrait(ctx, e, this.time);
        else if (e.elite) {
          ctx.save();
          ctx.rotate(this.time * 1.8);
          ctx.strokeStyle = e.affix?.color || "#f5c451";
          ctx.lineWidth = 2.4;
          ctx.setLineDash([8, 6]);
          ctx.beginPath(); ctx.arc(0, 0, e.r + 12, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }

        if (e.isBoss) {
          ctx.save();
          ctx.rotate(-this.time * (e.phase === 3 || e.enraged ? 2.4 : 1.2));
          ctx.strokeStyle = e.staggerTimer > 0 || e.enraged ? "rgba(245,196,81,0.8)" : e.phase === 3 ? "rgba(245,196,81,0.45)" : e.isTwinBoss ? e.color : "rgba(192,132,252,0.34)";
          ctx.lineWidth = e.staggerTimer > 0 ? 3.5 : 2.2;
          ctx.setLineDash([14, 10]);
          ctx.beginPath();
          ctx.arc(0, 0, e.r + 18, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Summoner orbiting violet hive crystals
      if (e.type === "summoner") {
        for (let c = 0; c < 3; c++) {
          const ca = this.time * 2.6 + (c * Math.PI * 2) / 3;
          ctx.save();
          ctx.rotate(ca);
          ctx.translate(36, 0);
          ink(ctx, "M-5 0L0 -7L5 0L0 7Z", "#c084fc", isBloom ? "#ab55ff" : "#15132d", 1.5);
          ink(ctx, "M0 -6L4 0L0 3Z", "#fff0ff");
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }

      ctx.save();
      if (concealed(e, p)) ctx.globalAlpha *= isBloom ? 0 : 0.11;
      ctx.rotate(e.angle);

      if (this.retroV1) {
        drawRetro10Enemy(ctx, e, isBloom, this.time);
      } else if (cfg.draw) { ctx.save(); cfg.draw(ctx, e, this.time, isBloom); ctx.restore(); }
      else if (isPatrol(e.type)) {
        if (flash && !isBloom) drawHit(ctx, e, c => drawPatrol(c, e, this.time, false, drawSize));
        else drawPatrol(ctx, e, this.time, isBloom, drawSize);
      } else if (sp) {
        const half = drawSize * 0.5;
        if (e.state === "windup" || e.state === "chargeWindup" || e.state === "arming") {
          const pulse = 1 + Math.sin(this.time * 36) * (e.state === "arming" ? 0.1 : 0.05);
          ctx.scale(pulse, pulse);
        }

        if (isBloom) {
          if (sp.glowReady) {
            ctx.globalAlpha = e.isBoss ? 1.0 : 0.9;
            ctx.drawImage(sp.glow, -half, -half, drawSize, drawSize);
          }
          if (e.isBoss && (e.staggerTimer > 0 || e.enraged)) {
            ctx.globalAlpha = 0.45 + Math.sin(this.time * 24) * 0.15;
            ctx.drawImage(sp.gold, -half, -half, drawSize, drawSize);
          } else if (e.chillTimer > 0) {
            ctx.globalAlpha = 0.26;
            ctx.drawImage(sp.frost, -half, -half, drawSize, drawSize);
          }
        } else {
          if (flash) {
            ctx.drawImage(sp.white, -half, -half, drawSize, drawSize);
          } else {
            ctx.drawImage(sp.img, -half, -half, drawSize, drawSize);
            if (e.chillTimer > 0) {
              ctx.globalAlpha = 0.44;
              ctx.drawImage(sp.frost, -half, -half, drawSize, drawSize);
            }
            if (e.isBoss && (e.staggerTimer > 0 || e.enraged)) {
              ctx.save();
              ctx.globalCompositeOperation = "lighter";
              ctx.globalAlpha = 0.34 + Math.sin(this.time * 24) * 0.14;
              ctx.drawImage(sp.gold, -half, -half, drawSize, drawSize);
              ctx.restore();
            }
          }
        }
      }
      ctx.restore();

      // Bomber glowing ticking core orb
      if (e.type === "bomber" && (this.retroV1 || e.state === "arming")) {
        ctx.fillStyle = e.state === "arming" && Math.floor(this.time * 20) % 2 === 0 ? "#ffffff" : "#ff5c33";
        ctx.beginPath(); ctx.arc(0, 0, e.state === "arming" ? 8 : 5, 0, Math.PI * 2); ctx.fill();
      }

      // Execute Mark golden diamond over low-HP enemies!
      if (!isBloom && !e.isBoss && execThresh > 0 && e.hp / e.maxHp <= execThresh) {
        ctx.strokeStyle = "#f5c451";
        ctx.lineWidth = 2.4;
        const s = 9 + Math.sin(this.time * 16) * 2;
        ctx.beginPath();
        ctx.moveTo(0, -e.r - 22 - s); ctx.lineTo(s, -e.r - 22);
        ctx.lineTo(0, -e.r - 22 + s); ctx.lineTo(-s, -e.r - 22);
        ctx.closePath();
        ctx.stroke();
      }

      // 第一章敌人还没受伤也能看出敌我。伪装和隐身期间不泄露位置。
      const hostile = !isBloom && this.world?.map?.id === "city" && !this.world.save?.ch1Done &&
        (e.alert || e.fight);
      // Compact enemy HP bar + Elite affix label
      if (!isBloom && !e.isBoss && !e.disguised && !(e.veil != null && e.veil < 0.35) && !concealed(e, p) && (hostile || e.hp < e.maxHp || e.elite)) {
        const bw = e.r * 2.2;
        const barY = -Math.max(e.r + 14, drawSize * (hostile ? 0.64 : 0.42));
        if (e.elite && e.affix) {
          ctx.font = "900 10px -apple-system, sans-serif";
          ctx.textAlign = "center";
          ctx.fillStyle = e.affix.color;
          ctx.fillText(e.affix.icon ? e.affix.label : `★ ${e.affix.label}`, 0, barY - 4);
        }
        ctx.fillStyle = "rgba(6,8,14,0.88)";
        const height = hostile ? 3 : 5;
        if (hostile) ctx.fillRect(-bw * 0.5 - 1, barY - 1, bw + 2, height + 2);
        else ctx.fillRect(-bw * 0.5, barY, bw, height);
        ctx.fillStyle = e.elite ? "#f5c451" : hostile ? "#ff4962" : e.color;
        ctx.fillRect(-bw * 0.5, barY, bw * Math.max(0, e.hp / e.maxHp), height);
      }
      ctx.restore();
    }
  },

  _drawBullets(ctx, isBloom) {
    if (!this.bullets.length) return;
    // Respect the destination transform (main camera, glow pass or preview).
    const m = ctx.getTransform();
    const left = -m.e / m.a - 72, right = (ctx.canvas.width - m.e) / m.a + 72;
    const top = -m.f / m.d - 72, bottom = (ctx.canvas.height - m.f) / m.d + 72;
    ctx.save();
    for (const b of this.bullets) {
      if (b.hidden) continue; // 自己画自己的，比如飞剑
      const pad = b.r * 2;
      if (b.x < left - pad || b.x > right + pad || b.y < top - pad || b.y > bottom + pad) continue;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);

      // The tip stays on the hit circle. Only the tail shows travel direction.
      if (!this.retroV1 && !b.isChakram && !b.isWave) {
        const len = Math.min(56, Math.hypot(b.vx, b.vy) * 0.075);
        const r = b.r * (isBloom ? 1.15 : 0.78);
        ctx.fillStyle = b.gold ? "#ffd16b" : b.color;
        ctx.globalAlpha = isBloom ? 0.33 : 0.54;
        ctx.beginPath();
        ctx.moveTo(0, -r); ctx.quadraticCurveTo(-len * 0.36, -r * 0.6, -len, 0);
        ctx.quadraticCurveTo(-len * 0.36, r * 0.6, 0, r); ctx.fill();
        if (!isBloom) {
          ctx.fillStyle = "#fff5df";
          ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(-len * 0.8, 0); ctx.lineTo(0, 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      if (b.isChakram) {
        ctx.rotate(b.spin || 0);
        drawChakramWheel(ctx, b.r, b.color, isBloom);
      } else if (b.isWave) {
        // Piercing crescent sword wave!
        ctx.strokeStyle = b.color;
        ctx.lineWidth = isBloom ? 10 : 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(-8, 0, b.r + 8, -0.95, 0.95);
        ctx.stroke();
        if (!isBloom) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      } else {
        if (b.isBowArrow) drawFlyingArrow(ctx, b.color, { speed: Math.hypot(b.vx, b.vy), full: !!b.bowPerfect, bloom: isBloom }); else drawProjectile(ctx, b, isBloom);
      }
      ctx.restore();
    }
    ctx.restore();
  },
};
