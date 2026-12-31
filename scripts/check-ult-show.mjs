// 大招的排场：十把兵器的起手声各不相同、不爆音；每一招只有第一次停得久；打死首领时直接接上斩杀剪影，不再慢慢拉近第二遍
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-ult-show.mjs   SHOTS=<目录> 另存截图
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core"), shots = process.env.SHOTS;
const SAVE = { introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"] };
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(80000);
  await page.addInitScript(save => { if (!localStorage.getItem("starblade_adventure_v1")) localStorage.setItem("starblade_adventure_v1", JSON.stringify(save)); }, SAVE);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map && window.__STARBLADE__.audio.ctx);

  // 每一招的声音离线算出来：不爆音、听得见、兵器之间差得开
  const sounds = await page.evaluate(async () => {
    const g = window.__STARBLADE__, real = g.audio, { playUltVoice } = await import("/src/content/ults/show.js"), rate = 22050, out = {}; g._loop = () => {};
    for (const weapon of ["none", "katana", "daggers", "scythe", "lance", "chakram", "gauntlets", "anchor", "bow", "hammer", "chainsaw"]) for (const hero of weapon === "katana" ? ["kage", "shura", "yuki"] : ["kage"]) {
      const ctx = new OfflineAudioContext(1, rate * 1.6, rate), sfxGain = ctx.createGain(); sfxGain.gain.value = real.sfxGain.gain.value; sfxGain.connect(ctx.destination);
      const audio = Object.create(real, { ctx: { value: ctx }, sfxGain: { value: sfxGain }, muted: { value: false, writable: true }, playUlt: { value: Object.getPrototypeOf(real).playUlt } }); playUltVoice(audio, weapon, hero);
      const d = (await ctx.startRendering()).getChannelData(0); let peak = 0, sum = 0; for (const v of d) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
      // 按过零次数粗看每一小段有多尖，再加上每一小段有多响，当成这一招的样子
      const shape = []; for (let i = 0; i < 16; i++) { const part = d.subarray(i * 1100, (i + 1) * 1100); let cross = 0, loud = 0; for (let k = 1; k < part.length; k++) { if (part[k] * part[k - 1] < 0) cross++; loud += part[k] * part[k]; } shape.push(cross / 1100 * 4, Math.sqrt(loud / 1100)); }
      out[`${weapon} ${hero}`] = { peak, loud: Math.sqrt(sum / d.length), shape };
    }
    return out;
  });
  const names = Object.keys(sounds), far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), base = sounds["none kage"];
  for (const name of names) { assert.ok(sounds[name].peak < 1, `${name} 爆音：${sounds[name].peak.toFixed(2)}`); assert.ok(sounds[name].loud < base.loud * 2.2, `${name} 比原来响太多`); }
  const gaps = []; for (const a of names) for (const b of names) if (a < b && a.endsWith("kage") && b.endsWith("kage") && a !== "none kage" && b !== "none kage") gaps.push([far(sounds[a].shape, sounds[b].shape), `${a} / ${b}`]);
  gaps.sort((a, b) => a[0] - b[0]); assert.ok(gaps[0][0] > 0.12, `这两招听起来一样：${gaps[0]}`);

  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, w = g.world, p = g.player, out = {}, { createEnemy } = await import("/src/enemies.js"), { characterStore } = await import("/src/characters.js"), { droneStore } = await import("/src/companion.js");
    droneStore.equip("none"); g.audio.muted = true; w.story.update = () => {};
    const key = down => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code: "KeyQ", bubbles: true })), tick = () => { g.hitstop = 0; g._stepPlaying(1 / 60); };
    const ready = (weapon, hero, ...foes) => { characterStore.equip(hero); if (g.weapon.id !== weapon) g.selectWeapon(weapon); g.enemies = foes; g.barrels.length = 0; g._clearBullets(); Object.assign(p, { x: 760, y: 1720, vx: 0, vy: 0, energy: 100, invuln: 99, ult: null, slashCd: 0 }); };
    const intro = () => { key(true); tick(); key(false); tick(); let n = 0; while (p.ult && p.ult.phase !== "on" && n++ < 200) tick(); return n / 60; };
    const done = () => { let n = 0; while (p.ult && n++ < 900) tick(); };
    // 第一次停得久，第二次照旧；换了角色又是新的一招；记在存档里
    ready("hammer", "kage"); out.first = intro(); done(); ready("hammer", "kage"); out.again = intro(); done(); ready("hammer", "shura"); out.other = intro(); done(); out.seen = [...g.meta.data.ultsSeen]; out.scale = g.camScale;

    // 首领只剩一口气，大招打死他
    const lord = () => { const e = Object.assign(createEnemy("lord_harbor", 840, 1720, 1), { alert: true, state: "idle", stateTimer: 1e9, speed: 0, hp: 20 }); w.boss = e; return e; };
    const kill = cast => { const e = lord(); ready("hammer", "kage", e); cast(e); let n = 0; while (!g.finale.active && n++ < 400) tick(); if (!g.finale.active) return null; let aim = 0; while (g.finale.active && !g.finale.cutting) { tick(); aim++; } let cut = 0; while (g.finale.active && cut++ < 200) tick(); const dead = !g.enemies.includes(e); done(); w.boss = null; return { aim: aim / 60, cut: cut / 60, dead }; };
    out.byUlt = kill(() => intro()); out.bySlash = kill(e => { p.energy = 0; g.simulating = true; g.damageEnemy(e, 50, true, 0, 0, false, false, { slash: true, angle: 0 }); g.simulating = false; });
    return out;
  });
  assert.ok(r.first > 0.9 && r.first < 1.2, `第一次 ${r.first}`); assert.ok(r.again > 0.35 && r.again < 0.55, `第二次 ${r.again}`); assert.ok(r.other > 0.9, `换了角色 ${r.other}`); assert.deepEqual(r.seen, ["hammer:kage", "hammer:shura"]);
  assert.ok(r.byUlt?.dead && r.bySlash?.dead, `首领没死 ${JSON.stringify(r)}`); assert.ok(r.byUlt.aim < 0.2, `大招切过图又慢慢拉近了 ${r.byUlt.aim} 秒`); assert.ok(r.bySlash.aim > 0.4, "普通斩杀的慢动作没了"); assert.ok(Math.abs(r.byUlt.cut - r.bySlash.cut) < 0.05);
  await page.reload(); await page.waitForFunction(() => window.__STARBLADE_COMPANION__); assert.deepEqual(await page.evaluate(() => window.__STARBLADE__.meta.data.ultsSeen), r.seen, "重开页面又当成第一次");

  if (shots) {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); // 上面打死首领，剧情往前走了，拍照另开一份存档
    await page.addInitScript(save => localStorage.setItem("starblade_adventure_v1", JSON.stringify(save)), SAVE); await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
    await page.click("#btn-adventure"); await page.waitForFunction(() => window.__STARBLADE__.world?.map); await page.waitForTimeout(1500);
    for (const [weapon, hero] of [["lance", "yuki"], ["scythe", "shura"]]) {
      await page.evaluate(async ([weapon, hero]) => { const g = window.__STARBLADE__, p = g.player, { characterStore } = await import("/src/characters.js"); g._loop = () => {}; characterStore.equip(hero); g.selectWeapon(weapon); g.enemies = []; Object.assign(p, { x: 760, y: 1720, energy: 99, ult: null }); g._stepPlaying(1 / 60); }, [weapon, hero]); await page.waitForTimeout(500);
      await page.evaluate(() => { const g = window.__STARBLADE__; g.player.energy = 100; for (const type of ["keydown", "keyup"]) { window.dispatchEvent(new KeyboardEvent(type, { code: "KeyQ", bubbles: true })); g._stepPlaying(1 / 60); } for (let i = 0; i < 34; i++) g._stepPlaying(1 / 60); g._render(); }); await page.screenshot({ path: `${shots}/ult-first-${weapon}.png` });
    }
  }
  assert.deepEqual(errors, []);
  console.log(`ok 大招的排场：声音最接近的一对差 ${gaps[0][0].toFixed(2)}（${gaps[0][1]}），第一次停 ${r.first.toFixed(2)} 秒，之后 ${r.again.toFixed(2)} 秒；大招斩首领 ${r.byUlt.aim.toFixed(2)} 秒就切剪影`);
} finally { await browser.close(); server.close(); }
