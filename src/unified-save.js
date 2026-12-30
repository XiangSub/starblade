// V0010 存档合一：科技树、涂装、伴侣机、词缀、任务、点唱机、Boss Rush 合成一份带版本号的文件。
// 旧分键存档在首次读取时自动迁移；每次写入先轮换上一份有效存档到备份键，主档写坏/读坏自动退回备份。
// 规范主档：starblade_save；备份：starblade_save_backup；旧分键仅作兼容镜像与迁移来源保留。

import { recoverInterrupted } from "./save-journal.js";

export const UNIFIED_SAVE_KEY = "starblade_save";
export const UNIFIED_BACKUP_KEY = "starblade_save_backup";
export const UNIFIED_FORMAT = "starblade-unified-save";
export const UNIFIED_SAVE_VERSION = 1;

export const UNIFIED_SECTION_KEYS = Object.freeze([
  "techTree", "skins", "companion", "mutators", "quests", "jukebox", "bossRush",
]);

const isPlainObject = v => !!v && typeof v === "object" && !Array.isArray(v);
const clone = v => {
  try { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); } catch { return undefined; }
};
const stableStringify = v => {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  const keys = Object.keys(v).sort();
  return `{${keys.map(k => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(",")}}`;
};
export const fnv1a = str => {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
};
const checksumFor = (version, data) => fnv1a(`${UNIFIED_FORMAT}|v${version}|${stableStringify(data)}`);

export const UNIFIED_SECTION_SPECS = Object.freeze({
  techTree: Object.freeze({
    label: "科技树", legacyKey: "starblade_save_v2",
    validate: v => isPlainObject(v),
    decodeLegacy: raw => JSON.parse(raw), encodeLegacy: v => JSON.stringify(v),
  }),
  skins: Object.freeze({
    label: "涂装", legacyKey: "starblade_skins_v1",
    validate: v => isPlainObject(v) && Array.isArray(v.unlocked),
    decodeLegacy: raw => JSON.parse(raw), encodeLegacy: v => JSON.stringify(v),
  }),
  companion: Object.freeze({
    label: "伴侣机", legacyKey: "starblade_drones_v1",
    validate: v => isPlainObject(v) && Array.isArray(v.unlocked),
    decodeLegacy: raw => JSON.parse(raw), encodeLegacy: v => JSON.stringify(v),
  }),
  mutators: Object.freeze({
    label: "词缀", legacyKey: "starblade_mutators_v1",
    validate: v => Array.isArray(v) && v.every(id => typeof id === "string"),
    decodeLegacy: raw => JSON.parse(raw), encodeLegacy: v => JSON.stringify(v),
  }),
  quests: Object.freeze({
    label: "任务", legacyKey: "starblade_quests_v1",
    validate: v => isPlainObject(v) && Array.isArray(v.active),
    decodeLegacy: raw => JSON.parse(raw), encodeLegacy: v => JSON.stringify(v),
  }),
  jukebox: Object.freeze({
    label: "点唱机", legacyKey: "starblade_jukebox_v1",
    validate: v => typeof v === "string" && v.length > 0 && v.length <= 120,
    decodeLegacy: raw => { const t = String(raw).trim(); return t.startsWith('"') ? JSON.parse(t) : t; }, encodeLegacy: v => String(v),
  }),
  bossRush: Object.freeze({
    label: "首领连战", legacyKey: "starblade_boss_rush_v1",
    validate: v => isPlainObject(v),
    decodeLegacy: raw => JSON.parse(raw), encodeLegacy: v => JSON.stringify(v),
  }),
});

export function validateSection(section, value, specs = UNIFIED_SECTION_SPECS) {
  const spec = specs[section];
  if (!spec) return false;
  try { return !!spec.validate(value); } catch { return false; }
}
export function sanitizeSections(rawSections, { specs = UNIFIED_SECTION_SPECS, allowPartial = true } = {}) {
  if (!isPlainObject(rawSections)) return { ok: false, error: "sections_not_object", data: null, invalidSections: [...UNIFIED_SECTION_KEYS] };
  const data = {};
  const invalidSections = [];
  for (const key of Object.keys(specs)) {
    if (!(key in rawSections)) {
      if (!allowPartial) invalidSections.push(key);
      continue;
    }
    const v = clone(rawSections[key]);
    if (validateSection(key, v, specs)) data[key] = v;
    else invalidSections.push(key);
  }
  if (invalidSections.length) return { ok: false, error: "invalid_section", data: null, invalidSections };
  return { ok: true, data, invalidSections: [] };
}
export function buildUnifiedPayload(data, { savedAt = Date.now(), version = UNIFIED_SAVE_VERSION } = {}) {
  const clean = clone(data) || {};
  return {
    format: UNIFIED_FORMAT, version, savedAt,
    checksum: checksumFor(version, clean),
    data: clean,
  };
}
export function decodeUnifiedPayload(raw, { specs = UNIFIED_SECTION_SPECS, currentVersion = UNIFIED_SAVE_VERSION } = {}) {
  let parsed;
  try { parsed = typeof raw === "string" ? JSON.parse(raw) : raw; } catch { return { ok: false, error: "invalid_json" }; }
  if (!isPlainObject(parsed)) return { ok: false, error: "not_object" };
  // 兼容 v0 平铺包（带 version 或仅含分区的对象）自动迁移到当前版本
  if (!parsed.format && (parsed.version === 0 || parsed.version === undefined) && isPlainObject(parsed.data || parsed)) {
    const rawData = parsed.data || parsed;
    const clean = {};
    let found = 0;
    for (const key of Object.keys(specs)) {
      if (key in rawData) {
        const v = clone(rawData[key]);
        if (validateSection(key, v, specs)) { clean[key] = v; found++; }
        else return { ok: false, error: "invalid_section", invalidSections: [key] };
      }
    }
    if (!found) return { ok: false, error: "invalid_payload" };
    const migrated = buildUnifiedPayload(clean, { savedAt: Date.now(), version: currentVersion });
    return { ok: true, ...migrated, migratedFromVersion: 0 };
  }
  if (parsed.format !== UNIFIED_FORMAT) return { ok: false, error: "bad_format" };
  const version = Number(parsed.version);
  if (!Number.isFinite(version) || version < 1) return { ok: false, error: "bad_version" };
  if (version > currentVersion) return { ok: false, error: "future_version", version };
  if (version < currentVersion) {
    // 旧版 unified 包（v0 之外）：校验后按当前版本重封装
    const check = sanitizeSections(parsed.data || {}, { specs });
    if (!check.ok) return { ok: false, error: check.error, invalidSections: check.invalidSections };
    const migrated = buildUnifiedPayload(check.data, { savedAt: Date.now(), version: currentVersion });
    return { ok: true, ...migrated, migratedFromVersion: version };
  }
  if (typeof parsed.checksum !== "string") return { ok: false, error: "missing_checksum" };
  const check = sanitizeSections(parsed.data || {}, { specs });
  if (!check.ok) return { ok: false, error: check.error, invalidSections: check.invalidSections };
  const expect = checksumFor(version, check.data);
  if (parsed.checksum !== expect) return { ok: false, error: "checksum_mismatch", expected: expect, actual: parsed.checksum };
  return {
    ok: true, format: UNIFIED_FORMAT, version,
    savedAt: Number(parsed.savedAt) || 0,
    checksum: parsed.checksum, data: check.data,
  };
}

export class UnifiedSaveStore {
  constructor(storage = (typeof localStorage !== "undefined" ? localStorage : null), opts = {}) {
    this.storage = storage;
    this.primaryKey = opts.primaryKey || UNIFIED_SAVE_KEY;
    this.backupKey = opts.backupKey || UNIFIED_BACKUP_KEY;
    this.version = opts.version || UNIFIED_SAVE_VERSION;
    this.specs = opts.specs || UNIFIED_SECTION_SPECS;
    this._loaded = false;
    this._data = {};
    this._meta = {
      loadSource: "unloaded", recoveredFromBackup: false, corruptedPrimary: false,
      migratedFromLegacy: false, migratedSections: [], skippedLegacy: [],
      lastLoadError: null, lastSave: null, lastSaveError: null, lastBackupResult: null,
      lastSavedAt: 0, restoredPrimary: false, legacyBundleMigrated: false,
    };
    this.log = [];
  }
  _get(key) { try { return this.storage ? this.storage.getItem(key) : null; } catch { return null; } }
  _set(key, value) {
    if (!this.storage) return { ok: false, error: "no_storage" };
    try { this.storage.setItem(key, value); return { ok: true }; } catch (e) { return { ok: false, error: "set_failed", message: String(e?.message || e) }; }
  }
  _log(action, detail = {}) {
    this.log.push({ at: Date.now(), action, ...detail });
    if (this.log.length > 80) this.log.shift();
  }
  _decode(raw) { return decodeUnifiedPayload(raw, { specs: this.specs, currentVersion: this.version }); }
  _migrateLegacySections() {
    const sections = {}; const migrated = []; const skipped = [];
    for (const section of UNIFIED_SECTION_KEYS) {
      const spec = this.specs[section];
      if (!spec) continue;
      const raw = this._get(spec.legacyKey);
      if (raw == null) continue;
      try {
        const val = clone(spec.decodeLegacy(raw));
        if (validateSection(section, val, this.specs)) { sections[section] = val; migrated.push(section); }
        else skipped.push({ section, reason: "invalid_shape" });
      } catch { skipped.push({ section, reason: "invalid_json" }); }
    }
    return { sections, migrated, skipped };
  }
  _commit(sections, { source = "save", mirrorLegacy = true, rotateBackup = true } = {}) {
    const check = sanitizeSections(sections, { specs: this.specs });
    if (!check.ok) return { ok: false, error: check.error, invalidSections: check.invalidSections, rolledBack: false };
    const payload = buildUnifiedPayload(check.data, { savedAt: Date.now(), version: this.version });
    const serialized = JSON.stringify(payload);
    const currentRaw = this._get(this.primaryKey);
    let currentValid = false;
    if (currentRaw != null) currentValid = this._decode(currentRaw).ok;
    let backupRaw = this._get(this.backupKey);
    let backupValid = false;
    if (backupRaw != null) backupValid = this._decode(backupRaw).ok;
    // 写入前把上一份有效主档轮换到备份；绝不拿损坏的主档覆盖备份
    if (rotateBackup && currentRaw != null && currentValid) {
      const bres = this._set(this.backupKey, currentRaw);
      if (!bres.ok) {
        this._meta.lastSaveError = "backup_write_failed";
        this._log("backup_write_failed", { source });
        return { ...bres, ok: false, error: "backup_write_failed", rolledBack: true, primaryUntouched: true };
      }
      backupRaw = currentRaw; backupValid = true;
    }
    const pres = this._set(this.primaryKey, serialized);
    if (!pres.ok) {
      // 主档写入失败：退回上一份（未改动则保持原主档；被破坏则恢复备份）
      let rolledBack = false;
      if (currentRaw != null && currentValid) {
        if (this._get(this.primaryKey) === currentRaw) rolledBack = true;
        else { const rr = this._set(this.primaryKey, currentRaw); rolledBack = rr.ok; }
      } else if (backupRaw != null && backupValid) {
        if (this._get(this.primaryKey) === backupRaw) rolledBack = true;
        else { const rr = this._set(this.primaryKey, backupRaw); rolledBack = rr.ok; }
      }
      this._meta.lastSaveError = "write_failed";
      this._log("write_failed", { source, rolledBack });
      return { ...pres, ok: false, error: "write_failed", rolledBack, backupAvailable: backupValid };
    }
    // 回读校验：读回损坏则恢复上一份
    const readback = this._decode(this._get(this.primaryKey));
    if (!readback.ok) {
      let restored = false;
      if (currentRaw != null && currentValid) restored = this._set(this.primaryKey, currentRaw).ok;
      else if (backupRaw != null && backupValid) restored = this._set(this.primaryKey, backupRaw).ok;
      this._meta.lastSaveError = "verify_failed";
      this._log("verify_failed", { source, restored, reason: readback.error });
      return { ok: false, error: "verify_failed", rolledBack: restored, reason: readback.error };
    }
    // 首次保存或备份缺失时建立基线备份，保证之后任何一次主档损坏都有上一份可退
    if (this._get(this.backupKey) == null) {
      const bres = this._set(this.backupKey, serialized);
      this._meta.lastBackupResult = bres.ok ? "baseline_created" : "baseline_failed";
    } else {
      this._meta.lastBackupResult = rotateBackup && currentValid ? "rotated_previous" : "kept_existing";
    }
    // 兼容旧版本分键镜像（仅主档写入成功后镜像；失败时保留旧值）
    const mirrored = [];
    if (mirrorLegacy) {
      for (const section of Object.keys(check.data)) {
        const spec = this.specs[section];
        if (!spec) continue;
        try {
          const enc = spec.encodeLegacy(check.data[section]);
          if (this._set(spec.legacyKey, enc).ok) mirrored.push(section);
        } catch {}
      }
    }
    this._meta.lastSave = {
      ok: true, source, version: this.version, savedAt: payload.savedAt, checksum: payload.checksum,
      sections: Object.keys(check.data), mirrored, backup: this._meta.lastBackupResult,
    };
    this._meta.lastSaveError = null;
    this._meta.lastSavedAt = payload.savedAt;
    this._log("save", { source, version: this.version, sections: Object.keys(check.data), backup: this._meta.lastBackupResult });
    return { ok: true, sectionCount: Object.keys(check.data).length, version: this.version, savedAt: payload.savedAt, checksum: payload.checksum, mirrored, backup: this._meta.lastBackupResult };
  }
  _ensureLoaded() {
    if (this._loaded) return;
    this._loaded = true;
    this._loadInternal();
  }
  _loadInternal({ force = false } = {}) {
    const primaryRaw = this._get(this.primaryKey);
    if (primaryRaw != null) {
      const dec = this._decode(primaryRaw);
      if (dec.ok) {
        this._data = dec.data;
        this._meta.loadSource = "primary";
        this._meta.recoveredFromBackup = false; this._meta.corruptedPrimary = false;
        this._meta.migratedFromLegacy = false; this._meta.migratedSections = [];
        this._meta.lastLoadError = null;
        this._meta.restoredPrimary = false;
        this._meta.lastSavedAt = dec.savedAt || 0;
        this._meta.legacyBundleMigrated = dec.migratedFromVersion != null;
        if (dec.migratedFromVersion != null) {
          // 旧版 unified 包自动重写为当前版本
          this._commit(this._data, { source: "unified_upgrade", mirrorLegacy: true, rotateBackup: false });
        }
        this._log("load", { source: "primary", version: dec.version, sections: Object.keys(this._data) });
        return;
      }
      // 主档损坏：尝试备份
      this._meta.corruptedPrimary = true;
      this._meta.lastLoadError = dec.error || "invalid_primary";
      const backupRaw = this._get(this.backupKey);
      if (backupRaw != null) {
        const bdec = this._decode(backupRaw);
        if (bdec.ok) {
          const rr = this._set(this.primaryKey, backupRaw);
          this._data = bdec.data;
          this._meta.loadSource = "backup";
          this._meta.recoveredFromBackup = true;
          this._meta.restoredPrimary = rr.ok;
          this._meta.migratedFromLegacy = false; this._meta.migratedSections = [];
          this._meta.lastSavedAt = bdec.savedAt || 0;
          this._log("recover_backup", { error: dec.error, restoredPrimary: rr.ok });
          return;
        }
        this._meta.lastLoadError = `${dec.error}+backup_${bdec.error}`;
      }
      // 主档与备份都坏：尝试旧分键迁移；否则返回空档等待默认值/后续保存修复
      const mig = this._migrateLegacySections();
      if (mig.migrated.length) {
        this._data = mig.sections;
        this._meta.loadSource = "legacy_after_corrupt";
        this._meta.recoveredFromBackup = false;
        this._meta.migratedFromLegacy = true; this._meta.migratedSections = mig.migrated; this._meta.skippedLegacy = mig.skipped;
        this._commit(this._data, { source: "legacy_after_corrupt", mirrorLegacy: false, rotateBackup: false });
        this._log("migrate_legacy_after_corrupt", { migrated: mig.migrated });
        return;
      }
      this._data = {};
      this._meta.loadSource = "fresh_after_corrupt";
      this._meta.recoveredFromBackup = false;
      this._meta.migratedFromLegacy = false; this._meta.migratedSections = [];
      this._log("both_corrupt_fresh", { error: this._meta.lastLoadError });
      return;
    }
    // 无主档：自动迁移旧分键
    const mig = this._migrateLegacySections();
    if (mig.migrated.length) {
      this._data = mig.sections;
      this._meta.loadSource = "legacy_migration";
      this._meta.recoveredFromBackup = false; this._meta.corruptedPrimary = false;
      this._meta.migratedFromLegacy = true; this._meta.migratedSections = mig.migrated; this._meta.skippedLegacy = mig.skipped;
      this._meta.lastLoadError = null;
      this._commit(this._data, { source: "legacy_migration", mirrorLegacy: false, rotateBackup: false });
      this._log("migrate_legacy", { migrated: mig.migrated, skipped: mig.skipped });
      return;
    }
    this._data = {};
    this._meta.loadSource = "fresh";
    this._meta.recoveredFromBackup = false; this._meta.corruptedPrimary = false;
    this._meta.migratedFromLegacy = false; this._meta.migratedSections = []; this._meta.skippedLegacy = [];
    this._meta.lastLoadError = null;
    this._log("load", { source: "fresh" });
  }
  reload() {
    this._loaded = false; this._data = {};
    this._loadInternal({ force: true });
    return this.getData();
  }
  getData() {
    this._ensureLoaded();
    return clone(this._data) || {};
  }
  hasSection(section) {
    this._ensureLoaded();
    return section in this._data;
  }
  readSection(section) {
    if (!UNIFIED_SECTION_KEYS.includes(section)) return null;
    this._ensureLoaded();
    if (section in this._data) return clone(this._data[section]);
    // 主档存在但缺少该分区时，尝试从该分区的旧分键补齐迁移
    const spec = this.specs[section];
    if (!spec) return null;
    const raw = this._get(spec.legacyKey);
    if (raw == null) return null;
    try {
      const val = clone(spec.decodeLegacy(raw));
      if (!validateSection(section, val, this.specs)) return null;
      this.writeSection(section, val, { source: "legacy_fill" });
      return clone(val);
    } catch { return null; }
  }
  writeSection(section, value, { source = "api" } = {}) {
    if (!UNIFIED_SECTION_KEYS.includes(section)) return { ok: false, error: "unknown_section", rolledBack: false };
    this._ensureLoaded();
    const v = clone(value);
    if (!validateSection(section, v, this.specs)) return { ok: false, error: "invalid_section", section, rolledBack: false };
    const nextData = { ...this._data, [section]: v };
    const res = this._commit(nextData, { source: source || section, mirrorLegacy: true, rotateBackup: true });
    // 保持会话内数据一致（即使磁盘写失败，由 reload/下次启动退回上一份）
    this._data = nextData;
    return res;
  }
  bootstrap(defaults = {}, { source = "bootstrap" } = {}) {
    this._ensureLoaded();
    const nextData = { ...this._data };
    let changed = false;
    const filled = [];
    for (const section of UNIFIED_SECTION_KEYS) {
      if (section in nextData) continue;
      if (!(section in defaults) || defaults[section] === undefined || defaults[section] === null) continue;
      const v = clone(defaults[section]);
      if (!validateSection(section, v, this.specs)) continue;
      nextData[section] = v; changed = true; filled.push(section);
    }
    const primaryRaw = this._get(this.primaryKey);
    const primaryValid = primaryRaw != null && this._decode(primaryRaw).ok;
    if (!primaryValid || changed) {
      const res = this._commit(nextData, { source, mirrorLegacy: false, rotateBackup: primaryValid });
      this._data = nextData;
      return { ...res, changed, filled, initialized: true };
    }
    // 已有有效主档且备份缺失时建立基线备份
    let baseline = null;
    if (this._get(this.backupKey) == null) {
      const b = this._set(this.backupKey, primaryRaw);
      baseline = b.ok;
    }
    this._data = nextData;
    return { ok: true, changed: false, filled: [], initialized: false, baselineBackup: baseline };
  }
  exportSnapshot() {
    this._ensureLoaded();
    return buildUnifiedPayload(this._data, { savedAt: Date.now(), version: this.version });
  }
  importSnapshot(snapshot, { source = "import" } = {}) {
    let payload = snapshot;
    if (typeof snapshot === "string") {
      const dec = this._decode(snapshot);
      if (!dec.ok) return { ok: false, error: dec.error, rolledBack: false };
      payload = dec;
    }
    if (!isPlainObject(payload) || !isPlainObject(payload.data)) return { ok: false, error: "invalid_snapshot", rolledBack: false };
    const check = sanitizeSections(payload.data, { specs: this.specs });
    if (!check.ok) return { ok: false, error: check.error, invalidSections: check.invalidSections, rolledBack: false };
    this._ensureLoaded();
    const res = this._commit(check.data, { source, mirrorLegacy: true, rotateBackup: true });
    if (res.ok) this._data = check.data;
    return res;
  }
  getDiagnostics() {
    this._ensureLoaded();
    const primaryRaw = this._get(this.primaryKey);
    const backupRaw = this._get(this.backupKey);
    const pdec = primaryRaw != null ? this._decode(primaryRaw) : null;
    const bdec = backupRaw != null ? this._decode(backupRaw) : null;
    return {
      key: this.primaryKey, backupKey: this.backupKey, format: UNIFIED_FORMAT, version: this.version,
      exists: primaryRaw != null, valid: !!(pdec && pdec.ok), backupExists: backupRaw != null, backupValid: !!(bdec && bdec.ok),
      sections: UNIFIED_SECTION_KEYS.map(section => ({
        key: section, label: this.specs[section]?.label || section, legacyKey: this.specs[section]?.legacyKey || null,
        present: section in this._data,
      })),
      data: clone(this._data) || {},
      meta: { ...this._meta, migratedSections: [...this._meta.migratedSections] },
      counts: {
        migrated: this._meta.migratedSections.length,
        skippedLegacy: this._meta.skippedLegacy.length,
        sectionsPresent: UNIFIED_SECTION_KEYS.filter(s => s in this._data).length,
      },
      bytes: primaryRaw ? primaryRaw.length : 0, backupBytes: backupRaw ? backupRaw.length : 0,
      recentLog: this.log.slice(-8).map(e => ({ ...e })),
    };
  }
}

recoverInterrupted(globalThis.localStorage); // 上次有一笔买卖存到一半就关了的话，先退回去再读档
export const unifiedSave = new UnifiedSaveStore();
if (typeof window !== "undefined") window.__STARBLADE_UNIFIED_SAVE__ = unifiedSave;
export default unifiedSave;
