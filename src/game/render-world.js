import { drawWalls } from "../content/warden-wall.js";
import { drawBlink } from "../content/assassin.js";
// V0096 双通道泛光渲染、竞技场底板、预警电报与地形道具绘制（从 src/game.js 拆分）
import { drawSpreadWarning } from "../content/spread.js";
import { drawShapeCue } from "../a11y-shapes.js";
import { drawTitleScene } from "../title-scene.js";
import { drawEdgeAlerts } from "../edge-alerts.js";
import { STAGES } from "../enemies.js";
import { createDeck, drawDeck } from "../arena.js";
import { drawStrike } from "../challenges.js";
import { drawCharge } from "../riposte.js";
import { drawGuard } from "../finisher.js";
import { drawRetro10Floor } from "../world/trial-gate.js";

export const renderWorldMethods = {
  _render() {
    const ctx = this.ctx;
    const w = this.viewW, h = this.viewH;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // V0089 标题画面：雨夜屋顶、主角背对镜头望向裂渊（独立绘制的完整场景）
    if (this.mode === "title" && !this.world) {
      ctx.fillStyle = "#040711";
      ctx.fillRect(0, 0, w, h);
      drawTitleScene(ctx, w, h, this.time, this);
      ctx.restore();
      return;
    }

    // The city already paints an opaque abyss. Only clear the edges under shake.
    if (this.world) {
      ctx.fillStyle = "#060818";
      ctx.fillRect(0, 0, w, h);
    } else {
      // Deep Starlight Abyss Backdrop
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.3, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
      bg.addColorStop(0, "#0c1424");
      bg.addColorStop(0.55, "#070b14");
      bg.addColorStop(1, "#04060b");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
    }

    // World Camera Transform
    const applyCam = targetCtx => {
      targetCtx.translate(w * 0.5 + this.vfx.shakeX, h * 0.5 + this.vfx.shakeY);
      targetCtx.scale(this.camScale, this.camScale);
      targetCtx.translate(-this.camX, -this.camY);
    };

    ctx.save();
    applyCam(ctx);
    if (this.world) {
      this.world.below(ctx);
      if (this.vfx.hasDecals) {
        ctx.globalAlpha = 0.4;
        // Large world decals only need the camera rectangle, including shake.
        const rx = Math.ceil((w / 2 + 64) / this.camScale);
        const ry = Math.ceil((h / 2 + 64) / this.camScale);
        this.vfx.drawDecals(ctx, this.camX, this.camY, rx, ry);
        ctx.globalAlpha = 1;
      }
    } else {
      this._drawArenaFloor(ctx);
      this.vfx.drawDecals(ctx, this.camX, this.camY, this.arenaW, this.arenaH);
      this._drawEmbers(ctx);
    }
    this._drawHazardsAndPickups(ctx, false);
    window.__STARBLADE_SHADOWS__?.drawFloorShadows?.(ctx, this);
    this._drawTerrain(ctx, false);
    this._drawMines(ctx, false);
    drawWalls(ctx, this, false);
    this._drawTelegraphs(ctx);
    // 光先铺在地上，角色画在光的上面：再亮的战斗，人物线条也看得清（scripts/check-readable.mjs）
    const hasBloom = this.vfx.quality !== "low"; // 低画质不画泛光，整个场景就不用画两遍
    this.events.emit("draw:ground", { ctx });
    if (hasBloom) {
      this._fillBloom(applyCam);
      ctx.restore();
      this.vfx.compositeBloom(ctx, w, h);
      ctx.save();
      applyCam(ctx);
    }
    if (this.trial?.strike) drawStrike(ctx, this.trial.strike);
    if (this.mode !== "title" && this.player.riposte > 0) drawCharge(ctx, this.player, this.weapon, this.time);
    this._drawEnemies(ctx, false);
    if (this.mode !== "title") this._drawPlayer(ctx, false);
    this._drawBullets(ctx, false);
    this.events.emit("draw", { ctx: ctx, isBloom: false });
    this.vfx.drawWorldVfx(ctx, false);
    this.world?.above(ctx);
    ctx.restore();

    // Crisp World Floating Combat Callouts (drawn above bloom so always razor-sharp!)
    ctx.save();
    applyCam(ctx);
    this.vfx.drawTexts(ctx);
    drawGuard(this, ctx);
    this.events.emit("draw:overlay", { ctx });
    this.prompts.draw(ctx, this);
    ctx.restore();

    // Screen-space vignette / slow-mo / chromatic hit flash
    this.vfx.drawScreenOverlays(ctx, w, h, Math.max(0, (1 - this.timeScale) / 0.68));
    if (this.retroV1 && this.mode === "playing") {
      ctx.save();
      ctx.fillStyle = "rgba(6,12,26,0.82)";
      ctx.strokeStyle = "rgba(56,242,255,0.6)";
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(w * 0.5 - 140, 14, 280, 26, 99); ctx.fill(); ctx.stroke();
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#38f2ff"; ctx.font = '800 11.5px ui-monospace,monospace';
      ctx.fillText("怀旧终端 1.0 · 六关矢量版", w * 0.5, 27);
      ctx.restore();
    }
    this.world?.screen(ctx, w, h);
    if (this.mode === "playing") drawEdgeAlerts(ctx, w, h, this, this.time);
    ctx.restore();
  },

  _fillBloom(applyCam) {
    // Reduced-resolution neon bloom pass
    const bCtx = this.vfx.bloomCtx;
    const bw = this.vfx.bloomCanvas.width, bh = this.vfx.bloomCanvas.height;
    bCtx.setTransform(1, 0, 0, 1, 0, 0);
    bCtx.clearRect(0, 0, bw, bh);
    bCtx.save();
    bCtx.scale(this.vfx.bloomScale, this.vfx.bloomScale);
    applyCam(bCtx);
    if (this.world) this.world.shine(bCtx);
    else this._drawArenaGlowBorder(bCtx);
    this._drawHazardsAndPickups(bCtx, true);
    this._drawTerrain(bCtx, true);
    this._drawMines(bCtx, true);
    drawWalls(bCtx, this, true);
    this._drawEnemies(bCtx, true);
    if (this.mode !== "title") this._drawPlayer(bCtx, true);
    this._drawBullets(bCtx, true);
    this.events.emit("draw", { ctx: bCtx, isBloom: true });
    this.vfx.drawWorldVfx(bCtx, true);
    bCtx.restore();
  },

  _drawArenaFloor(ctx) {
    if (this.retroV1) {
      drawRetro10Floor(ctx, this.arenaW, this.arenaH, this.time);
      return;
    }
    const sector = this.trial ? 10 : this.mode === "title" ? 0 : this.stageIdx % STAGES.length;
    if (this.deck?.index !== sector) this.deck = createDeck(this.arenaW, this.arenaH, sector);
    drawDeck(ctx, this.deck, this.time);
  },

  _drawArenaGlowBorder(ctx) {
    ctx.save();
    ctx.strokeStyle = this.retroV1 ? "#38f2ff" : (this.deck?.accent || "#38f2ff");
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, this.arenaW - 8, this.arenaH - 8);
    ctx.restore();
  },

  _drawEmbers(ctx) {
    ctx.save();
    for (const em of this.embers) {
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(this.time * 2.5 + em.phase);
      ctx.fillStyle = em.color;
      ctx.beginPath();
      ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },

  _drawMines(ctx, isBloom) {
    for (const m of this.mines) {
      const pulse = 1 + Math.sin(this.time * 24) * 0.14;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.strokeStyle = "#38f2ff";
      ctx.globalAlpha = isBloom ? 0.55 : 0.42;
      ctx.lineWidth = isBloom ? 3.5 : 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath(); ctx.arc(0, 0, m.r * (1 - m.timer / 0.45 * 0.35), 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      if (isBloom) {
        ctx.fillStyle = "#38f2ff";
        ctx.globalAlpha = 0.6;
        ctx.beginPath(); ctx.arc(0, 0, 11 * pulse, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(3,6,14,0.52)";
        ctx.beginPath(); ctx.ellipse(2, 6, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
        // Bold-ink armored shock-mine casing + 4 prong spikes
        ctx.strokeStyle = "#050817"; ctx.lineWidth = 4.6;
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI * 0.5 + Math.PI * 0.25;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16); ctx.stroke();
        }
        ctx.fillStyle = "#18243b"; ctx.strokeStyle = "#050817"; ctx.lineWidth = 4.6;
        ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#38f2ff";
        ctx.beginPath(); ctx.arc(0, 0, 6.2 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(-1.5, -1.5, 2.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  },

  _drawTelegraphs(ctx) {
    ctx.save();
    for (const e of this.enemies) {
      if (e.type === "assassin" && !this.retroV1 && (e.state === "telegraph" || e.state === "windup")) {
        drawBlink(ctx, e, this.time);
        if (e.state === "telegraph") continue;
      }
      if (e.type === "spread" && !this.retroV1) {
        drawSpreadWarning(ctx, e);
      } else if (e.state === "windup" && (e.type === "rusher" || e.type === "assassin")) {
        ctx.strokeStyle = "rgba(255,59,107,0.75)";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.windupAngle) * 230, e.y + Math.sin(e.windupAngle) * 230);
        ctx.stroke();
        ctx.setLineDash([]);
        drawShapeCue(ctx, e.x + Math.cos(e.windupAngle) * 120, e.y + Math.sin(e.windupAngle) * 120, 13, "danger", "#ff5b6e", 1.8);
      } else if (e.state === "telegraph" && e.type === "assassin") {
        // Blink landing X warning reticle!
        ctx.strokeStyle = "#c084fc";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(e.targetX, e.targetY, 24, 0, Math.PI * 2);
        ctx.moveTo(e.targetX - 12, e.targetY - 12); ctx.lineTo(e.targetX + 12, e.targetY + 12);
        ctx.moveTo(e.targetX + 12, e.targetY - 12); ctx.lineTo(e.targetX - 12, e.targetY + 12);
        ctx.stroke();
        drawShapeCue(ctx, e.targetX, e.targetY, 15, "danger", "#c084fc", 1.8);
      } else if (e.state === "aim" && e.type === "warden") {
        const locked = e.stateTimer <= 0.32;
        ctx.strokeStyle = locked ? "rgba(255,255,255,0.9)" : "rgba(255,59,107,0.65)";
        ctx.lineWidth = locked ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.windupAngle) * 1400, e.y + Math.sin(e.windupAngle) * 1400);
        ctx.stroke();
      } else if (e.isBoss && e.state === "chargeWindup") {
        ctx.strokeStyle = "rgba(245,196,81,0.85)";
        ctx.lineWidth = 5;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.windupAngle) * 520, e.y + Math.sin(e.windupAngle) * 520);
        ctx.stroke();
        ctx.setLineDash([]);
        drawShapeCue(ctx, e.x + Math.cos(e.windupAngle) * 150, e.y + Math.sin(e.windupAngle) * 150, 15, "parry", "#f5c451", 2);
      } else if (e.isBoss && e.state === "slamWindup") {
        const prog = 1 - Math.max(0, e.stateTimer / 0.78);
        ctx.strokeStyle = "rgba(255,59,107,0.85)";
        ctx.fillStyle = `rgba(255,59,107,${(0.1 + prog * 0.22).toFixed(2)})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(e.x, e.y, 185, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(e.x, e.y, 185 * prog, 0, Math.PI * 2); ctx.stroke();
        drawShapeCue(ctx, e.x, e.y, 20, "danger", "#ff5b6e", 2);
      } else if (e.state === "arming" && e.type === "bomber") {
        const prog = 1 - Math.max(0, e.stateTimer / (e.armTimer || 0.78));
        ctx.strokeStyle = "#ff5c33";
        ctx.fillStyle = `rgba(255,92,51,${(0.1 + prog * 0.28).toFixed(2)})`;
        ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.arc(e.x, e.y, 122, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(e.x, e.y, 122 * prog, 0, Math.PI * 2); ctx.stroke();
        drawShapeCue(ctx, e.x, e.y, 16, "danger", "#ff5c33", 2);
      } else if (e.state === "snipe_aim") {
        const locked = e.stateTimer <= 0.30;
        ctx.strokeStyle = locked ? "#f5c451" : "rgba(56,189,248,0.75)";
        ctx.lineWidth = locked ? 3.5 : 1.6;
        ctx.setLineDash(locked ? [] : [10, 6]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.windupAngle) * 1400, e.y + Math.sin(e.windupAngle) * 1400);
        ctx.stroke();
        ctx.setLineDash([]);
        drawShapeCue(ctx, e.x + Math.cos(e.windupAngle) * 130, e.y + Math.sin(e.windupAngle) * 130, 13, "danger", locked ? "#f5c451" : "#7dd3fc", 1.8);
      } else if (e.state === "summon_windup") {
        const prog = 1 - Math.max(0, e.stateTimer / 0.85);
        ctx.strokeStyle = "#a855f7";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(e.x, e.y, 26 + prog * 54, 0, Math.PI * 2); ctx.stroke();
      } else if (e.state === "telegraph" && e.isTwinBoss) {
        ctx.strokeStyle = e.color;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(e.targetX, e.targetY, 32, 0, Math.PI * 2);
        ctx.moveTo(e.targetX - 15, e.targetY - 15); ctx.lineTo(e.targetX + 15, e.targetY + 15);
        ctx.moveTo(e.targetX + 15, e.targetY - 15); ctx.lineTo(e.targetX - 15, e.targetY + 15);
        ctx.stroke();
        drawShapeCue(ctx, e.targetX, e.targetY, 17, "danger", e.color, 1.8);
      } else if (e.isCarrier && e.state === "broadsideWindup") {
        const perp = e.laserAngle + Math.PI * 0.5;
        const ox = Math.cos(perp) * 44, oy = Math.sin(perp) * 44;
        ctx.strokeStyle = "rgba(56,242,255,0.82)";
        ctx.lineWidth = 3;
        for (const sgn of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(e.x + ox * sgn, e.y + oy * sgn);
          ctx.lineTo(e.x + ox * sgn + Math.cos(e.laserAngle) * 1400, e.y + oy * sgn + Math.sin(e.laserAngle) * 1400);
          ctx.stroke();
        }
        drawShapeCue(ctx, e.x + Math.cos(e.laserAngle) * 120, e.y + Math.sin(e.laserAngle) * 120, 15, "danger", "#38f2ff", 1.8);
      } else if (e.isBoss && e.state === "laserWindup") {
        const arms = e.phase === 3 ? 4 : 2;
        ctx.strokeStyle = "rgba(255,59,107,0.75)";
        ctx.lineWidth = 3;
        for (let k = 0; k < arms; k++) {
          const a = e.laserAngle + (k * Math.PI * 2) / arms;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x + Math.cos(a) * 1400, e.y + Math.sin(a) * 1400);
          ctx.stroke();
        }
        drawShapeCue(ctx, e.x + Math.cos(e.laserAngle) * 120, e.y + Math.sin(e.laserAngle) * 120, 15, "danger", "#ff5b6e", 1.8);
      }
      // Carrier Orbital Carpet-Bomb countdown rings
      if (e.bombTargets && e.bombTargets.length > 0) {
        for (const t of e.bombTargets) {
          const prog = 1 - Math.max(0, t.timer / (t.maxTimer || 1));
          ctx.strokeStyle = prog > 0.72 ? "#f5c451" : "rgba(255,59,107,0.85)";
          ctx.fillStyle = `rgba(255,59,107,${(0.08 + prog * 0.24).toFixed(2)})`;
          ctx.lineWidth = 2.8;
          ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(t.x, t.y, t.r * prog, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
    ctx.restore();
  },

  _drawProp() {
    // 统一使用矢量漫改粗墨描边绘制掩体柱与爆裂桶，停用旧版 3D 光栅贴图消除画风割裂
    return false;
  },

  _drawTerrain(ctx, isBloom) {
    // 1. Armored Neon Cyber Pillars (统一漫改粗墨描边 + 折面装甲六棱柱)
    for (const pl of this.pillars) {
      ctx.save();
      ctx.translate(pl.x, pl.y);
      if (this._drawProp(ctx, "pillar", pl, isBloom)) { ctx.restore(); continue; }
      const glowCol = pl.hitFlash > 0 ? "#ffffff" : "#38f2ff";
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = Math.cos(a) * pl.r, py = Math.sin(a) * pl.r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (isBloom) {
        ctx.strokeStyle = glowCol;
        ctx.lineWidth = 4.5;
        ctx.globalAlpha = pl.hitFlash > 0 ? 0.92 : 0.42;
        ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(4,7,16,0.52)";
        ctx.beginPath(); ctx.ellipse(2, 8, pl.r * 1.05, pl.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          const px = Math.cos(a) * pl.r, py = Math.sin(a) * pl.r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = pl.hitFlash > 0 ? "#e2f5ff" : "#141f36";
        ctx.fill();
        ctx.strokeStyle = "#050817";
        ctx.lineWidth = 5.2;
        ctx.stroke();
        ctx.strokeStyle = glowCol;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        // 顶部折面高光装甲盖
        ctx.fillStyle = "#223454";
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          const px = Math.cos(a) * pl.r * 0.62, py = Math.sin(a) * pl.r * 0.62;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#050817";
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = glowCol;
        ctx.beginPath(); ctx.arc(0, 0, 5.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(-1.4, -1.4, 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // 2. Volatile Plasma Explosive Barrels (统一漫改粗墨描边 + 橙金高危爆裂罐)
    for (const br of this.barrels) {
      const pulse = 0.78 + Math.sin(this.time * 7 + br.x) * 0.22;
      ctx.save();
      ctx.translate(br.x, br.y);
      if (this._drawProp(ctx, "barrel", br, isBloom, pulse)) { ctx.restore(); continue; }
      if (isBloom) {
        ctx.fillStyle = "#ff5c33";
        ctx.globalAlpha = 0.6 * pulse;
        ctx.beginPath(); ctx.arc(0, 0, br.r * 0.85, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = "rgba(4,7,16,0.5)";
        ctx.beginPath(); ctx.ellipse(2, 6, br.r * 1.05, br.r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, br.r, 0, Math.PI * 2);
        ctx.fillStyle = br.hitFlash > 0 ? "#ffffff" : "#2c131d";
        ctx.fill();
        ctx.strokeStyle = "#050817";
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = br.hitFlash > 0 ? "#ffffff" : "#ff5c33";
        ctx.lineWidth = 2.4;
        ctx.stroke();
        // 顶部警戒斜纹与高能核心
        ctx.fillStyle = "#f5c451";
        ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#050817"; ctx.lineWidth = 2; ctx.stroke();
        ctx.strokeStyle = "#ff5c33";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-9, -9); ctx.lineTo(9, 9);
        ctx.moveTo(9, -9); ctx.lineTo(-9, 9);
        ctx.stroke();
        ctx.fillStyle = "#fff8dc";
        ctx.globalAlpha = pulse;
        ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  },

  _drawHazardsAndPickups(ctx, isBloom) {
    // 1. Blaze Trail Fire Pools
    for (const hz of this.hazards) {
      const a = Math.min(1, hz.life / 0.8);
      ctx.save();
      ctx.translate(hz.x, hz.y);
      ctx.globalAlpha = a * (isBloom ? 0.65 : 0.34);
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, hz.r);
      grad.addColorStop(0, "#fff2b2");
      grad.addColorStop(0.45, "#f97316");
      grad.addColorStop(1, "rgba(255,59,107,0)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, hz.r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 2. Holo Decoy Clones
    for (const d of this.decoys) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.strokeStyle = "#38f2ff";
      ctx.globalAlpha = isBloom ? 0.7 : 0.45;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.arc(0, 0, 32 + Math.sin(this.time * 18) * 4, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      if (d.silhouette) {
        ctx.globalAlpha = isBloom ? 0.3 : 0.52;
        ctx.drawImage(d.silhouette, -192, -192, 384, 384);
      }
      ctx.restore();
    }

    // 3. Magnetic Star Shards & Emerald HP Cores (bold comic-ink faceted pickups)
    for (const pk of this.pickups) {
      ctx.save();
      ctx.translate(pk.x, pk.y);
      const bob = Math.sin(this.time * 8 + pk.x) * 2.5;
      if (!isBloom) {
        ctx.fillStyle = "rgba(3,6,14,0.48)";
        ctx.beginPath(); ctx.ellipse(0, 9, 7.5, 4, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.translate(0, bob);
      ctx.lineJoin = "round";
      if (pk.kind === "shard") {
        ctx.beginPath();
        ctx.moveTo(0, -10); ctx.lineTo(7.5, 0); ctx.lineTo(0, 10); ctx.lineTo(-7.5, 0);
        ctx.closePath();
        if (isBloom) {
          ctx.fillStyle = "#f5c451"; ctx.globalAlpha = 0.55; ctx.fill();
        } else {
          ctx.fillStyle = "#f5c451"; ctx.fill();
          ctx.lineWidth = 4; ctx.strokeStyle = "#050817"; ctx.stroke();
          ctx.fillStyle = "#fff6cf";
          ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(3.5, -1); ctx.lineTo(0, 2); ctx.lineTo(-3.5, -1); ctx.closePath(); ctx.fill();
        }
      } else {
        ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2);
        if (isBloom) {
          ctx.fillStyle = "#1ed760"; ctx.globalAlpha = 0.55; ctx.fill();
        } else {
          ctx.fillStyle = "#143025"; ctx.fill();
          ctx.lineWidth = 4.2; ctx.strokeStyle = "#050817"; ctx.stroke();
          ctx.fillStyle = "#1ed760";
          ctx.beginPath(); ctx.arc(0, 0, 6.8, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(-4.2, -1.5, 8.4, 3);
          ctx.fillRect(-1.5, -4.2, 3, 8.4);
        }
      }
      ctx.restore();
    }
  },
};
