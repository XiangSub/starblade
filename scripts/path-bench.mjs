// 转职的检查共用的台子（转职只有修罗有，所以默认开修罗；别的检查借用时自己传难度）：开一个服务器和浏览器，进城，给页面装上 window.T（推帧、摆敌人、打末击、接着点左键）。check-path-martial 和 check-path-fire 用
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS, only = process.env.ONLY?.split(",");
const server = createStaticServer(new URL("../", import.meta.url).pathname); await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
export const errors = [];
export const SAVE = { introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Done: true, ch1Step: 16, bought: { x: 1 }, keys: ["harbor", "market", "forge", "ice"], shrine: "market", visitedShrines: ["harbor", "market"], clock: 9000, gearOwned: ["relic_none"] };

export const enter = async (save, level = "shura") => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text()); }); page.setDefaultTimeout(80000);
  await page.addInitScript(([data, level]) => { if (!localStorage.getItem("starblade_save_v2")) localStorage.setItem("starblade_save_v2", JSON.stringify({ selectedDifficulty: level })); if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", JSON.stringify(data)); }, [save, level]);
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, { createEnemy } = await import("/src/enemies.js"), { droneStore } = await import("/src/companion.js"), { BOW_DRAW_TIME } = await import("/src/content/bow.js"); droneStore.equip("none"); g._loop = () => {}; g.audio.muted = true; w.streetEvents.update = () => {}; window.__STARBLADE_WEAPON_TINT__.add = () => {};
    const T = window.T = {
      tick: (n = 1, keep) => { for (let i = 0; i < n; i++) { keep?.(); g.hitstop = 0; g.mouseX = g.viewW - 20; g.mouseY = g.viewH / 2; g._stepPlaying(1 / 60); } },
      left: down => { g.lmbDown = g.mouseDown = down; if (down) { g.buffers.slash = 0.14; if (g.weapon.chargePrimary) g.weapon.onPrimaryDown?.(g); } else if (g.weapon.chargePrimary) g.weapon.onPrimaryUp?.(g); },
      foe: (x, more = {}) => Object.assign(createEnemy("rusher", x, 1720, 60), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, armor: false, elite: false, knockImmune: true, hp: 1e6, maxHp: 1e6, angle: Math.PI }, more),
      fresh: (...foes) => { T.left(false); g._clearInputs(); g._clearBullets(); g.barrels = []; g.enemies = foes; g.slowMoTimer = 0; g.timeScale = 1; Object.assign(p, { x: 760, y: 1720, safeX: 760, safeY: 1720, vx: 0, vy: 0, hp: p.maxHp, invuln: 0, dashTimer: 0, glide: null, slashCd: 0, comboStep: 0, comboReset: 0, riposte: 0, aimAngle: 0, spirit: null, martial: null, primeUntil: undefined, guns: null, swordArray: null, bowState: null, chainsawState: null, sawRev: null, ult: null }); if (p.sheathe) Object.assign(p.sheathe, { phase: "drawn", stow: 0, firstDrawCd: 9 }); T.tick(20); },
      // 用这把兵器打一下末击
      finish: () => {
        const id = g.weapon.id;
        if (id === "bow") { T.left(true); let n = 0; while (p.bowState.drawTime < BOW_DRAW_TIME + 0.02 && n++ < 90) T.tick(1); T.left(false); T.tick(20); return; }
        if (id === "chainsaw") { p.chainsawState.grindTime = 2.7; T.left(true); T.tick(14); T.left(false); return; }
        if (id === "pistols") p.guns.ammo = 1;
        if (id === "flyswords") p.swordArray.swords.slice(1).forEach(o => { o.state = "stuck"; });
        p.comboStep = (g.weapon.comboLen || 3) - 1; p.comboReset = 1; T.tick(1); p.comboStep = (g.weapon.comboLen || 3) - 1; p.slashCd = 0; g._trySlash(); T.tick(20);
      },
      // 接着点一下左键，是不是末击
      next: () => {
        const id = g.weapon.id, heavy = []; const offs = [g.events.on("slash", ({ attack }) => heavy.push(attack.isHeavy)), g.events.on("bow:perfect", () => heavy.push(true))];
        for (let i = 0; i < 70 && (id === "pistols" ? p.guns.reload > 0 : id === "flyswords" && !p.swordArray.swords.some(o => o.state === "ready")); i++) { if (id === "flyswords") g.buffers.slash = 0.14; T.tick(1); } // 先装好弹、收回剑
        p.slashCd = 0; T.left(true); T.tick(id === "chainsaw" ? 6 : 2); if (id === "chainsaw") heavy.push(p.chainsawState.heatMult >= 2.7); T.left(false); T.tick(3); offs.forEach(off => off?.()); return heavy[0] ?? null;
      },
    };
  });
  return page;
};
export const shot = async (page, name) => { if (!shots) return; await page.evaluate(() => { const g = window.__STARBLADE__; g._syncHud(); g._render(); }); await page.screenshot({ path: `${shots}/${name}.png` }); };

// 各项同时跑，全部跑完再一起报
export async function run(checks, done) {
  try {
    const wanted = Object.entries(checks).filter(([name]) => !only || only.includes(name)), results = await Promise.allSettled(wanted.map(([, check]) => check()));
    const bad = [...results.flatMap((o, i) => (o.status === "rejected" ? [`${wanted[i][0]}：${o.reason.message}`] : [])), ...errors];
    if (bad.length) throw Error(bad.join("\n"));
    console.log(done);
  } finally { await browser.close(); server.close(); }
}
