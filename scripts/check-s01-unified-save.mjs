// V0010 存档合一检查：科技树/涂装/伴侣机/词缀/任务/点唱机/Boss Rush 合一为带版本号主档，旧档自动迁移，损坏/写坏退回上一份。
// 用法：NODE_PATH=/tmp/starblade-qa/node_modules node scripts/check-s01-unified-save.mjs
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const root = fileURLToPath(new URL("../", import.meta.url));
const U = await import("../src/unified-save.js");
assert.equal(U.UNIFIED_SAVE_KEY, "starblade_save");
assert.equal(U.UNIFIED_BACKUP_KEY, "starblade_save_backup");
assert.equal(U.UNIFIED_FORMAT, "starblade-unified-save");
assert.equal(U.UNIFIED_SAVE_VERSION, 1);
assert.deepEqual([...U.UNIFIED_SECTION_KEYS], ["techTree", "skins", "companion", "mutators", "quests", "jukebox", "bossRush"]);
assert.deepEqual(Object.values(U.UNIFIED_SECTION_SPECS).map(s => s.legacyKey), [
  "starblade_save_v2", "starblade_skins_v1", "starblade_drones_v1", "starblade_mutators_v1", "starblade_quests_v1", "starblade_jukebox_v1", "starblade_boss_rush_v1",
]);

class FakeStorage {
  constructor(init = {}) {
    this.map = new Map(Object.entries(init));
    this.failKeys = new Set();
    this.corruptNextPrimary = false;
    this.calls = 0;
  }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) {
    this.calls++;
    if (this.failKeys.has(k)) throw new Error("quota:" + k);
    if (this.corruptNextPrimary && k === U.UNIFIED_SAVE_KEY) { this.corruptNextPrimary = false; this.map.set(k, "{corrupted-on-write"); return; }
    this.map.set(k, String(v));
  }
  removeItem(k) { this.map.delete(k); }
}
const LEGACY = {
  "starblade_save_v2": JSON.stringify({ version: 2, shards: 321, selectedWeapon: "bow", selectedDifficulty: "hard", talents: { vitality: 2, reroll: 1 }, achievements: { first_blood: true }, records: { totalRuns: 7, bestScore: 1200, weaponClears: { bow: 2 } } }),
  "starblade_skins_v1": JSON.stringify({ active: "arctic_zero", unlocked: ["kage_cyan", "arctic_zero", "custom_diy"], custom: { accentHex: "#ff0000", finish: "titanium" } }),
  "starblade_drones_v1": JSON.stringify({ active: "volt_wasp", unlocked: ["none", "aegis_pod", "volt_wasp"] }),
  "starblade_mutators_v1": JSON.stringify(["glass_cannon", "bloodlust"]),
  "starblade_quests_v1": JSON.stringify({ completedTotal: 5, active: [{ uid: "a1", kind: "kills", target: 20, progress: 3, reward: 55 }] }),
  "starblade_jukebox_v1": "ice_sea",
  "starblade_boss_rush_v1": JSON.stringify({ clears: 4, bestSec: 66, bestByWeapon: { katana: 66 }, history: [{ sec: 66 }] }),
};
// 1) 无旧档：写分区生成版本化主档 + 兼容镜像
{
  const fs = new FakeStorage();
  const s = new U.UnifiedSaveStore(fs);
  const d0 = s.getDiagnostics();
  assert.equal(d0.meta.loadSource, "fresh"); assert.equal(d0.exists, false);
  const res = s.writeSection("techTree", { version: 2, shards: 77, talents: { vitality: 1 }, records: { totalRuns: 1 } }, { source: "test" });
  assert.equal(res.ok, true); assert.equal(res.version, 1); assert.equal(res.mirrored[0], "techTree");
  const raw = JSON.parse(fs.getItem(U.UNIFIED_SAVE_KEY));
  assert.equal(raw.format, U.UNIFIED_FORMAT); assert.equal(raw.version, 1); assert.equal(typeof raw.savedAt, "number");
  assert.equal(typeof raw.checksum, "string"); assert.equal(raw.checksum.length, 8);
  assert.equal(raw.data.techTree.shards, 77);
  assert.equal(JSON.parse(fs.getItem("starblade_save_v2")).shards, 77);
  assert.ok(fs.getItem(U.UNIFIED_BACKUP_KEY), "首次保存应建立基线备份");
  assert.equal(JSON.parse(fs.getItem(U.UNIFIED_BACKUP_KEY)).data.techTree.shards, 77);
  const read = s.readSection("techTree"); assert.equal(read.shards, 77);
  read.shards = 999; assert.equal(s.readSection("techTree").shards, 77, "readSection 应返回副本");
  assert.equal(s.readSection("unknown"), null);
  assert.equal(s.writeSection("unknown", {}).ok, false);
  assert.equal(s.writeSection("mutators", { not: "array" }).ok, false, "非法分区数据不应写入");
  assert.equal(JSON.parse(fs.getItem(U.UNIFIED_SAVE_KEY)).data.techTree.shards, 77, "非法写入不得改动主档");
  assert.equal(s.readSection("skins"), null);
}
// 2) 旧档自动迁移（七个旧键全部迁移进一份主档）
{
  const fs = new FakeStorage({ ...LEGACY });
  const s = new U.UnifiedSaveStore(fs);
  const data = s.getData();
  const diag = s.getDiagnostics();
  assert.equal(diag.meta.loadSource, "legacy_migration");
  assert.equal(diag.meta.migratedFromLegacy, true);
  assert.deepEqual(diag.meta.migratedSections, ["techTree", "skins", "companion", "mutators", "quests", "jukebox", "bossRush"]);
  assert.equal(diag.counts.sectionsPresent, 7); assert.equal(diag.exists, true); assert.equal(diag.valid, true);
  assert.equal(diag.backupExists, true); assert.equal(diag.backupValid, true);
  assert.equal(data.techTree.shards, 321); assert.equal(data.techTree.talents.vitality, 2);
  assert.equal(data.skins.active, "arctic_zero"); assert.equal(data.skins.custom.finish, "titanium");
  assert.equal(data.companion.active, "volt_wasp"); assert.deepEqual(data.companion.unlocked, ["none", "aegis_pod", "volt_wasp"]);
  assert.deepEqual(data.mutators, ["glass_cannon", "bloodlust"]);
  assert.equal(data.quests.completedTotal, 5); assert.equal(data.quests.active[0].uid, "a1");
  assert.equal(data.jukebox, "ice_sea");
  assert.equal(data.bossRush.clears, 4); assert.equal(data.bossRush.bestSec, 66);
  const raw = JSON.parse(fs.getItem(U.UNIFIED_SAVE_KEY));
  assert.equal(raw.format, U.UNIFIED_FORMAT); assert.equal(raw.version, 1); assert.equal(raw.data.quests.completedTotal, 5);
  assert.equal(fs.getItem("starblade_jukebox_v1"), "ice_sea", "旧点唱机原值保留");
  assert.equal(s.readSection("jukebox"), "ice_sea"); assert.equal(s.readSection("bossRush").clears, 4);
  // 迁移后改动仅更新对应分区，不丢其他分区
  const w = s.writeSection("jukebox", "metal", { source: "test" });
  assert.equal(w.ok, true);
  const raw2 = JSON.parse(fs.getItem(U.UNIFIED_SAVE_KEY));
  assert.equal(raw2.data.jukebox, "metal"); assert.equal(raw2.data.techTree.shards, 321); assert.equal(raw2.data.skins.active, "arctic_zero");
  assert.equal(fs.getItem("starblade_jukebox_v1"), "metal");
  assert.equal(JSON.parse(fs.getItem("starblade_save_v2")).shards, 321, "其他旧分键镜像不被覆盖");
}
// 3) 部分旧档 + 坏旧键：跳过坏键，缺分区启动补全
{
  const fs = new FakeStorage({
    "starblade_skins_v1": JSON.stringify({ active: "kage_cyan", unlocked: ["kage_cyan"] }),
    "starblade_quests_v1": "{bad json",
    "starblade_mutators_v1": "not-json-either",
  });
  const s = new U.UnifiedSaveStore(fs);
  const data = s.getData();
  const diag = s.getDiagnostics();
  assert.equal(diag.meta.loadSource, "legacy_migration");
  assert.deepEqual(diag.meta.migratedSections, ["skins"]);
  assert.deepEqual(diag.meta.skippedLegacy.map(x => x.section), ["mutators", "quests"]);
  assert.equal(data.skins.active, "kage_cyan"); assert.equal(data.quests, undefined);
  const boot = s.bootstrap({
    techTree: { version: 2, shards: 80, talents: {}, records: {} },
    companion: { active: "aegis_pod", unlocked: ["none", "aegis_pod"] },
    mutators: [], quests: { completedTotal: 0, active: [] }, jukebox: "synthwave", bossRush: { clears: 0, bestSec: 0 },
  });
  assert.equal(boot.ok, true); assert.equal(boot.changed, true);
  assert.deepEqual(boot.filled.sort(), ["bossRush", "companion", "jukebox", "mutators", "quests", "techTree"].sort());
  const full = JSON.parse(fs.getItem(U.UNIFIED_SAVE_KEY));
  assert.equal(Object.keys(full.data).length, 7);
  assert.equal(full.data.skins.active, "kage_cyan", "补全默认值不得覆盖已迁移分区");
  assert.equal(full.data.techTree.shards, 80);
  const boot2 = s.bootstrap({ techTree: { shards: 999 }, skins: { active: "hacked" } });
  assert.equal(boot2.changed, false); assert.equal(boot2.ok, true);
  assert.equal(JSON.parse(fs.getItem(U.UNIFIED_SAVE_KEY)).data.techTree.shards, 80, "重复 bootstrap 不应覆盖已有数据");
}
// 4) v0/unversioned 旧统一包自动升级；未来版本拒绝
{
  const fs = new FakeStorage({ [U.UNIFIED_SAVE_KEY]: JSON.stringify({ version: 0, data: { skins: { active: "kage_cyan", unlocked: ["kage_cyan"] } } }) });
  const s = new U.UnifiedSaveStore(fs);
  const d = s.getData();
  assert.equal(s.getDiagnostics().meta.loadSource, "primary");
  assert.equal(s.getDiagnostics().meta.legacyBundleMigrated, true);
  assert.equal(d.skins.active, "kage_cyan");
  const raw = JSON.parse(fs.getItem(U.UNIFIED_SAVE_KEY));
  assert.equal(raw.version, 1); assert.equal(raw.format, U.UNIFIED_FORMAT); assert.equal(typeof raw.checksum, "string");
  const fsFuture = new FakeStorage({ [U.UNIFIED_SAVE_KEY]: JSON.stringify({ format: U.UNIFIED_FORMAT, version: 99, savedAt: 1, checksum: "x", data: {} }) });
  const s2 = new U.UnifiedSaveStore(fsFuture);
  assert.deepEqual(s2.getData(), {});
  assert.equal(s2.getDiagnostics().meta.loadSource, "fresh_after_corrupt");
  assert.equal(s2.getDiagnostics().meta.corruptedPrimary, true);
}
// 5) 损坏回退上一份：坏 JSON、校验和不符、坏分区形状都触发备份恢复
{
  for (const corrupt of [
    raw => "{broken-json",
    raw => { const p = JSON.parse(raw); p.data.techTree.shards = 9999; return JSON.stringify(p); },
    raw => { const p = JSON.parse(raw); p.data.mutators = { not: "array" }; return JSON.stringify(p); },
    raw => { const p = JSON.parse(raw); delete p.checksum; return JSON.stringify(p); },
    raw => { const p = JSON.parse(raw); p.version = 77; return JSON.stringify(p); },
  ]) {
    const fs = new FakeStorage();
    const s = new U.UnifiedSaveStore(fs);
    s.writeSection("techTree", { version: 2, shards: 10, talents: {}, records: {} });
    s.writeSection("techTree", { version: 2, shards: 20, talents: {}, records: {} });
    const primaryA = fs.getItem(U.UNIFIED_SAVE_KEY);
    assert.equal(JSON.parse(primaryA).data.techTree.shards, 20);
    assert.equal(JSON.parse(fs.getItem(U.UNIFIED_BACKUP_KEY)).data.techTree.shards, 10, "备份应为上一份");
    fs.map.set(U.UNIFIED_SAVE_KEY, corrupt(primaryA));
    const s2 = new U.UnifiedSaveStore(fs);
    const d = s2.getData();
    const diag = s2.getDiagnostics();
    assert.equal(diag.meta.loadSource, "backup", "损坏后应退回备份");
    assert.equal(diag.meta.recoveredFromBackup, true); assert.equal(diag.meta.corruptedPrimary, true);
    assert.equal(diag.meta.restoredPrimary, true, "恢复后应把备份写回主档");
    assert.equal(d.techTree.shards, 10, "应恢复上一份 shards=10");
    assert.equal(s2.readSection("techTree").shards, 10);
    assert.equal(JSON.parse(fs.getItem(U.UNIFIED_SAVE_KEY)).data.techTree.shards, 10);
    assert.equal(diag.valid, true); assert.equal(diag.backupValid, true);
  }
}
// 6) 主档与备份都坏：不崩溃；有旧档则迁移，否则安全回退空档并可重新保存
{
  const fs = new FakeStorage({ [U.UNIFIED_SAVE_KEY]: "{bad", [U.UNIFIED_BACKUP_KEY]: "also-bad" });
  const s = new U.UnifiedSaveStore(fs);
  assert.deepEqual(s.getData(), {});
  let diag = s.getDiagnostics();
  assert.equal(diag.meta.loadSource, "fresh_after_corrupt"); assert.equal(diag.meta.recoveredFromBackup, false);
  assert.equal(diag.meta.corruptedPrimary, true);
  const w = s.writeSection("techTree", { version: 2, shards: 55, talents: {}, records: {} });
  assert.equal(w.ok, true);
  const s2 = new U.UnifiedSaveStore(fs);
  assert.equal(s2.readSection("techTree").shards, 55);
  assert.equal(s2.getDiagnostics().meta.loadSource, "primary");
  const fs2 = new FakeStorage({ [U.UNIFIED_SAVE_KEY]: "{bad", [U.UNIFIED_BACKUP_KEY]: "bad2", ...LEGACY });
  const s3 = new U.UnifiedSaveStore(fs2);
  assert.equal(s3.getDiagnostics().meta.loadSource, "legacy_after_corrupt");
  assert.equal(s3.getDiagnostics().meta.migratedFromLegacy, true);
  assert.equal(s3.getData().skins.active, "arctic_zero");
  assert.equal(JSON.parse(fs2.getItem(U.UNIFIED_SAVE_KEY)).data.skins.active, "arctic_zero");
}
// 7) 写坏时退回上一份：主档写失败/回读校验失败/备份写失败均不破坏上一份
{
  const fs = new FakeStorage();
  const s = new U.UnifiedSaveStore(fs);
  s.writeSection("techTree", { version: 2, shards: 1, talents: {}, records: {} });
  s.writeSection("techTree", { version: 2, shards: 2, talents: {}, records: {} });
  const before = fs.getItem(U.UNIFIED_SAVE_KEY);
  fs.failKeys.add(U.UNIFIED_SAVE_KEY);
  const res = s.writeSection("techTree", { version: 2, shards: 3, talents: {}, records: {} });
  fs.failKeys.delete(U.UNIFIED_SAVE_KEY);
  assert.equal(res.ok, false); assert.equal(res.error, "write_failed"); assert.equal(res.rolledBack, true);
  assert.equal(fs.getItem(U.UNIFIED_SAVE_KEY), before, "主档写失败应保持上一份主档");
  assert.equal(new U.UnifiedSaveStore(fs).readSection("techTree").shards, 2, "重载应读到上一份 shards=2");
  // 回读校验失败（写入后变坏）：自动恢复上一份
  fs.corruptNextPrimary = true;
  const resV = s.writeSection("techTree", { version: 2, shards: 4, talents: {}, records: {} });
  assert.equal(resV.ok, false); assert.equal(resV.error, "verify_failed"); assert.equal(resV.rolledBack, true);
  assert.equal(new U.UnifiedSaveStore(fs).readSection("techTree").shards, 2, "回读损坏应自动恢复上一份");
  // 备份写失败：中止本次写入，主档不变
  fs.failKeys.add(U.UNIFIED_BACKUP_KEY);
  const resB = s.writeSection("techTree", { version: 2, shards: 5, talents: {}, records: {} });
  fs.failKeys.delete(U.UNIFIED_BACKUP_KEY);
  assert.equal(resB.ok, false); assert.equal(resB.error, "backup_write_failed"); assert.equal(resB.primaryUntouched, true);
  assert.equal(new U.UnifiedSaveStore(fs).readSection("techTree").shards, 2, "备份写失败不得改动主档");
  // 恢复后正常写入
  const resOK = s.writeSection("techTree", { version: 2, shards: 6, talents: {}, records: {} });
  assert.equal(resOK.ok, true);
  assert.equal(new U.UnifiedSaveStore(fs).readSection("techTree").shards, 6);
  assert.equal(JSON.parse(fs.getItem(U.UNIFIED_BACKUP_KEY)).data.techTree.shards, 2, "成功后备份应为上一份");
}
// 8) 快照导入导出与无效导入
{
  const fs = new FakeStorage();
  const s = new U.UnifiedSaveStore(fs);
  s.writeSection("skins", { active: "kage_cyan", unlocked: ["kage_cyan"] });
  const snap = s.exportSnapshot();
  assert.equal(snap.version, 1); assert.equal(snap.format, U.UNIFIED_FORMAT); assert.equal(snap.data.skins.active, "kage_cyan");
  const fs2 = new FakeStorage();
  const s2 = new U.UnifiedSaveStore(fs2);
  const imp = s2.importSnapshot(snap, { source: "test_import" });
  assert.equal(imp.ok, true); assert.equal(s2.readSection("skins").active, "kage_cyan");
  assert.equal(JSON.parse(fs2.getItem("starblade_skins_v1")).active, "kage_cyan");
  assert.equal(s2.importSnapshot({ data: { mutators: { bad: true } } }).ok, false);
  assert.equal(s2.importSnapshot("{bad").ok, false);
  assert.equal(s2.importSnapshot({ data: { jukebox: 123 } }).ok, false);
  const bad = U.decodeUnifiedPayload("nope");
  assert.equal(bad.ok, false); assert.equal(bad.error, "invalid_json");
}

const { chromium } = createRequire(import.meta.url)("playwright-core");
const port = process.env.PORT || String(14591 + Math.floor(Math.random() * 20));
const server = spawn(process.execPath, ["server.mjs"], { cwd: root, env: { ...process.env, PORT: port, NO_OPEN: "1" }, stdio: ["ignore", "pipe", "inherit"] });
let browser;
try {
  await Promise.race([once(server.stdout, "data"), once(server, "exit").then(() => { throw Error("server failed"); })]);
  browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(seed => {
    if (sessionStorage.getItem("__unified_seed_v1__")) return;
    sessionStorage.setItem("__unified_seed_v1__", "1");
    localStorage.clear();
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, v);
  }, LEGACY);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_UNIFIED_SAVE__ && window.__STARBLADE_JUKEBOX__ && window.__STARBLADE_HUB__ && window.__STARBLADE_JUKEBOX_SEASONS__ && window.__STARBLADE_DRONE_STORE__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(180);

  // 1) 启动时七个旧档自动迁移并加载进各系统
  const migrated = await page.evaluate(async () => {
    const save = window.__STARBLADE_UNIFIED_SAVE__;
    const { skinStore } = await import("/src/skins.js");
    const { mutatorStore } = await import("/src/mutators.js");
    const g = window.__STARBLADE__, hub = window.__STARBLADE_HUB__;
    const diag = save.getDiagnostics();
    const raw = JSON.parse(localStorage.getItem("starblade_save"));
    const backup = JSON.parse(localStorage.getItem("starblade_save_backup"));
    return {
      diag: {
        key: diag.key, backupKey: diag.backupKey, format: diag.format, version: diag.version,
        exists: diag.exists, valid: diag.valid, backupExists: diag.backupExists, backupValid: diag.backupValid,
        loadSource: diag.meta.loadSource, migratedFromLegacy: diag.meta.migratedFromLegacy,
        migratedSections: diag.meta.migratedSections, corruptedPrimary: diag.meta.corruptedPrimary,
        sectionsPresent: diag.counts.sectionsPresent, sections: diag.sections.map(s => ({ key: s.key, label: s.label, legacyKey: s.legacyKey, present: s.present })),
      },
      raw: { format: raw.format, version: raw.version, checksum: raw.checksum, savedAt: raw.savedAt, keys: Object.keys(raw.data).sort(), techShards: raw.data.techTree.shards, skinsActive: raw.data.skins.active, companionActive: raw.data.companion.active, mutators: raw.data.mutators, questsTotal: raw.data.quests.completedTotal, jukebox: raw.data.jukebox, bossClears: raw.data.bossRush.clears },
      backup: { format: backup.format, version: backup.version, keys: Object.keys(backup.data).sort(), techShards: backup.data.techTree.shards },
      stores: {
        meta: { shards: g.meta.data.shards, vitality: g.meta.data.talents.vitality, weapon: g.meta.data.selectedWeapon, difficulty: g.meta.data.selectedDifficulty, totalRuns: g.meta.data.records.totalRuns },
        skins: { active: skinStore.data.active, unlocked: skinStore.data.unlocked, accent: skinStore.data.custom.accentHex },
        companion: { active: window.__STARBLADE_DRONE_STORE__.getActive().id, unlocked: window.__STARBLADE_DRONE_STORE__.data.unlocked },
        mutators: [...mutatorStore.active],
        quests: { completedTotal: hub.quests.data.completedTotal, activeLen: hub.quests.data.active.length },
        jukebox: window.__STARBLADE_JUKEBOX__.getTrack().id,
        bossRush: { clears: hub.bossRush.records.clears, bestSec: hub.bossRush.records.bestSec, historyLen: hub.bossRush.records.history.length },
      },
      legacy: Object.fromEntries(["starblade_save_v2", "starblade_skins_v1", "starblade_drones_v1", "starblade_mutators_v1", "starblade_quests_v1", "starblade_jukebox_v1", "starblade_boss_rush_v1"].map(k => [k, localStorage.getItem(k) != null])),
    };
  });
  assert.equal(migrated.diag.key, "starblade_save"); assert.equal(migrated.diag.backupKey, "starblade_save_backup");
  assert.equal(migrated.diag.format, "starblade-unified-save"); assert.equal(migrated.diag.version, 1);
  assert.equal(migrated.diag.exists, true); assert.equal(migrated.diag.valid, true);
  assert.equal(migrated.diag.backupExists, true); assert.equal(migrated.diag.backupValid, true);
  assert.equal(migrated.diag.loadSource, "legacy_migration"); assert.equal(migrated.diag.migratedFromLegacy, true);
  assert.deepEqual(migrated.diag.migratedSections, ["techTree", "skins", "companion", "mutators", "quests", "jukebox", "bossRush"]);
  assert.equal(migrated.diag.sectionsPresent, 7);
  assert.deepEqual(migrated.diag.sections.map(s => s.label), ["科技树", "涂装", "伴侣机", "词缀", "任务", "点唱机", "首领连战"]);
  assert.equal(migrated.raw.format, "starblade-unified-save"); assert.equal(migrated.raw.version, 1);
  assert.equal(migrated.raw.checksum.length, 8);
  assert.deepEqual(migrated.raw.keys, ["bossRush", "companion", "jukebox", "mutators", "quests", "skins", "techTree"]);
  assert.equal(migrated.raw.techShards, 321); assert.equal(migrated.raw.skinsActive, "arctic_zero"); assert.equal(migrated.raw.companionActive, "volt_wasp");
  assert.deepEqual(migrated.raw.mutators, ["glass_cannon", "bloodlust"]); assert.equal(migrated.raw.questsTotal, 5); assert.equal(migrated.raw.jukebox, "ice_sea"); assert.equal(migrated.raw.bossClears, 4);
  assert.equal(migrated.backup.version, 1); assert.equal(migrated.backup.keys.length, 7); assert.equal(migrated.backup.techShards, 321);
  assert.deepEqual(migrated.stores.meta, { shards: 321, vitality: 2, weapon: "bow", difficulty: "hard", totalRuns: 7 });
  assert.deepEqual(migrated.stores.skins, { active: "arctic_zero", unlocked: ["kage_cyan", "arctic_zero", "custom_diy"], accent: "#ff0000" });
  assert.deepEqual(migrated.stores.companion, { active: "volt_wasp", unlocked: ["none", "aegis_pod", "volt_wasp"] });
  assert.deepEqual(migrated.stores.mutators, ["glass_cannon", "bloodlust"]);
  assert.equal(migrated.stores.quests.completedTotal, 5); assert.equal(migrated.stores.jukebox, "ice_sea");
  assert.equal(migrated.stores.bossRush.clears, 4); assert.equal(migrated.stores.bossRush.bestSec, 66);
  assert.ok(Object.values(migrated.legacy).every(Boolean), "旧分键作为兼容镜像应保留");

  // 2) 七套系统真实改动都写入同一份主档并同步兼容镜像
  const mutated = await page.evaluate(async () => {
    const g = window.__STARBLADE__, hub = window.__STARBLADE_HUB__, save = window.__STARBLADE_UNIFIED_SAVE__;
    const { skinStore } = await import("/src/skins.js");
    const { mutatorStore } = await import("/src/mutators.js");
    g.meta.addShards(123); // 321 → 444
    if (!skinStore.data.unlocked.includes("cyber_emerald")) skinStore.data.unlocked.push("cyber_emerald");
    skinStore.equip("cyber_emerald");
    window.__STARBLADE_DRONE_STORE__.equip("aegis_pod");
    mutatorStore.toggle("glass_cannon"); // 移除，留 bloodlust
    hub.quests.data.completedTotal = 9; hub.quests.save();
    hub.jukebox.setTrack("metal", false);
    hub.bossRush.records.clears = 6; hub.bossRush.records.bestSec = 61; hub.bossRush.records.history.push({ sec: 61 }); hub.bossRush._save();
    const diag = save.getDiagnostics();
    const raw = JSON.parse(localStorage.getItem("starblade_save"));
    const legacy = {
      tech: JSON.parse(localStorage.getItem("starblade_save_v2")),
      skins: JSON.parse(localStorage.getItem("starblade_skins_v1")),
      companion: JSON.parse(localStorage.getItem("starblade_drones_v1")),
      mutators: JSON.parse(localStorage.getItem("starblade_mutators_v1")),
      quests: JSON.parse(localStorage.getItem("starblade_quests_v1")),
      jukebox: localStorage.getItem("starblade_jukebox_v1"),
      bossRush: JSON.parse(localStorage.getItem("starblade_boss_rush_v1")),
    };
    return {
      diag: { valid: diag.valid, backupValid: diag.backupValid, bytes: diag.bytes, lastSave: diag.meta.lastSave, lastSaveError: diag.meta.lastSaveError },
      raw: { version: raw.version, checksum: raw.checksum, tech: raw.data.techTree.shards, skins: raw.data.skins, companion: raw.data.companion, mutators: raw.data.mutators, quests: raw.data.quests.completedTotal, jukebox: raw.data.jukebox, bossRush: { clears: raw.data.bossRush.clears, bestSec: raw.data.bossRush.bestSec, historyLen: raw.data.bossRush.history.length } },
      legacy: { tech: legacy.tech.shards, skinsActive: legacy.skins.active, companionActive: legacy.companion.active, mutators: legacy.mutators, quests: legacy.quests.completedTotal, jukebox: legacy.jukebox, bossClears: legacy.bossRush.clears, bossBest: legacy.bossRush.bestSec },
      backup: JSON.parse(localStorage.getItem("starblade_save_backup")).data,
    };
  });
  assert.equal(mutated.raw.version, 1); assert.equal(mutated.diag.valid, true); assert.equal(mutated.diag.backupValid, true);
  assert.equal(mutated.diag.lastSaveError, null);
  assert.equal(mutated.raw.tech, 444);
  assert.equal(mutated.raw.skins.active, "cyber_emerald"); assert.ok(mutated.raw.skins.unlocked.includes("cyber_emerald"));
  assert.equal(mutated.raw.companion.active, "aegis_pod");
  assert.deepEqual(mutated.raw.mutators, ["bloodlust"]);
  assert.equal(mutated.raw.quests, 9);
  assert.equal(mutated.raw.jukebox, "metal");
  assert.equal(mutated.raw.bossRush.clears, 6); assert.equal(mutated.raw.bossRush.bestSec, 61); assert.equal(mutated.raw.bossRush.historyLen, 2);
  assert.equal(mutated.legacy.tech, 444); assert.equal(mutated.legacy.skinsActive, "cyber_emerald");
  assert.equal(mutated.legacy.companionActive, "aegis_pod"); assert.deepEqual(mutated.legacy.mutators, ["bloodlust"]);
  assert.equal(mutated.legacy.quests, 9); assert.equal(mutated.legacy.jukebox, "metal"); assert.equal(mutated.legacy.bossClears, 6); assert.equal(mutated.legacy.bossBest, 61);
  assert.equal(mutated.backup.bossRush.clears, 4, "备份应保存上一次有效主档");

  // 3) 模拟主档写失败：保留上一份有效主档与备份，不产生坏档
  const writeFail = await page.evaluate(() => {
    const save = window.__STARBLADE_UNIFIED_SAVE__, g = window.__STARBLADE__;
    const beforeRaw = localStorage.getItem("starblade_save");
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "starblade_save") throw new Error("quota simulated");
      return orig.call(this, k, v);
    };
    let res;
    try { res = save.writeSection("techTree", { ...g.meta.data, shards: 1 }, { source: "sim_fail" }); }
    finally { Storage.prototype.setItem = orig; }
    const afterRaw = localStorage.getItem("starblade_save");
    const parsed = JSON.parse(afterRaw);
    return { res: { ok: res.ok, error: res.error, rolledBack: res.rolledBack }, sameRaw: beforeRaw === afterRaw, diskShards: parsed.data.techTree.shards, diskValid: save.getDiagnostics().valid, lastSaveError: save.getDiagnostics().meta.lastSaveError };
  });
  assert.equal(writeFail.res.ok, false); assert.equal(writeFail.res.error, "write_failed"); assert.equal(writeFail.res.rolledBack, true);
  assert.equal(writeFail.sameRaw, true, "写失败后主档应保持上一份"); assert.equal(writeFail.diskShards, 444); assert.equal(writeFail.diskValid, true);
  assert.equal(writeFail.lastSaveError, "write_failed");

  // 4) 刷新：读取上一份有效主档（未被写失败的 shards=1 污染）
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_UNIFIED_SAVE__ && window.__STARBLADE_HUB__ && window.__STARBLADE_DRONE_STORE__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(160);
  const afterWriteFail = await page.evaluate(async () => {
    const g = window.__STARBLADE__, save = window.__STARBLADE_UNIFIED_SAVE__;
    const { skinStore } = await import("/src/skins.js");
    const { mutatorStore } = await import("/src/mutators.js");
    const diag = save.getDiagnostics();
    return {
      source: diag.meta.loadSource, shards: g.meta.data.shards, skinsActive: skinStore.data.active, companionActive: window.__STARBLADE_DRONE_STORE__.getActive().id,
      mutators: [...mutatorStore.active], queued: window.__STARBLADE_HUB__.quests.data.completedTotal, jukebox: window.__STARBLADE_JUKEBOX__.getTrack().id, bossClears: window.__STARBLADE_HUB__.bossRush.records.clears,
    };
  });
  assert.equal(afterWriteFail.source, "primary");
  assert.equal(afterWriteFail.shards, 444, "写失败的数据不应污染重载结果");
  assert.equal(afterWriteFail.skinsActive, "cyber_emerald"); assert.equal(afterWriteFail.companionActive, "aegis_pod");
  assert.deepEqual(afterWriteFail.mutators, ["bloodlust"]); assert.equal(afterWriteFail.queued, 9); assert.equal(afterWriteFail.jukebox, "metal"); assert.equal(afterWriteFail.bossClears, 6);

  // 5) 再写一份最新状态（shards 1234），随后破坏主档：重载应自动退回上一份 444 并恢复主档
  const beforeCorrupt = await page.evaluate(() => {
    const g = window.__STARBLADE__;
    g.meta.data.shards = 1234; g.meta.save();
    const primary = JSON.parse(localStorage.getItem("starblade_save"));
    const backup = JSON.parse(localStorage.getItem("starblade_save_backup"));
    localStorage.setItem("starblade_save", "{broken-primary-json");
    return { primaryShards: primary.data.techTree.shards, backupShards: backup.data.techTree.shards, backupSkin: backup.data.skins.active, backupJukebox: backup.data.jukebox, backupCompanion: backup.data.companion.active, backupBoss: backup.data.bossRush.clears };
  });
  assert.equal(beforeCorrupt.primaryShards, 1234); assert.equal(beforeCorrupt.backupShards, 444);
  assert.equal(beforeCorrupt.backupSkin, "cyber_emerald"); assert.equal(beforeCorrupt.backupJukebox, "metal"); assert.equal(beforeCorrupt.backupCompanion, "aegis_pod"); assert.equal(beforeCorrupt.backupBoss, 6);
  await page.reload();
  await page.waitForFunction(() => window.__STARBLADE__ && window.__STARBLADE_UNIFIED_SAVE__ && window.__STARBLADE_HUB__ && window.__STARBLADE_DRONE_STORE__, null, { timeout: 15000 });
  await page.evaluate(() => { window.__STARBLADE__.audio.muted = true; });
  await page.waitForTimeout(180);
  const recovered = await page.evaluate(async () => {
    const g = window.__STARBLADE__, hub = window.__STARBLADE_HUB__, save = window.__STARBLADE_UNIFIED_SAVE__;
    const { skinStore } = await import("/src/skins.js");
    const { mutatorStore } = await import("/src/mutators.js");
    const diag = save.getDiagnostics();
    const primary = JSON.parse(localStorage.getItem("starblade_save"));
    const backup = JSON.parse(localStorage.getItem("starblade_save_backup"));
    return {
      diag: { loadSource: diag.meta.loadSource, recoveredFromBackup: diag.meta.recoveredFromBackup, corruptedPrimary: diag.meta.corruptedPrimary, restoredPrimary: diag.meta.restoredPrimary, lastLoadError: diag.meta.lastLoadError, exists: diag.exists, valid: diag.valid, backupExists: diag.backupExists, backupValid: diag.backupValid },
      primary: { format: primary.format, version: primary.version, checksumLen: primary.checksum?.length, shards: primary.data.techTree.shards, skins: primary.data.skins.active, companion: primary.data.companion.active, mutators: primary.data.mutators, quests: primary.data.quests.completedTotal, jukebox: primary.data.jukebox, bossClears: primary.data.bossRush.clears, bossBest: primary.data.bossRush.bestSec },
      backup: { version: backup.version, shards: backup.data.techTree.shards, jukebox: backup.data.jukebox },
      stores: { shards: g.meta.data.shards, skins: skinStore.data.active, companion: window.__STARBLADE_DRONE_STORE__.getActive().id, mutators: [...mutatorStore.active], quests: hub.quests.data.completedTotal, jukebox: window.__STARBLADE_JUKEBOX__.getTrack().id, bossClears: hub.bossRush.records.clears, bossBest: hub.bossRush.records.bestSec },
    };
  });
  assert.equal(recovered.diag.loadSource, "backup"); assert.equal(recovered.diag.recoveredFromBackup, true);
  assert.equal(recovered.diag.corruptedPrimary, true); assert.equal(recovered.diag.restoredPrimary, true);
  assert.equal(recovered.diag.lastLoadError, "invalid_json");
  assert.equal(recovered.diag.exists, true); assert.equal(recovered.diag.valid, true); assert.equal(recovered.diag.backupExists, true); assert.equal(recovered.diag.backupValid, true);
  assert.equal(recovered.primary.format, "starblade-unified-save"); assert.equal(recovered.primary.version, 1); assert.equal(recovered.primary.checksumLen, 8);
  assert.equal(recovered.primary.shards, 444, "主档应自动恢复为上一份 shards=444 而不是被破坏的 1234");
  assert.equal(recovered.primary.skins, "cyber_emerald"); assert.equal(recovered.primary.companion, "aegis_pod");
  assert.deepEqual(recovered.primary.mutators, ["bloodlust"]); assert.equal(recovered.primary.quests, 9); assert.equal(recovered.primary.jukebox, "metal");
  assert.equal(recovered.primary.bossClears, 6); assert.equal(recovered.primary.bossBest, 61);
  assert.equal(recovered.backup.shards, 444); assert.equal(recovered.backup.jukebox, "metal");
  assert.equal(recovered.stores.shards, 444); assert.equal(recovered.stores.skins, "cyber_emerald"); assert.equal(recovered.stores.companion, "aegis_pod");
  assert.deepEqual(recovered.stores.mutators, ["bloodlust"]); assert.equal(recovered.stores.quests, 9); assert.equal(recovered.stores.jukebox, "metal");
  assert.equal(recovered.stores.bossClears, 6); assert.equal(recovered.stores.bossBest, 61, "其他六套系统也应一并退回上一份");

  // 6) 恢复后继续正常写入并持久化
  const afterRecovery = await page.evaluate(() => {
    const g = window.__STARBLADE__, save = window.__STARBLADE_UNIFIED_SAVE__;
    g.meta.addShards(1); // 444 → 445
    const res = save.writeSection("bossRush", { ...window.__STARBLADE_HUB__.bossRush.records, clears: 7 }, { source: "recovered_test" });
    const raw = JSON.parse(localStorage.getItem("starblade_save"));
    return { shards: g.meta.data.shards, resOk: res.ok, rawShards: raw.data.techTree.shards, rawClears: raw.data.bossRush.clears, valid: save.getDiagnostics().valid };
  });
  assert.equal(afterRecovery.shards, 445); assert.equal(afterRecovery.resOk, true); assert.equal(afterRecovery.rawShards, 445); assert.equal(afterRecovery.rawClears, 7);
  assert.equal(afterRecovery.valid, true);

  // 7) 布局与错误
  const layout = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout.sw <= layout.iw && layout.sh <= layout.ih);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.waitForTimeout(120);
  const layout1080 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight }));
  assert.ok(layout1080.sw <= layout1080.iw && layout1080.sh <= layout1080.ih);

  assert.deepEqual(errors, [], "Console errors: " + errors.join(" | "));
  console.log(JSON.stringify({
    sections: Object.fromEntries(U.UNIFIED_SECTION_KEYS.map(k => [k, { label: U.UNIFIED_SECTION_SPECS[k].label, legacyKey: U.UNIFIED_SECTION_SPECS[k].legacyKey }])),
    migrated: { diag: migrated.diag, raw: migrated.raw, backup: migrated.backup, stores: migrated.stores },
    mutated: { diag: mutated.diag, raw: mutated.raw, legacy: mutated.legacy, backupBossClears: mutated.backup.bossRush.clears },
    writeFail, afterWriteFail,
    beforeCorrupt, recovered, afterRecovery,
    layout, layout1080,
    consoleErrors: errors.length,
  }, null, 2));
  console.log("V0010 存档合一检查通过");
} finally {
  await browser?.close();
  server.kill();
}
