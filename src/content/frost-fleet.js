// V0121–V0130 霜械舰队敌人注册表（接入 src/registry.js，原生兼容 createEnemy 与全模式）
import { random } from "../rng.js";
import { FROST_FLEET_ART } from "./frost-fleet-art.js";

const go = (e, angle, speed, dt, grip = 4.5) => {
  e.vx += (Math.cos(angle) * speed - e.vx) * Math.min(1, dt * grip);
  e.vy += (Math.sin(angle) * speed - e.vy) * Math.min(1, dt * grip);
};
const brake = (e, dt, k = 6) => {
  e.vx *= Math.exp(-k * dt);
  e.vy *= Math.exp(-k * dt);
};
const set = (e, state, time) => { e.state = state; e.stateTimer = time; };

const makeFleet = (id, size, stats, color) => ({
  id, size,
  draw: FROST_FLEET_ART[id],
  create: ({ base, scale, spdMult, opts }) => {
    const m = opts.mini ? 0.55 : 1;
    const hp = Math.round(stats.hp * scale * m);
    return {
      ...base,
      r: Math.round(stats.r * (opts.mini ? 0.72 : 1)),
      hp, maxHp: hp,
      speed: stats.speed * spdMult,
      color,
      score: stats.score,
      shardDrop: stats.drop,
      side: random() < 0.5 ? -1 : 1,
      driftPhase: random() * Math.PI * 2,
      ...(stats.extra || {}),
    };
  },
});

export const FROST_FLEET_FOES = [
  // V0121 冰棱水母：飘着走，周期性垂落冰棱，落地形成可以砍碎的冰棱路障
  {
    ...makeFleet("icicle_jelly", 86, {
      r: 20, hp: 86, speed: 112, score: 250, drop: 5,
      extra: { floating: true, frostFleet: true, dropCd: 1.5 },
    }, "#7dd3fc"),
    name: "垂棱水母",
    update(e, dt, g, { dist, toPlayer }) {
      const t = Number(g.time) || 0;
      const sway = Math.sin(t * 2.1 + (e.driftPhase || 0)) * 0.65;
      e.angle = toPlayer;

      if (e.state === "idle") {
        // V0130 舰队协同：当狙击手与犀兽同场时，水母主动飞向「狙击手与玩家之间」构筑冰棱掩体！
        const ord = e.coopOrder?.role === "build_cover" ? e.coopOrder : null;
        if (ord) {
          const toCov = Math.atan2(ord.targetY - e.y, ord.targetX - e.x);
          const dCov = Math.hypot(ord.targetX - e.x, ord.targetY - e.y);
          if (dCov > 26) go(e, toCov, e.speed * 1.35, dt, 4.4);
          else go(e, toPlayer + Math.PI * 0.5 * (e.side || 1), e.speed * 0.55, dt, 3.5);
          if (e.stateTimer <= 0 && !ord.hasCover && dCov < 180) {
            set(e, "windup", 0.50);
            e.windupAngle = toPlayer;
            e.dropTargetX = ord.targetX;
            e.dropTargetY = ord.targetY;
            g.vfx?.addRing?.(e.x, e.y - 8, 44, "#7dd3fc", 3, 0.3);
          } else if (e.stateTimer <= 0 && ord.hasCover && dist < 560) {
            // 已有主掩体时在侧翼补第二枚掩体扩展防线
            set(e, "windup", 0.58);
            e.windupAngle = toPlayer;
            e.dropTargetX = Math.max(48, Math.min((g.arenaW || 1600) - 48, ord.targetX + (e.side || 1) * 52));
            e.dropTargetY = Math.max(48, Math.min((g.arenaH || 900) - 48, ord.targetY + 24));
            g.vfx?.addRing?.(e.x, e.y - 8, 44, "#7dd3fc", 3, 0.3);
          }
          return;
        }
        // 漂浮游走：保持 180..270px 中距离优雅环绕漂移
        const desired = dist < 175 ? toPlayer + Math.PI + sway * 0.6
          : dist > 275 ? toPlayer + sway * 0.5
          : toPlayer + (Math.PI * 0.5) * (e.side || 1) + sway * 0.4;
        go(e, desired, e.speed, dt, 3.2);
        if (e.stateTimer <= 0 && dist < 560) {
          set(e, "windup", 0.62);
          e.windupAngle = toPlayer;
          // 选定水母与玩家之间的落棱位置（造掩体/封走位）
          const p = g.player;
          const midX = e.x + (p.x - e.x) * 0.42;
          const midY = e.y + (p.y - e.y) * 0.42;
          e.dropTargetX = Math.max(48, Math.min((g.arenaW || 1600) - 48, midX));
          e.dropTargetY = Math.max(48, Math.min((g.arenaH || 900) - 48, midY));
          g.vfx?.addRing?.(e.x, e.y - 8, 44, "#7dd3fc", 3, 0.3);
        }
      } else if (e.state === "windup") {
        // 蓄力垂落冰棱：缓慢飘向落点上方，地面亮起预警圆
        const tx = e.dropTargetX ?? e.x;
        const ty = e.dropTargetY ?? e.y;
        const a = Math.atan2(ty - e.y, tx - e.x);
        const d = Math.hypot(tx - e.x, ty - e.y);
        if (d > 24) go(e, a, e.speed * 1.15, dt, 4.0);
        else brake(e, dt, 6);
        if (e.stateTimer <= 0) {
          const ff = typeof window !== "undefined" ? window.__STARBLADE_FROST_FLEET__ : null;
          ff?.dropIcicle?.(e.x, e.y, e);
          set(e, "idle", 2.35);
          e.side = -(e.side || 1);
        }
      } else {
        brake(e, dt, 5);
        if (e.stateTimer <= 0) set(e, "idle", 1.2);
      }
    },
  },

  // V0122 破冰犀兽：直线冲撞留下一条冰道，撞墙/柱/冰障后翻倒 2.0 秒露出脆弱腹部（承伤 ×2）
  {
    ...makeFleet("frost_rhino", 104, {
      r: 25, hp: 175, speed: 96, score: 340, drop: 7,
      extra: { armor: true, frostFleet: true, bellyExposed: false, flippedTimer: 0, trackAcc: 0 },
    }, "#60a5fa"),
    name: "霜械犀兽",
    update(e, dt, g, { dist, toPlayer }) {
      const ff = typeof window !== "undefined" ? window.__STARBLADE_FROST_FLEET__ : null;

      // 翻倒 2.0 秒状态：完全不能攻击，暴露腹部弱点承受 2.0x 伤害！
      if (e.state === "flipped" || (e.flippedTimer || 0) > 0) {
        e.flippedTimer = Math.max(0, (e.flippedTimer || 0) - dt);
        e.bellyExposed = e.flippedTimer > 0;
        brake(e, dt, 7);
        if (e.flippedTimer <= 0) {
          e.bellyExposed = false;
          set(e, "idle", 0.95);
        }
        return;
      }

      if (e.state === "idle") {
        e.bellyExposed = false;
        const ord = e.coopOrder?.role === "herd_player" ? e.coopOrder : null;
        if (ord) {
          // V0130 舰队协同：破冰犀兽主动拉到狙击线侧翼，再朝玩家偏杀伤区方向发起「赶人冲撞」！
          const dFlank = Math.hypot(ord.flankX - e.x, ord.flankY - e.y);
          if (dFlank > 78) {
            const toFlank = Math.atan2(ord.flankY - e.y, ord.flankX - e.x);
            e.angle = toFlank;
            go(e, toFlank, e.speed * 1.4, dt, 4.5);
          } else {
            e.angle = ord.herdAngle;
            brake(e, dt, 5);
          }
          if (e.stateTimer <= 0 && dist < 560) {
            set(e, "windup", 0.56);
            e.windupAngle = ord.herdAngle;
            e.angle = ord.herdAngle;
            e._isCoopHerd = true;
            g.audio?.playWarning?.();
            g.events?.emit?.("frost:coop_rhino_herd", { rhino: e, angle: ord.herdAngle });
          }
          return;
        }
        e.angle = toPlayer;
        if (dist > 200) go(e, toPlayer, e.speed, dt, 3.8);
        else go(e, toPlayer + (e.side || 1) * 0.9, e.speed * 0.7, dt, 3.5);
        if (e.stateTimer <= 0 && dist < 560) {
          set(e, "windup", 0.62);
          e.windupAngle = toPlayer;
          e.angle = toPlayer;
          e._isCoopHerd = false;
          g.audio?.playWarning?.();
        }
      } else if (e.state === "windup") {
        brake(e, dt, 10);
        // 前半段略微微调瞄准（协同赶人冲撞严格锁定侧翼驱赶角！），后 0.25s 锁定直线方便玩家引诱撞墙！
        if (e.stateTimer > 0.25 && !e._isCoopHerd) e.windupAngle = toPlayer;
        e.angle = e.windupAngle;
        if (e.stateTimer <= 0) {
          set(e, "lunge", 1.15);
          e.trackAcc = 0;
          e.vx = Math.cos(e.windupAngle) * 620;
          e.vy = Math.sin(e.windupAngle) * 620;
          g.audio?.playDash?.(false);
          g.vfx?.spawnSparks?.(e.x, e.y, 14, "#bae6fd", e.windupAngle + Math.PI, 0.9, 120, 300);
        }
      } else if (e.state === "lunge") {
        const ang = e.windupAngle ?? e.angle;
        const spd = 620;
        e.vx = Math.cos(ang) * spd;
        e.vy = Math.sin(ang) * spd;
        e.angle = ang;

        // 1) 沿冲撞直线留下连续紧密的持久滑冰道！
        e.trackAcc = (e.trackAcc || 0) + spd * dt;
        if (e.trackAcc >= 20) {
          e.trackAcc = 0;
          ff?.addIceTrack?.(e.x, e.y, ang, e.id);
        }

        // 2) 检测撞击边界墙、城市建筑墙、竞技场光柱或冰棱路障 -> 翻倒 2.0 秒露出腹部！
        const nx = e.x + e.vx * dt * 1.4;
        const ny = e.y + e.vy * dt * 1.4;
        const pad = (e.r || 25) + 18;
        let hitObstacle = nx <= pad || nx >= (g.arenaW || 1600) - pad || ny <= pad || ny >= (g.arenaH || 900) - pad;
        if (!hitObstacle && g.world?.map?.walkable && !g.world.map.walkable(nx, ny, e.r || 25)) {
          hitObstacle = true;
        }
        if (!hitObstacle && Array.isArray(g.pillars)) {
          for (const pl of g.pillars) {
            if (Math.hypot(nx - pl.x, ny - pl.y) <= (pl.r || 26) + (e.r || 25) + 4) {
              hitObstacle = true;
              pl.hitFlash = 0.3;
              break;
            }
          }
        }
        if (!hitObstacle && ff?.barricades?.length) {
          for (const bar of ff.barricades.slice()) {
            if (Math.hypot(nx - bar.x, ny - bar.y) <= bar.r + (e.r || 25) + 4) {
              hitObstacle = true;
              ff.damageBarricade(bar, 999, false);
              break;
            }
          }
        }

        if (hitObstacle) {
          ff?.flipRhino?.(e, ang);
          return;
        }
        if (e.stateTimer <= 0) {
          set(e, "idle", 1.25);
          e.side = -(e.side || 1);
        }
      } else {
        brake(e, dt, 6);
        if (e.stateTimer <= 0) set(e, "idle", 1.0);
      }
    },
  },

  // V0123 冷凝喷射兵：扇形冻气持续大幅降体温，绕后打爆背后的液氮储罐会瞬间全冻周围同伴
  {
    ...makeFleet("cryo_sprayer", 92, {
      r: 20, hp: 112, speed: 98, score: 310, drop: 6,
      extra: {
        frostFleet: true,
        tankHp: 46,
        tankMaxHp: 46,
        tankExploded: false,
        sprayRange: 245,
        sprayHalfArc: 0.48,
        sprayTickAcc: 0,
      },
    }, "#38bdf8"),
    name: "冷凝喷射兵",
    update(e, dt, g, { dist, toPlayer }) {
      const p = g.player;
      const turn = (target, rate) => {
        let d = target - e.angle;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        e.angle += Math.max(-rate * dt, Math.min(rate * dt, d));
      };

      if (e.state === "idle") {
        turn(toPlayer, 4.2);
        if (dist > 205) go(e, toPlayer, e.speed, dt, 4.0);
        else if (dist < 120) go(e, toPlayer + Math.PI, e.speed * 0.65, dt, 4.0);
        else go(e, toPlayer + Math.PI * 0.5 * (e.side || 1), e.speed * 0.45, dt, 3.5);
        if (e.stateTimer <= 0 && dist < 290 && !e.tankExploded) {
          set(e, "windup", 0.52);
          e.windupAngle = toPlayer;
          e.angle = toPlayer;
          g.audio?.playWarning?.();
        }
      } else if (e.state === "windup") {
        brake(e, dt, 8);
        turn(toPlayer, 2.2);
        e.windupAngle = e.angle;
        if (e.stateTimer <= 0) {
          set(e, "spray", 1.65);
          e.sprayTickAcc = 0;
        }
      } else if (e.state === "spray") {
        brake(e, dt, 8);
        // 喷射期间转身很慢，鼓励玩家冲刺绕后打爆储罐！
        turn(toPlayer, 1.05);
        e.windupAngle = e.angle;

        // 检测玩家是否在扇形冻气锥内 -> 持续快速降低体温 + 轻度寒霜刺痛
        const dP = Math.hypot(p.x - e.x, p.y - e.y);
        let diff = Math.atan2(p.y - e.y, p.x - e.x) - e.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (dP <= (e.sprayRange || 245) + (p.r || 15) && Math.abs(diff) <= (e.sprayHalfArc || 0.48)) {
          g.events?.emit?.("player:frost_hit", { amount: 28 * dt, reason: "cryo_spray" });
          e.sprayTickAcc = (e.sprayTickAcc || 0) + dt;
          if (e.sprayTickAcc >= 0.48) {
            e.sprayTickAcc = 0;
            g.damagePlayer?.(6, e.x, e.y);
          }
        }

        if (e.stateTimer <= 0 || e.tankExploded) {
          set(e, "idle", 1.35);
          e.side = -(e.side || 1);
        }
      } else {
        brake(e, dt, 6);
        if (e.stateTimer <= 0) set(e, "idle", 1.0);
      }
    },
  },

  // V0124 霜镜狙击手：寻找或投射冰镜面，瞄准时画出整条两段折线预警，开火后子弹经冰墙/冰镜折射一次射向主角！
  {
    ...makeFleet("frost_sniper", 90, {
      r: 18, hp: 92, speed: 108, score: 330, drop: 6,
      extra: { frostFleet: true, snipePlan: null },
    }, "#a5f3fc"),
    name: "霜镜狙击手",
    update(e, dt, g, { dist, toPlayer }) {
      const ff = typeof window !== "undefined" ? window.__STARBLADE_FROST_FLEET__ : null;
      const p = g.player;

      if (e.state === "idle") {
        e.snipePlan = null;
        e.angle = toPlayer;
        // V0130 舰队协同：狙击手自动退守到水母冰棱掩体背后锚点占位，站稳后立即架枪折线瞄准！
        const ord = e.coopOrder?.role === "take_cover" ? e.coopOrder : null;
        // 还没有掩体时，太远照样靠近，被贴身照样后退，不会站着发呆
        if (ord && (ord.hasCover || (dist > 240 && dist < 600))) {
          const dAnc = Math.hypot(ord.anchorX - e.x, ord.anchorY - e.y);
          if (dAnc > 28) {
            go(e, Math.atan2(ord.anchorY - e.y, ord.anchorX - e.x), e.speed * 1.35, dt, 4.8);
          } else {
            brake(e, dt, 7);
          }
          if (e.stateTimer <= 0 && dist < 660 && dAnc <= 78) {
            set(e, "snipe_aim", 0.92);
            e.snipePlan = ff?.planSniperBankShot?.(e, p) || null;
            if (e.snipePlan) e.angle = e.snipePlan.inAngle;
            g.audio?.playWarning?.();
          }
          return;
        }
        if (dist < 270) go(e, toPlayer + Math.PI + (e.side || 1) * 0.4, e.speed, dt, 4.0);
        else if (dist > 440) go(e, toPlayer, e.speed, dt, 3.8);
        else go(e, toPlayer + Math.PI * 0.5 * (e.side || 1), e.speed * 0.6, dt, 3.5);
        if (e.stateTimer <= 0 && dist < 640) {
          set(e, "snipe_aim", 0.96);
          e.snipePlan = ff?.planSniperBankShot?.(e, p) || null;
          if (e.snipePlan) e.angle = e.snipePlan.inAngle;
          g.audio?.playWarning?.();
        }
      } else if (e.state === "snipe_aim") {
        brake(e, dt, 10);
        // 前 0.64s 随玩家微调折线瞄准，最后 0.32s 锁定折线给玩家公平躲避/弹反窗口！
        if (e.stateTimer > 0.32 || !e.snipePlan) {
          e.snipePlan = ff?.planSniperBankShot?.(e, p, e.snipePlan) || e.snipePlan;
        }
        if (e.snipePlan) {
          e.snipePlan.locked = e.stateTimer <= 0.32;
          e.angle = e.snipePlan.inAngle;
        }
        if (e.stateTimer <= 0) {
          ff?.fireSniperBankShot?.(e, e.snipePlan);
          e.snipePlan = null;
          set(e, "idle", 1.75);
          e.side = -(e.side || 1);
        }
      } else {
        e.snipePlan = null;
        brake(e, dt, 6);
        if (e.stateTimer <= 0) set(e, "idle", 1.0);
      }
    },
  },

  // V0125 诱灯鱼：伪装成星尘掉落静卧不动（地面异形大鱼阴影是唯一破绽），主角靠近 108px 才骤然张口伏击！
  {
    ...makeFleet("frost_angler", 92, {
      r: 20, hp: 102, speed: 205, score: 320, drop: 7,
      extra: { frostFleet: true, disguised: true, ambushRadius: 108, reLureTimer: 0 },
    }, "#38f2ff"),
    name: "诱灯鱼",
    update(e, dt, g, { dist, toPlayer }) {
      const ff = typeof window !== "undefined" ? window.__STARBLADE_FROST_FLEET__ : null;

      // 伪装潜伏态：纹丝不动像一颗星尘掉落，只有靠近 108px（或被玩家提前识破砍中）才骤然张口现形！
      if (e.disguised) {
        brake(e, dt, 14);
        e.angle = 0; // 保持星尘竖直正菱形不乱转！
        if (dist <= (e.ambushRadius || 108)) {
          ff?.triggerAnglerAmbush?.(e, toPlayer, false);
        }
        return;
      }

      if (e.state === "windup") {
        brake(e, dt, 9);
        e.angle = e.windupAngle ?? toPlayer;
        if (e.stateTimer <= 0) {
          set(e, "lunge", 0.30);
          e.vx = Math.cos(e.angle) * 580;
          e.vy = Math.sin(e.angle) * 580;
          g.audio?.playSlash?.(1, 0);
          g.vfx?.spawnSparks?.(e.x, e.y, 12, "#38f2ff", e.angle, 0.8, 130, 310);
        }
      } else if (e.state === "lunge") {
        if (e.stateTimer <= 0) {
          set(e, "idle", 0.95);
        }
      } else {
        // 现形后高速扑咬追击；若玩家拉远超过 420px 超过 3 秒会重新潜伏伪装！
        e.angle = toPlayer;
        go(e, toPlayer + Math.sin((g.time || 0) * 3.5 + (e.driftPhase || 0)) * 0.35, e.speed, dt, 5.2);
        if (dist < 175 && e.stateTimer <= 0) {
          set(e, "windup", 0.32);
          e.windupAngle = toPlayer;
          g.audio?.playWarning?.();
        }
        if (dist > 420) {
          e.reLureTimer = (e.reLureTimer || 0) + dt;
          if (e.reLureTimer >= 3.0) {
            e.reLureTimer = 0;
            e.disguised = true;
            set(e, "idle", 0.5);
          }
        } else {
          e.reLureTimer = 0;
        }
      }
    },
  },

  // V0126 冰壳寄居蟹：正面免疫（需弹反掀翻或绕后打掉壳）；壳被打飞后惊慌狂奔去抢其他带壳同伴的壳！
  {
    ...makeFleet("frost_hermit", 98, {
      r: 24, hp: 148, speed: 96, score: 350, drop: 7,
      extra: { frostFleet: true, armor: true, hasShell: true, shellHp: 44, shellMaxHp: 44, stealTargetId: null },
    }, "#7fd8ff"),
    name: "冰壳寄居蟹",
    update(e, dt, g, { dist, toPlayer }) {
      const ff = typeof window !== "undefined" ? window.__STARBLADE_FROST_FLEET__ : null;
      const turn = (target, rate) => {
        let d = target - e.angle;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        e.angle += Math.max(-rate * dt, Math.min(rate * dt, d));
      };

      // 无壳状态：不顾一切高移速冲向附近带壳/有甲同伴或掉落冰壳，把别人的壳抢过来套上！
      if (!e.hasShell) {
        const donor = ff?.findShellDonor?.(e);
        if (donor) {
          e.state = "steal_shell";
          const toDonor = Math.atan2(donor.y - e.y, donor.x - e.x);
          e.angle = toDonor;
          go(e, toDonor, e.speed * 1.65, dt, 6.5);
          const reach = (e.r || 24) + (donor.r || 20) + 14;
          if (Math.hypot(donor.x - e.x, donor.y - e.y) <= reach) {
            ff.completeShellSteal(e, donor);
          }
          return;
        }
        // 周围实在没壳可抢时惊慌远离玩家
        e.state = "idle";
        const flee = toPlayer + Math.PI;
        e.angle = flee;
        go(e, flee, e.speed * 1.35, dt, 5.0);
        return;
      }

      // 有壳态：稳步转身用正面厚重冰盾正对玩家（转身适中以便玩家冲刺绕后，扑击时可弹反掀翻！）
      if (e.state === "idle") {
        turn(toPlayer, 2.2);
        go(e, e.angle, e.speed, dt, 4.0);
        if (dist < 195 && e.stateTimer <= 0) {
          set(e, "windup", 0.56);
          e.windupAngle = toPlayer;
          g.audio?.playWarning?.();
        }
      } else if (e.state === "windup") {
        brake(e, dt, 9);
        e.angle = e.windupAngle ?? toPlayer;
        if (e.stateTimer <= 0) {
          set(e, "lunge", 0.34);
          e.vx = Math.cos(e.angle) * 470;
          e.vy = Math.sin(e.angle) * 470;
        }
      } else if (e.state === "lunge") {
        if (e.stateTimer <= 0) set(e, "idle", 1.45);
      } else {
        brake(e, dt, 6);
        if (e.stateTimer <= 0) set(e, "idle", 1.0);
      }
    },
  },

  // V0127 雪暴幽灵群：成群在雪雾里高速掠过，单只极脆(HP=24 一刀碎)，平时近乎隐身(veil=0.14)，只在出手瞬间骤然显形(veil=1.0)！
  {
    ...makeFleet("snow_wraith", 72, {
      r: 14, hp: 24, speed: 245, score: 130, drop: 2,
      extra: { frostFleet: true, floating: true, veil: 0.14, materialized: false, strikeDelay: 0.9 },
    }, "#c4e7ff"),
    name: "雪暴幽灵",
    update(e, dt, g, { dist, toPlayer }) {
      const t = Number(g.time) || 0;
      const phase = e.driftPhase || 0;

      if (e.state === "idle") {
        // 雪雾潜行掠过：隐身(veil->0.14)，成群环绕玩家高速游走并留雪雾尾迹
        e.materialized = false;
        e.veil = Math.max(0.14, (e.veil ?? 0.14) - dt * 3.8);
        const orbitAng = toPlayer + (dist > 235 ? 0.52 : dist < 135 ? 2.15 : 1.38) * (e.side || 1) + Math.sin(t * 2.8 + phase) * 0.25;
        go(e, orbitAng, e.speed, dt, 5.2);
        e.angle = Math.atan2(e.vy || 0, e.vx || 1);

        if (e.stateTimer <= 0 && dist < 290) {
          set(e, "windup", 0.38);
          e.windupAngle = toPlayer;
          e.angle = toPlayer;
          e.materialized = true;
          e.veil = 1.0; // 出手瞬间骤然显形！
          g.audio?.playWarning?.();
          g.vfx?.addRing?.(e.x, e.y, 44, "#c4e7ff", 3, 0.22);
          g.events?.emit?.("frost:wraith_reveal", { enemy: e });
        }
      } else if (e.state === "windup") {
        e.materialized = true;
        e.veil = 1.0;
        brake(e, dt, 10);
        e.angle = e.windupAngle ?? toPlayer;
        if (e.stateTimer <= 0) {
          set(e, "lunge", 0.26);
          e.vx = Math.cos(e.angle) * 610;
          e.vy = Math.sin(e.angle) * 610;
          g.audio?.playSlash?.(0, 0);
          g.vfx?.spawnSparks?.(e.x, e.y, 8, "#e0f7ff", e.angle, 0.65, 140, 290);
        }
      } else if (e.state === "lunge") {
        e.materialized = true;
        e.veil = 1.0;
        if (e.stateTimer <= 0) {
          set(e, "idle", 1.1 + (phase % 0.6));
          e.materialized = false;
          e.side = -(e.side || 1);
        }
      } else {
        e.materialized = false;
        brake(e, dt, 6);
        if (e.stateTimer <= 0) set(e, "idle", 0.8);
      }
    },
  },

  // V0128 冬眠舱：定时解冻放出霜械援军；提前砍碎能直接少打一波，但破舱会泄漏持久寒霜冻气云持续降体温！
  {
    ...makeFleet("cryo_pod", 104, {
      r: 26, hp: 96, speed: 0, score: 260, drop: 6,
      extra: {
        frostFleet: true,
        stationary: true,
        thawDuration: 6.0,
        thawTimer: 6.0,
        thawedOut: false,
        spawnTypes: ["cryo_sprayer", "frost_hermit"],
        steamAcc: 0,
      },
    }, "#38f2ff"),
    name: "冬眠舱",
    update(e, dt, g) {
      e.vx = 0;
      e.vy = 0;
      e.angle = 0;
      if (e.thawedOut) return;
      e.thawTimer = Math.max(0, (e.thawTimer ?? 6.0) - dt);

      // 临近解冻时高频喷出预警寒气环
      e.steamAcc = (e.steamAcc || 0) + dt;
      const steamInterval = e.thawTimer <= 2.0 ? 0.35 : 0.95;
      if (e.steamAcc >= steamInterval) {
        e.steamAcc = 0;
        g.vfx?.addRing?.(e.x, e.y, e.thawTimer <= 2.0 ? 64 : 46, e.thawTimer <= 2.0 ? "#ffd166" : "#7dd3fc", 2.2, 0.28);
      }

      if (e.thawTimer <= 0) {
        const ff = typeof window !== "undefined" ? window.__STARBLADE_FROST_FLEET__ : null;
        ff?.thawCryoPod?.(e);
      }
    },
  },
];
