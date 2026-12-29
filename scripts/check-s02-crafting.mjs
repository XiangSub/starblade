// V0166 材料与制作检查：十二种冰海材料、八张配方（涂装/道具/据点装饰）、远征与垂钓产出、真实制作与持久化。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s02-crafting.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url).pathname;
const C = await import("../src/crafting.js");
const { SKINS } = await import("../src/skins.js");
assert.equal(C.CRAFTING_SAVE_KEY, "starblade_crafting_v1");
assert.equal(C.ICE_MATERIALS.length, 12, "应有十二种冰海材料");
assert.equal(new Set(C.ICE_MATERIALS.map(m => m.id)).size, 12);
assert.equal(new Set(C.ICE_MATERIALS.map(m => m.name)).size, 12);
for (const m of C.ICE_MATERIALS) assert.ok(m.id && m.name && m.rarity && m.color && m.icon && m.desc, `${m.id} 材料配置不完整`);
assert.deepEqual(C.ICE_MATERIAL_IDS, ["frost_wood", "ice_salt", "whale_bone", "deep_scale", "aurora_sand", "snow_cotton", "star_ore", "cold_iron", "ice_gel", "wreck_nail", "relic_gear", "frozen_pearl"]);
assert.equal(C.CRAFT_RECIPES.length, 8, "应有 8 张制作配方");
const byCat = { skin: 0, item: 0, decor: 0 };
const usedMats = new Set();
for (const r of C.CRAFT_RECIPES) {
  byCat[r.category]++;
  assert.ok(r.id && r.name && r.categoryName && r.icon && r.color && r.desc && r.output, `${r.id} 配方不完整`);
  assert.ok(Object.keys(r.cost).length >= 1);
  for (const [mid, n] of Object.entries(r.cost)) {
    assert.ok(C.ICE_MATERIAL_BY_ID[mid], `${r.id} 使用了未知材料 ${mid}`);
    assert.ok(Number.isInteger(n) && n > 0, `${r.id} 材料数量应为正整数`);
    usedMats.add(mid);
  }
  if (r.category === "skin") assert.ok(SKINS.some(s => s.id === r.output.skinId), `${r.id} 涂装皮肤不存在`);
  if (r.category === "item") assert.ok(r.output.itemId && r.output.max >= 1);
  if (r.category === "decor") assert.ok(r.output.decorId);
}
assert.deepEqual(byCat, { skin: 2, item: 3, decor: 3 });
assert.equal(usedMats.size, 12, `十二种冰海材料应全部用于配方，实际 ${usedMats.size}`);
assert.equal(C.DECOR_RECIPES.length, 3);

// 纯数据与制作规则
{
  const d = C.createCraftingData(null);
  assert.deepEqual(d, { materials: {}, crafted: {}, decor: {}, craftedTotal: 0, materialsGained: 0, updatedAt: 0 });
  assert.equal(C.materialTotal(d), 0);
  const fail = C.canCraftRecipe(d, "skin_arctic");
  assert.equal(fail.ok, false); assert.equal(fail.reason, "materials");
  assert.deepEqual(fail.missing, { ice_salt: 3, whale_bone: 2, aurora_sand: 1 });
  assert.equal(C.craftRecipe(d, "skin_arctic").ok, false);
  assert.equal(C.materialTotal(d), 0);
  const added = C.addCraftingMaterials(d, { ice_salt: 3, whale_bone: 2, aurora_sand: 1, bogus: 99, frost_wood: -2 });
  assert.deepEqual(added, { ice_salt: 3, whale_bone: 2, aurora_sand: 1 });
  assert.equal(C.materialTotal(d), 6);
  assert.equal(d.materialsGained, 6);
  assert.deepEqual(C.canCraftRecipe(d, "skin_arctic"), { ok: true, cost: { ice_salt: 3, whale_bone: 2, aurora_sand: 1 }, recipe: C.CRAFT_RECIPE_BY_ID.skin_arctic });
  const made = C.craftRecipe(d, "skin_arctic");
  assert.equal(made.ok, true); assert.equal(made.category, "skin"); assert.equal(made.crafted, 1); assert.equal(made.output.skinId, "arctic_zero");
  assert.deepEqual(d.materials, { ice_salt: 0, whale_bone: 0, aurora_sand: 0 });
  assert.equal(d.craftedTotal, 1); assert.equal(d.crafted.skin_arctic, 1);
  assert.equal(C.canCraftRecipe(d, "skin_arctic", { skinUnlocked: true }).reason, "owned");
  // 据点装饰：制作后记录并拒绝重复
  C.addCraftingMaterials(d, { whale_bone: 3, wreck_nail: 2, frost_wood: 2 });
  const dec = C.craftRecipe(d, "decor_whale");
  assert.equal(dec.ok, true); assert.equal(dec.category, "decor"); assert.equal(d.decor.decor_whale, true);
  assert.equal(C.canCraftRecipe(d, "decor_whale").reason, "owned");
  assert.equal(C.craftRecipe(d, "decor_whale").ok, false);
  // 道具上限
  C.addCraftingMaterials(d, { ice_gel: 20, cold_iron: 20, deep_scale: 10 });
  assert.equal(C.canCraftRecipe(d, "item_cryo", { itemCount: 4 }).ok, true);
  assert.equal(C.canCraftRecipe(d, "item_cryo", { itemCount: 5 }).reason, "max");
  assert.equal(C.craftRecipe(d, "item_cryo", { itemCount: 5 }).ok, false);
  assert.equal(C.craftRecipe(d, "item_cryo", { itemCount: 4 }).ok, true);
  assert.equal(d.crafted.item_cryo, 1);
  assert.equal(C.craftRecipe(d, "unknown").ok, false);
  // 清洗
  const clean = C.createCraftingData({
    materials: { ice_salt: 4, bogus: 9, frost_wood: -3 },
    crafted: { skin_arctic: 2, nope: 5 },
    decor: { decor_whale: true, decor_gear: true, decor_nope: true },
    craftedTotal: 7, materialsGained: 12, updatedAt: 99,
  });
  assert.deepEqual(clean.materials, { ice_salt: 4 });
  assert.deepEqual(clean.crafted, { skin_arctic: 2 });
  assert.deepEqual(clean.decor, { decor_whale: true, decor_gear: true });
  assert.equal(clean.craftedTotal, 7); assert.equal(clean.materialsGained, 12); assert.equal(clean.updatedAt, 99);
}
// 材料来源
{
  assert.deepEqual(C.materialsFromFishing({ kind: "material", amount: 5 }), { ice_salt: 1, frost_wood: 1, snow_cotton: 1 });
  assert.deepEqual(C.materialsFromFishing({ kind: "relic", relicId: "frost_coin" }), { frozen_pearl: 1, aurora_sand: 1, star_ore: 1 });
  assert.deepEqual(C.materialsFromFishing({ kind: "monster_bonked", materials: 1 }), { whale_bone: 1, deep_scale: 1, ice_gel: 1 });
  assert.deepEqual(C.materialsFromFishing({ kind: "monster_released" }), {});
  assert.deepEqual(C.materialsFromFishing({ kind: "miss" }), {});
  assert.deepEqual(C.materialsFromFishing(null), {});
  const win = C.materialsFromExpedition({ victory: true, nodesCleared: 20, relics: 2 });
  assert.deepEqual(win, { frost_wood: 5, ice_salt: 4, whale_bone: 2, deep_scale: 1, aurora_sand: 2, snow_cotton: 3, star_ore: 2, cold_iron: 3, ice_gel: 2, wreck_nail: 2, relic_gear: 3, frozen_pearl: 1 });
  assert.equal(Object.keys(win).length, 12, "胜利归航应带回全部十二种材料");
  const lose = C.materialsFromExpedition({ victory: false, nodesCleared: 17, relics: 0 });
  assert.deepEqual(lose, { frost_wood: 4, ice_salt: 3, deep_scale: 1, snow_cotton: 2, star_ore: 1, cold_iron: 1, ice_gel: 2, wreck_nail: 2 });
  assert.deepEqual(C.materialsFromExpedition(null), {});
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14621 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_CRAFTING__ && window.__STARBLADE_STRONGHOLD__ && window.__STARBLADE_EXPEDITION__ && window.__STARBLADE_FISHING__ && window.__STARBLADE_SHOWROOM__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; for (const k of ["starblade_crafting_v1", "starblade_adventure_v1", "starblade_skins_v1", "starblade_stronghold_v1", "starblade_expedition_v1", "starblade_fishing_v1", "starblade_showroom_v1"]) localStorage.removeItem(k); });
  await page.waitForTimeout(300);

  // 1) 据点→材料制作：初始库存/配方/布局
  await page.click("#btn-armory");
  await page.waitForTimeout(110);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(110);
  assert.equal(await page.locator("#sh-open-crafting").count(), 1, "据点缺少材料制作入口");
  const decorInit = await page.evaluate(() => [...document.querySelectorAll("#sh-decor [data-sh-decor]")].map(e => ({ id: e.dataset.shDecor, owned: e.classList.contains("owned"), text: e.textContent })));
  assert.equal(decorInit.length, 3); assert.ok(decorInit.every(d => !d.owned && d.text.includes("未摆放")));
  await page.click("#sh-open-crafting");
  await page.waitForTimeout(130);
  const initial = await page.evaluate(() => {
    const ov = document.getElementById("crafting-overlay");
    const modal = ov.querySelector(".craft-modal").getBoundingClientRect();
    return {
      open: !ov.classList.contains("hidden"),
      strongholdHidden: document.getElementById("stronghold-overlay").classList.contains("hidden"),
      titleHidden: document.getElementById("title-overlay").classList.contains("hidden"),
      armoryHidden: document.getElementById("armory-overlay").classList.contains("hidden"),
      total: document.getElementById("craft-total").textContent,
      made: document.getElementById("craft-total-made").textContent,
      mats: [...ov.querySelectorAll("[data-craft-mat]")].map(e => ({ id: e.dataset.craftMat, count: e.querySelector(".craft-mat-count").textContent, text: e.textContent.replace(/\s+/g, " ").trim() })),
      recipes: [...ov.querySelectorAll("[data-craft-recipe]")].map(e => ({ id: e.dataset.craftRecipe, btn: e.querySelector("[data-craft-btn]")?.textContent, disabled: !!e.querySelector("[data-craft-btn]")?.disabled, owned: e.querySelector("[data-craft-owned]")?.textContent })),
      status: document.getElementById("craft-status").textContent,
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(initial.open, true); assert.equal(initial.strongholdHidden, true); assert.equal(initial.titleHidden, true); assert.equal(initial.armoryHidden, true);
  assert.equal(initial.total, "0"); assert.equal(initial.made, "0");
  assert.equal(initial.mats.length, 12); assert.ok(initial.mats.every(m => m.count === "0"));
  assert.deepEqual(initial.mats.map(m => m.id), C.ICE_MATERIAL_IDS);
  assert.equal(initial.recipes.length, 8);
  assert.deepEqual(initial.recipes.map(r => r.id), C.CRAFT_RECIPE_IDS);
  assert.ok(initial.recipes.every(r => r.disabled && r.btn === "材料不足"), `初始配方按钮应全禁用：${JSON.stringify(initial.recipes)}`);
  assert.ok(initial.recipes.find(r => r.id === "skin_arctic").owned.includes("尚未解锁"));
  assert.ok(initial.recipes.find(r => r.id === "item_cryo").owned.includes("0 / 5"));
  assert.ok(initial.recipes.find(r => r.id === "decor_whale").owned.includes("未摆放"));
  assert.ok(initial.modal.l >= 0 && initial.modal.t >= 0 && initial.modal.r <= 1280 && initial.modal.b <= 720, `1280×720 制作弹层超出视口：${JSON.stringify(initial.modal)}`);
  assert.ok(initial.overflow.sw <= initial.overflow.iw && initial.overflow.sh <= initial.overflow.ih, "制作弹层导致页面溢出");
  assert.equal(initial.buttonsInView, true, "制作按钮超出视口");
  await page.click("#craft-close-btn");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("crafting-overlay").classList.contains("hidden") && !document.getElementById("stronghold-overlay").classList.contains("hidden")), true);
  await page.click("#sh-open-crafting");
  await page.waitForTimeout(80);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => document.getElementById("crafting-overlay").classList.contains("hidden") && !document.getElementById("stronghold-overlay").classList.contains("hidden")), true, "Esc 关闭制作未返回据点");

  // 2) 真实来源：远征种子 20261227 胜利带回全部 12 种材料
  const expMats = await page.evaluate(() => {
    const exp = window.__STARBLADE_EXPEDITION__, c = window.__STARBLADE_CRAFTING__;
    exp.start(20261227);
    let guard = 0;
    while (exp.run.active && guard++ < 60) {
      const r = exp.run, n = r.node;
      let act = r.vigor <= 55 ? "rest" : (n?.type === "cache" || n?.type === "shrine") ? "scavenge" : r.supplies <= 11 ? "scavenge" : (r.supplies <= 13 && r.vigor > 70) ? "scavenge" : "press";
      if (!r.canAct(act).ok) act = r.canAct("press").ok ? "press" : "rest";
      exp.act(act);
    }
    return {
      victory: exp.run.result.victory, materials: { ...c.store.data.materials },
      total: c.store.total(), saved: JSON.parse(localStorage.getItem("starblade_crafting_v1") || "{}").materials,
    };
  });
  assert.equal(expMats.victory, true);
  assert.deepEqual(expMats.materials, { frost_wood: 5, ice_salt: 4, whale_bone: 2, deep_scale: 1, aurora_sand: 2, snow_cotton: 3, star_ore: 2, cold_iron: 3, ice_gel: 2, wreck_nail: 2, relic_gear: 3, frozen_pearl: 1 });
  assert.equal(expMats.total, 30);
  assert.deepEqual(expMats.saved, expMats.materials);

  // 3) 真实来源：冰湖垂钓材料/遗物/怪鱼敲晕分别产出材料
  const fishMats = await page.evaluate(async () => {
    const f = window.__STARBLADE_FISHING__, c = window.__STARBLADE_CRAFTING__;
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const before = { ...c.store.data.materials };
    f.startTrip(20261227);
    const kinds = [];
    for (let i = 0; i < 5 && !["material", "relic", "monster_bonked"].every(k => kinds.includes(k)); i++) {
      if (f.session.casts <= 0) f.restock();
      f.cast(); f.fastForward(f.session.waitTimer + 0.02);
      const res = f.reel();
      kinds.push(res.kind);
      if (res.kind === "monster") { f.bonk(); kinds.push("monster_bonked"); }
      await sleep(0);
    }
    const after = { ...c.store.data.materials };
    const delta = {};
    for (const id of Object.keys(after)) if ((after[id] || 0) !== (before[id] || 0)) delta[id] = (after[id] || 0) - (before[id] || 0);
    return { kinds, delta, after, saved: JSON.parse(localStorage.getItem("starblade_crafting_v1") || "{}").materials };
  });
  assert.ok(fishMats.kinds.includes("material") && fishMats.kinds.includes("relic") && fishMats.kinds.includes("monster_bonked"), `垂钓应覆盖三类产出：${fishMats.kinds}`);
  const expectedFishDelta = {};
  for (const k of fishMats.kinds) {
    for (const [id, n] of Object.entries(C.materialsFromFishing({ kind: k }))) expectedFishDelta[id] = (expectedFishDelta[id] || 0) + n;
  }
  assert.deepEqual(fishMats.delta, expectedFishDelta, "垂钓材料结算与纯函数不一致");
  assert.deepEqual(fishMats.saved, fishMats.after);

  // 4) 打开制作界面：真实按钮制作涂装/道具/据点装饰
  await page.click("#sh-open-crafting");
  await page.waitForTimeout(120);
  const preCraft = await page.evaluate(() => ({
    total: document.getElementById("craft-total").textContent,
    mats: { ...window.__STARBLADE_CRAFTING__.store.data.materials },
    buttons: Object.fromEntries([...document.querySelectorAll("[data-craft-btn]")].map(b => [b.dataset.craftBtn, { text: b.textContent, disabled: b.disabled }])),
  }));
  assert.equal(preCraft.total, String(Object.values(preCraft.mats).reduce((a, b) => a + b, 0)));
  for (const id of ["skin_arctic", "item_cryo"]) assert.equal(preCraft.buttons[id].disabled, false, `材料充足后 ${id} 应可制作`);
  // 4.1 涂装：解锁 skinStore 中的极地霜刃
  const beforeSkin = await page.evaluate(() => ({ ...window.__STARBLADE_CRAFTING__.store.data.materials }));
  await page.click('[data-craft-btn="skin_arctic"]');
  await page.waitForTimeout(80);
  const afterSkin = await page.evaluate(() => {
    const c = window.__STARBLADE_CRAFTING__;
    const card = document.querySelector('[data-craft-recipe="skin_arctic"]');
    return {
      materials: { ...c.store.data.materials }, crafted: { ...c.store.data.crafted },
      skins: JSON.parse(localStorage.getItem("starblade_skins_v1") || "{}"),
      btn: card.querySelector("[data-craft-btn]").textContent, disabled: card.querySelector("[data-craft-btn]").disabled,
      owned: card.querySelector("[data-craft-owned]").textContent,
      status: document.getElementById("craft-status").textContent,
      saved: JSON.parse(localStorage.getItem("starblade_crafting_v1") || "{}").crafted,
    };
  });
  for (const [mid, need] of Object.entries(C.CRAFT_RECIPE_BY_ID.skin_arctic.cost)) assert.equal(afterSkin.materials[mid], beforeSkin[mid] - need, `涂装应扣除 ${mid}`);
  assert.equal(afterSkin.crafted.skin_arctic, 1); assert.equal(afterSkin.saved.skin_arctic, 1);
  assert.ok(afterSkin.skins.unlocked.includes("arctic_zero"), "极地霜刃涂装未解锁到皮肤存档");
  assert.equal(afterSkin.btn, "已解锁"); assert.equal(afterSkin.disabled, true); assert.ok(afterSkin.owned.includes("已解锁涂装"));
  assert.ok(afterSkin.status.includes("极地霜刃"));
  // 4.2 道具：液氮霜冻雷进入冒险道具袋
  const beforeItem = await page.evaluate(() => ({ ...window.__STARBLADE_CRAFTING__.store.data.materials }));
  await page.click('[data-craft-btn="item_cryo"]');
  await page.waitForTimeout(80);
  const afterItem = await page.evaluate(() => {
    const c = window.__STARBLADE_CRAFTING__;
    const card = document.querySelector('[data-craft-recipe="item_cryo"]');
    return {
      materials: { ...c.store.data.materials }, crafted: { ...c.store.data.crafted },
      adv: JSON.parse(localStorage.getItem("starblade_adventure_v1") || "{}"),
      owned: card.querySelector("[data-craft-owned]").textContent,
      btn: card.querySelector("[data-craft-btn]").textContent, disabled: card.querySelector("[data-craft-btn]").disabled,
      status: document.getElementById("craft-status").textContent,
    };
  });
  for (const [mid, need] of Object.entries(C.CRAFT_RECIPE_BY_ID.item_cryo.cost)) assert.equal(afterItem.materials[mid], beforeItem[mid] - need);
  assert.equal(afterItem.crafted.item_cryo, 1);
  assert.equal(afterItem.adv.items.cryo_mine, 1, "制作道具未进入冒险道具袋");
  assert.equal(afterItem.adv.items.smoke, 1); assert.equal(afterItem.adv.items.med_stim, 1, "冒险默认道具不应丢失");
  assert.ok(afterItem.owned.includes("1 / 5")); assert.ok(afterItem.status.includes("液氮霜冻雷"));
  // 5) 补足材料后通过 UI 制作其余配方并验证道具上限
  await page.evaluate(() => {
    const c = window.__STARBLADE_CRAFTING__;
    c.store.addMaterials(Object.fromEntries(c.constructor === Object ? [] : ["frost_wood","ice_salt","whale_bone","deep_scale","aurora_sand","snow_cotton","star_ore","cold_iron","ice_gel","wreck_nail","relic_gear","frozen_pearl"].map(id => [id, 30])));
    c.render();
  });
  await page.waitForTimeout(70);
  for (const id of ["skin_abyss", "item_med", "item_emp", "decor_whale", "decor_aurora", "decor_gear"]) {
    const btn = page.locator(`[data-craft-btn="${id}"]`);
    assert.equal(await btn.isEnabled(), true, `${id} 补足材料后应可制作`);
    await btn.click();
    await page.waitForTimeout(55);
  }
  // 液氮霜冻雷继续制作到上限 5
  for (let i = 0; i < 4; i++) {
    const btn = page.locator('[data-craft-btn="item_cryo"]');
    assert.equal(await btn.isEnabled(), true, `第 ${i + 2} 枚液氮霜冻雷应可制作`);
    await btn.click();
    await page.waitForTimeout(45);
  }
  const allCrafted = await page.evaluate(() => {
    const c = window.__STARBLADE_CRAFTING__;
    return {
      crafted: { ...c.store.data.crafted }, craftedTotal: c.store.data.craftedTotal, decor: { ...c.store.data.decor },
      skins: JSON.parse(localStorage.getItem("starblade_skins_v1") || "{}"),
      adv: JSON.parse(localStorage.getItem("starblade_adventure_v1") || "{}"),
      cryo: { owned: document.querySelector('[data-craft-owned="item_cryo"]').textContent, btn: document.querySelector('[data-craft-btn="item_cryo"]').textContent, disabled: document.querySelector('[data-craft-btn="item_cryo"]').disabled },
      skinAbyss: { btn: document.querySelector('[data-craft-btn="skin_abyss"]').textContent, disabled: document.querySelector('[data-craft-btn="skin_abyss"]').disabled, owned: document.querySelector('[data-craft-owned="skin_abyss"]').textContent },
      saved: JSON.parse(localStorage.getItem("starblade_crafting_v1") || "{}"),
      madeText: document.getElementById("craft-total-made").textContent,
    };
  });
  for (const r of C.CRAFT_RECIPES) assert.ok(allCrafted.crafted[r.id] >= 1, `配方 ${r.id} 尚未制作`);
  assert.equal(allCrafted.crafted.item_cryo, 5);
  assert.equal(allCrafted.craftedTotal, 12);
  assert.equal(allCrafted.madeText, "12");
  assert.deepEqual(allCrafted.decor, { decor_whale: true, decor_aurora: true, decor_gear: true });
  assert.equal(allCrafted.cryo.disabled, true); assert.equal(allCrafted.cryo.btn, "已达上限"); assert.ok(allCrafted.cryo.owned.includes("5 / 5"));
  assert.ok(allCrafted.skins.unlocked.includes("arctic_zero") && allCrafted.skins.unlocked.includes("abyssal_ember"), "两套涂装都应解锁");
  assert.equal(allCrafted.skinAbyss.disabled, true); assert.equal(allCrafted.skinAbyss.btn, "已解锁"); assert.ok(allCrafted.skinAbyss.owned.includes("已解锁涂装"));
  assert.equal(allCrafted.adv.items.cryo_mine, 5, "道具袋上限应为 5");
  assert.equal(allCrafted.adv.items.emp_grenade, 1); assert.equal(allCrafted.adv.items.med_stim, 2);
  assert.equal(allCrafted.adv.items.smoke, 1);
  assert.deepEqual(allCrafted.saved.crafted, allCrafted.crafted);
  assert.deepEqual(allCrafted.saved.decor, allCrafted.decor);
  // 点击已达上限按钮不变化
  const matsBefore = await page.evaluate(() => JSON.stringify(window.__STARBLADE_CRAFTING__.store.data.materials));
  await page.locator('[data-craft-btn="item_cryo"]').click({ force: true });
  await page.waitForTimeout(50);
  assert.equal(await page.evaluate(() => JSON.stringify(window.__STARBLADE_CRAFTING__.store.data.materials)), matsBefore, "已达上限按钮不应再扣材料");

  // 6) 关闭回到据点：三件据点装饰实体显示
  await page.click("#craft-close-btn");
  await page.waitForTimeout(110);
  const shDecor = await page.evaluate(() => {
    const ov = document.getElementById("stronghold-overlay");
    const modal = ov.querySelector(".sh-modal").getBoundingClientRect();
    return {
      craftingHidden: document.getElementById("crafting-overlay").classList.contains("hidden"),
      strongholdOpen: !ov.classList.contains("hidden"),
      decor: [...ov.querySelectorAll("[data-sh-decor]")].map(e => ({ id: e.dataset.shDecor, owned: e.classList.contains("owned"), text: e.textContent })),
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }),
    };
  });
  assert.equal(shDecor.craftingHidden, true); assert.equal(shDecor.strongholdOpen, true);
  assert.equal(shDecor.decor.length, 3); assert.ok(shDecor.decor.every(d => d.owned), "三件据点装饰未全部显示为已摆放");
  assert.ok(shDecor.decor.find(d => d.id === "decor_whale").text.includes("霜鲸骨架吊饰"));
  assert.ok(shDecor.decor.find(d => d.id === "decor_aurora").text.includes("极光冰晶灯"));
  assert.ok(shDecor.decor.find(d => d.id === "decor_gear").text.includes("遗落齿轮挂钟"));
  assert.ok(shDecor.modal.l >= 0 && shDecor.modal.t >= 0 && shDecor.modal.r <= 1280 && shDecor.modal.b <= 720, `含装饰据点弹层超出 1280×720：${JSON.stringify(shDecor.modal)}`);
  assert.ok(shDecor.overflow.sw <= shDecor.overflow.iw && shDecor.overflow.sh <= shDecor.overflow.ih);
  assert.equal(shDecor.buttonsInView, true);
  await page.click("#sh-close-btn");
  await page.waitForTimeout(80);

  // 7) 刷新持久化 + 1920×1080 制作界面布局
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_CRAFTING__ && window.__STARBLADE_STRONGHOLD__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(300);
  const persisted = await page.evaluate(() => {
    const c = window.__STARBLADE_CRAFTING__;
    return {
      craftedTotal: c.store.data.craftedTotal, decor: { ...c.store.data.decor }, crafted: { ...c.store.data.crafted },
      skins: JSON.parse(localStorage.getItem("starblade_skins_v1") || "{}").unlocked,
      adv: JSON.parse(localStorage.getItem("starblade_adventure_v1") || "{}").items,
    };
  });
  assert.equal(persisted.craftedTotal, 12, "刷新后制作次数丢失");
  assert.deepEqual(persisted.decor, { decor_whale: true, decor_aurora: true, decor_gear: true });
  assert.ok(persisted.skins.includes("arctic_zero") && persisted.skins.includes("abyssal_ember"));
  assert.equal(persisted.adv.cryo_mine, 5); assert.equal(persisted.adv.emp_grenade, 1); assert.equal(persisted.adv.med_stim, 2);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.click("#btn-armory");
  await page.waitForTimeout(100);
  await page.click("#btn-stronghold");
  await page.waitForTimeout(100);
  await page.click("#sh-open-crafting");
  await page.waitForTimeout(120);
  const fit1080 = await page.evaluate(() => {
    const ov = document.getElementById("crafting-overlay");
    const modal = ov.querySelector(".craft-modal").getBoundingClientRect();
    return {
      modal: { l: modal.left, t: modal.top, r: modal.right, b: modal.bottom },
      mats: ov.querySelectorAll("[data-craft-mat]").length,
      recipes: ov.querySelectorAll("[data-craft-recipe]").length,
      buttonsInView: [...ov.querySelectorAll("button")].filter(b => b.getBoundingClientRect().width > 0).every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }),
      overflow: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight },
      made: document.getElementById("craft-total-made").textContent,
    };
  });
  assert.equal(fit1080.mats, 12); assert.equal(fit1080.recipes, 8); assert.equal(fit1080.made, "12");
  assert.ok(fit1080.modal.l >= 0 && fit1080.modal.t >= 0 && fit1080.modal.r <= 1920 && fit1080.modal.b <= 1080, `1920×1080 制作弹层超出视口：${JSON.stringify(fit1080.modal)}`);
  assert.equal(fit1080.buttonsInView, true);
  assert.ok(fit1080.overflow.sw <= fit1080.overflow.iw && fit1080.overflow.sh <= fit1080.overflow.ih);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(110);
  const escBack = await page.evaluate(() => ({
    craftingHidden: document.getElementById("crafting-overlay").classList.contains("hidden"),
    strongholdOpen: !document.getElementById("stronghold-overlay").classList.contains("hidden"),
    decorOwned: document.querySelectorAll("#sh-decor .sh-decor-item.owned").length,
  }));
  assert.equal(escBack.craftingHidden, true); assert.equal(escBack.strongholdOpen, true, "Esc 关闭制作未返回据点");
  assert.equal(escBack.decorOwned, 3);
  await page.click("#sh-close-btn");
  await page.waitForTimeout(80);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    materials: C.ICE_MATERIALS.map(m => ({ id: m.id, name: m.name, rarity: m.rarity })),
    recipes: C.CRAFT_RECIPES.map(r => ({ id: r.id, name: r.name, category: r.category, cost: r.cost })),
    initial: { total: initial.total, mats: initial.mats.length, recipes: initial.recipes.length, modal: initial.modal },
    expMats: { total: expMats.total, materials: expMats.materials },
    fishMats: { kinds: fishMats.kinds, delta: fishMats.delta },
    afterSkin: { crafted: afterSkin.crafted, btn: afterSkin.btn, unlocked: afterSkin.skins.unlocked },
    afterItem: { adv: afterItem.adv, owned: afterItem.owned },
    afterDecor: { decor: allCrafted.decor },
    allCrafted: { crafted: allCrafted.crafted, craftedTotal: allCrafted.craftedTotal, decor: allCrafted.decor, skins: allCrafted.skins.unlocked, adv: allCrafted.adv.items, cryo: allCrafted.cryo },
    shDecor, persisted, fit1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0166 材料与制作检查通过");
} finally {
  await browser?.close();
  server.kill();
}
