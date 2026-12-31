// 换装备只改血量上限：满血还是满血，受伤的一点不回，来回换多少次属性都一样
// NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-gear-swap.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createStaticServer } from "../server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright-core");
const server = createStaticServer(new URL("../", import.meta.url).pathname);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] }), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", e => errors.push(e.message)); page.setDefaultTimeout(60000);
  await page.addInitScript(() => localStorage.setItem("starblade_adventure_v1", JSON.stringify({ introSeen: true, lesson: "done", met: true, ch1Plan: 2, ch1Step: 9, ch1Fights: ["first_fight", "docks", "lantern", "duelist", "guards"] })));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.__STARBLADE_COMPANION__);
  await page.click("#btn-adventure");
  await page.waitForFunction(() => window.__STARBLADE__.world?.map);
  const r = await page.evaluate(async () => {
    const g = window.__STARBLADE__, p = g.player, gear = g.world.gear, { GEAR_CATALOG } = await import("/src/world/gear.js"), out = {};
    g._loop = () => {}; g.audio.muted = true;
    const all = Object.entries(GEAR_CATALOG).flatMap(([slot, list]) => list.map(def => [slot, def.id])); g.world.save.gearOwned = all.map(([, id]) => id);
    const stats = () => ["maxHp", "critChance", "dmgMult", "energyGainMult", "speedMult", "dashCdMult", "rangeMult", "parryWindowMult", "atkSpeedMult"].map(k => +p[k].toFixed(6));
    const plain = Object.entries(GEAR_CATALOG).map(([slot, list]) => [slot, list[0].id]), wear = list => { for (const [slot, id] of list) gear.buyOrEquip(slot, id); };
    wear(plain); p.hp = p.maxHp; const before = stats(); out.bare = p.maxHp;
    gear.buyOrEquip("cloak", "cloak_ember"); out.full = [p.hp, p.maxHp]; // 满血换上还是满血
    p.hp = 40; for (let i = 0; i < 20; i++) wear(all.filter(([slot]) => slot !== "cloak")); out.others = p.hp; // 受伤时换别的部位
    for (let i = 0; i < 20; i++) { gear.buyOrEquip("cloak", plain.find(([slot]) => slot === "cloak")[1]); gear.buyOrEquip("cloak", "cloak_ember"); } out.cloak = p.hp; // 披风来回换
    p.hp = p.maxHp; wear(plain); out.off = [p.hp, p.maxHp]; out.same = JSON.stringify(stats()) === JSON.stringify(before); return out;
  });
  assert.deepEqual(r.full, [r.bare + 18, r.bare + 18], `满血换上加血披风：${r.full}`);
  assert.equal(r.others, 40, `受伤时换别的装备回到了 ${r.others}`); assert.equal(r.cloak, 40, `来回换披风回到了 ${r.cloak}`);
  assert.deepEqual(r.off, [r.bare, r.bare]); assert.ok(r.same, "换了一圈，属性和原来不一样"); assert.deepEqual(errors, []);
  console.log("ok 换装备：满血还是满血，受伤的一点不回，来回换属性不变");
} finally { await browser.close(); server.close(); }
