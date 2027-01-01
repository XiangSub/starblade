// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-lord-techniques.mjs
// SHOTS=目录 可留 1080p 预警实拍。逐个驱动冒险首领真实 AI 和伤害判定。
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on("pageerror", e => { errors.push(e.message); console.error(e.message); });
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({
    lesson: "done", introSeen: true, ch1Plan: 2, ch1Step: 9, met: true, shrine: "harbor", visitedShrines: ["harbor"],
  })));
  await page.goto(`http://127.0.0.1:${server.address().port}/?seed=43`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.active);
  const result = await page.evaluate(async () => {
    const { lords } = await import("/src/content/lords.js");
    const { createEnemy, updateEnemyAI } = await import("/src/enemies.js");
    const { DIFFICULTIES, getDifficulty, WEAPONS } = await import("/src/weapons.js");
    const g = window.__STARBLADE__, p = g.player, w = g.world;
    g._loop = () => {}; w.skipAreaEntry();
    const types = [...lords.map(o => o.id), "boss"], check = (ok, msg) => { if (!ok) throw Error(msg); };
    const dt = 1 / 120, tick = (e, n = 1) => { for (let i = 0; i < n; i++) updateEnemyAI(e, dt, g); };
    const start = (id, diff, hp = 1, turn = 1) => {
      g.difficulty = getDifficulty(diff);
      g.vfx.clearArena(); g.hitstop = 0; w.strikes.length = 0; g.bullets.length = 0;
      Object.assign(p, { x: 970, y: 1730, vx: 0, vy: 0, hp: 100, invuln: 0, hitFlash: 0 });
      const e = createEnemy(id, 755, 1720, 1);
      Object.assign(e, { hp: e.maxHp * hp, state: "idle", stateTimer: 0, alert: true,
        phase: hp < 0.3 ? 3 : 1, turnIdx: turn, patternIdx: turn });
      w.boss = id === "boss" ? e : null; g.enemies = [e]; g.camX = 870; g.camY = 1720;
      tick(e);
      return e;
    };
    const finishBeat = e => {
      const mark = e.technique, hp = p.hp;
      const frames = Math.ceil(mark.duration / dt - 1e-8);
      tick(e, frames - 1);
      check(p.hp === hp && e.technique === mark, e.type + " 预警未结束就结算");
      tick(e);
      check(e.technique !== mark, e.type + " 预警没有结束");
    };
    let cases = 0, beats = 0;
    const signatures = new Set();
    for (const id of types) {
      for (const { id: diff } of DIFFICULTIES) {
        const key = id + "/" + diff;
        const first = start(id, diff, 1, 0);
        check(first.state !== "technique", key + " 抢掉开场招式");
        if (id !== "boss") check(first.move === first.def.phases[0][0], key + " 开场招式变了");
        const e = start(id, diff);
        cases++;
        if (diff === "normal") {
          check(e.state !== "technique", key + " 标准难度新增攻击");
          if (id !== "boss") check(e.move === e.def.phases[0][1], key + " 标准顺序改变");
          continue;
        }
        const length = diff === "hard" ? 1 : 2;
        check(e.technique.moves.length === length, key + " 连段数错误");
        for (let i = 0; i < length; i++) {
          check(e.technique.index === i && e.technique.duration >= 0.85, key + " 跳过预警");
          g._render(); finishBeat(e); beats++;
        }
        check(e.state === "idle" && e.stateTimer > 0.9, key + " 没有收招空当");
        e.stateTimer = 0; tick(e);
        check(e.state !== "technique", key + " 重复起手");
        const low = start(id, diff, 0.14, 0);
        if (diff === "shura") {
          check(low.lastStand && low.technique.moves.length === 3, key + " 缺少修罗绝技");
          signatures.add(low.technique.moves.join("/"));
          for (let i = 0; i < 3; i++) { g._render(); finishBeat(low); beats++; }
        } else check(!low.lastStand, key + " 错误触发修罗绝技");
        const interrupted = start(id, diff);
        interrupted.staggerTimer = 1; tick(interrupted, 90);
        check(p.hp === 100 && interrupted.state !== "technique", key + " 破防后仍出手");
      }
    }
    const cut = start("lord_harbor", "hard");
    p.x -= 100; finishBeat(cut);
    check(p.hp === 100, "横斩在预警后仍追踪玩家");
    const cross = start("lord_park", "hard");
    let calls = 0;
    const damage = g.damagePlayer;
    g.damagePlayer = function(...args) { calls++; return damage.apply(this, args); };
    finishBeat(cross); g.damagePlayer = damage;
    check(calls === 1 && p.hp === 80, "交叉点伤害没有正确结算");
    const ring = start("lord_ice", "hard"); finishBeat(ring);
    check(p.hp === 100, "环心不是安全区");
    const lost = start("lord_forge", "nightmare"); lost.lost = 1; tick(lost);
    check(!lost.technique && p.hp === 100, "脱战后仍有落锤");
    const summon = start("lord_mirror", "shura", 1, 0);
    summon.caller = 42; summon.state = "idle"; summon.stateTimer = 0; tick(summon);
    check(!summon.technique, "召唤来的镜像也在连放绝技");
    const changed = start("lord_forge", "hard");
    changed.hp = changed.maxHp / 2; tick(changed);
    check(changed.phase === 2 && !changed.technique, "切阶段残留旧预警");
    const arena = start("boss", "shura", 1, 0);
    w.boss = null; arena.stateTimer = 0; arena.state = "idle"; tick(arena);
    check(!arena.technique, "王座之外的巨像也改了招式");

    // 以正常出招顺序推进，不指定轮次。验证第一章首领能自然起手、收招并继续原招式。
    for (const id of ["lord_harbor", "lord_market", "lord_forge"]) {
      const e = start(id, "nightmare", 1, 0);
      let landed = false;
      for (let i = 0; i < 1200; i++) {
        tick(e);
        if (e.technique) landed = true;
        if (landed && e.turnIdx === 2) break;
      }
      check(landed && e.turnIdx === 2 && e.move === e.def.phases[0][1], id + " 变招破坏原招式顺序");
    }

    // 在雨港用每一把武器实走九种预警。先留 300 毫秒反应时间，全程不用冲刺、格挡或无敌。
    const routes = [
      ["lord_harbor", "cut", "KeyD"], ["lord_prison", "track", "KeyW"],
      ["lord_metro", "rails"], ["lord_park", "cross", "KeyD"],
      ["lord_forge", "hammer", "KeyD"], ["lord_wreck", "pulse", "KeyD"],
      ["lord_ice", "seal"], ["lord_market", "traps"], ["lord_mirror", "fan", "KeyW"],
    ];
    const press = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true }));
    let walks = 0;
    g.barrels = []; w.drops = []; g.keys.clear(); g.duelIntro?.hide();
    for (const weapon of WEAPONS) {
      g.selectWeapon(weapon.id);
      for (const [id, move, code] of routes) {
        const e = start(id, "hard");
        check(e.technique.moves[0] === move, id + " 变招不匹配");
        const key = weapon.id + "/" + move;
        const startHp = p.hp;
        for (let frame = 0; frame < 180 && e.state === "technique"; frame++) {
          if (code && frame === 36) press(code, true);
          if (code && (Math.abs(p.x - 970) >= 140 || Math.abs(p.y - 1730) >= 95)) press(code, false);
          g._stepPlaying(dt);
          check(p.hp === startHp && p.invuln === 0 && !p.dashTimer, key + " 安全位置受伤或触发免伤");
        }
        if (code) press(code, false);
        check(e.state === "idle" && !e.technique && e.hp > 0, key + " 技能未正常收招");
        if (code) check(Math.hypot(p.x - 970, p.y - 1730) > 70, key + " 没有走动");
        walks++;
      }
    }
    g.selectWeapon("katana");
    window.preview = (id, diff, index) => {
      const e = start(id, diff, 0.14);
      for (let i = 0; i < index; i++) finishBeat(e);
      p.hp = 100; p.hitFlash = 0; g.vfx.clearArena();
      tick(e, 74); g.currentBossName = e.def?.name || "星渊巨像";
      g._syncHud(); g.duelIntro?.hide(); g._render();
    };
    return { cases, beats, walks, weapons: WEAPONS.length, moves: routes.length, distinct: signatures.size, frameErrors: g.frameErrorCount || 0 };
  });
  console.log(result);
  assert.equal(result.cases, 68); assert.equal(result.distinct, 17);
  assert.equal(result.walks, result.weapons * result.moves); assert.equal(result.frameErrors, 0);
  if (shots) {
    mkdirSync(shots, { recursive: true });
    for (const [id, i] of [["lord_harbor", 0], ["lord_market", 0], ["lord_forge", 1], ["lord_ice", 0], ["boss", 2]]) {
      await page.evaluate(([id, i]) => window.preview(id, "shura", i), [id, i]);
      await page.screenshot({ path: `${shots}/${id}.png` });
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  server.close();
}
