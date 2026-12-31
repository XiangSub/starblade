// Independent Overdrive Addon Bootstrapper (Zero edits to game.js/main.js/index.html!)
// Wires: Companion Drones, 6 Combat Mutators, 5-Round Boss Rush, 4-Track Music Jukebox,
//        Tab DPS Telemetry, Dual-Stick Gamepad, 7-Tab Cyber Hub, F12 Screenshot & Window Title.
import { remapKey } from "./settings.js";
import { GamepadController } from "./gamepad.js";
import { WardrobeCodexUI } from "./wardrobe-codex.js";
import { CompanionController, droneStore } from "./companion.js";
import { MutatorEngine, mutatorStore } from "./mutators.js";
import { BossRushController } from "./boss-rush.js";
import { MusicJukebox } from "./jukebox.js";
import { CombatTelemetry } from "./telemetry.js";
import { StyleAnnouncer } from "./announcer.js";
import { SupplyDropManager } from "./supply-drop.js";
import { QuestBoard } from "./quests.js";
import { HordeCarnageMode } from "./horde-mode.js";
import { BlackMarketShop } from "./black-market.js";
import { HighlightRecorder } from "./recorder.js";
import { WeaponSheatheMode } from "./weapon-sheathe.js";
import { WEAPONS } from "./weapons.js";

function hookGameSystems(game, { companion, mutators, bossRush, telemetry, announcer, supplyDrops, quests, horde, market }) {
  const events = game.events;
  events.on("title", () => {
    bossRush.abort();
    horde.stop(false);
  });
  events.on("start", ({ kind }) => {
    if (kind !== "bossRush") bossRush.abort();
    if (kind !== "horde") horde.stop(false);
    for (const system of [companion, telemetry, announcer, supplyDrops, market]) system.reset();
    if (!game.trial) mutators.onRunStart();
  });
  events.on("wave", () => {
    if (!game.trial) mutators.onWaveSpawn();
  });
  events.on("before:step", event => {
    if (!game.trial && mutatorStore.has("hyper_speed")) event.dt = Math.min(0.055, event.dt * 1.22);
  });
  events.on("step", ({ dt, realDt }) => {
    if (dt && game.mode === "playing" && !game.trial) {
      companion.update(dt);
      mutators.update(dt);
      supplyDrops.update(dt);
      market.update(dt);
    }
    bossRush.update(realDt);
    horde.update(realDt);
    announcer.update(realDt);
    telemetry.update(realDt);
  });
  events.on("draw", ({ ctx, isBloom }) => {
    if (game.trial) return;
    supplyDrops.draw(ctx, isBloom);
    companion.draw(ctx, isBloom);
  });
  events.on("before:hit", event => {
    const fury = supplyDrops.getFuryMults();
    if (!game.trial && fury.dmg > 1) event.damage = Math.round(event.damage * fury.dmg);
  });
  events.on("hit", ({ damage, isCrit, isBarrelKill }) => {
    telemetry.record(isBarrelKill ? "barrel" : isCrit ? "crit" : "weapon", damage);
  });
  events.on("before:hurt", event => {
    if (!game.trial && mutatorStore.has("glass_cannon")) event.damage = Math.round(event.damage * 2);
  });
  events.on("kill", ({ enemy: e, isBarrelKill }) => {
    if (!game.trial) mutators.onKill(e);
    announcer.onKill(e, isBarrelKill);
    horde.onKill(e);
    if (!game.sandbox && e) {
      quests.advance("kills", 1);
      const wId = game.weapon?.id;
      if (wId === "scythe") quests.advance("kills_scythe", 1);
      if (wId === "daggers") quests.advance("kills_daggers", 1);
      if (wId === "lance") quests.advance("kills_lance", 1);
      if (e.elite) quests.advance("elites", 1);
      if (e.isBoss) quests.advance("boss_kills", 1);
      if (!game.trial && mutatorStore.active.size > 0) quests.advance("mutator_kills", 1);
    }
    if (!game.trial && droneStore.getActive().id === "nova_collector" && !game.sandbox && e) {
      const extra = Math.max(1, Math.round((e.shardDrop || 2) * 0.25));
      game.runShards += extra;
      game.meta?.addShards?.(extra);
    }
  });
  events.on("barrel", () => quests.advance("barrels", 1));
  events.on("supply", () => quests.advance("supplies", 1));
  events.on("parry", () => {
    announcer.onParry();
    if (!game.sandbox) quests.advance("parries", 1);
  });
  events.on("dodge", () => {
    announcer.onPerfectDodge();
    if (!game.sandbox) quests.advance("dodges", 1);
  });
  events.on("before:advance", event => {
    if (horde.active || (bossRush.active && bossRush.onStageClearOverride())) event.handled = true; // 别人已经接手的不要改回去
  });
  events.on("pick", event => {
    if (!bossRush.active) return;
    event.handled = true;
    bossRush.onAfterUpgradePick();
  });
}

export function initStarbladeAddon() {
  let tries = 0;
  const timer = setInterval(() => {
    const game = window.__STARBLADE__;
    if (!game && tries++ < 80) return;
    clearInterval(timer);
    if (!game || window.__STARBLADE_HUB__) return;

    const telemetry = new CombatTelemetry(game);
    const companion = new CompanionController(game, telemetry);
    const mutators = new MutatorEngine(game);
    const bossRush = new BossRushController(game);
    const jukebox = new MusicJukebox(game);
    const announcer = new StyleAnnouncer(game);
    const supplyDrops = new SupplyDropManager(game, announcer);
    const quests = new QuestBoard(game);
    const horde = new HordeCarnageMode(game);
    const market = new BlackMarketShop(game);
    const recorder = new HighlightRecorder(game);
    const sheathe = new WeaponSheatheMode(game);
    hookGameSystems(game, { companion, mutators, bossRush, telemetry, announcer, supplyDrops, quests, horde, market });

    const gamepad = new GamepadController(game, (status, connected) => {
      game.ui?.showToast?.(
        connected ? "手柄已连接" : "手柄已断开",
        connected ? `${status.name.slice(0, 40)} · 双摇杆360°与震动已启用` : "已自动切回键鼠操控",
        connected ? "#1ed760" : "#94a3b8"
      );
      if (hub.open && hub.activeTab === "bestiary") hub.renderBody();
    });

    const hub = new WardrobeCodexUI(game, { gamepad, bossRush, jukebox, telemetry, quests, supplyDrops, horde, market, recorder });
    window.__STARBLADE_HUB__ = hub;
    window.__STARBLADE_GAMEPAD__ = gamepad;
    window.__STARBLADE_COMPANION__ = companion;
    window.__STARBLADE_BOSSRUSH__ = bossRush;
    window.__STARBLADE_JUKEBOX__ = jukebox;
    window.__STARBLADE_TELEMETRY__ = telemetry;
    window.__STARBLADE_ANNOUNCER__ = announcer;
    window.__STARBLADE_SUPPLY__ = supplyDrops;
    window.__STARBLADE_QUESTS__ = quests;
    window.__STARBLADE_HORDE__ = horde;
    window.__STARBLADE_MARKET__ = market;
    window.__STARBLADE_RECORDER__ = recorder;

    // F12 Instant Lossless Screenshot & N Live Music Track Switch
    const captureShot = async () => {
      if (window.starbladeDesktop?.captureScreenshot) {
        const res = await window.starbladeDesktop.captureScreenshot();
        if (res?.ok) game.ui?.showToast?.("高清战局截屏已保存", res.fileName, "#38f2ff");
        return;
      }
      const canvas = document.getElementById("game-canvas");
      if (canvas) {
        const a = document.createElement("a");
        a.href = canvas.toDataURL("image/png");
        a.download = `STARBLADE-${Date.now()}.png`;
        a.click();
        game.ui?.showToast?.("截屏已保存", "已导出高清 PNG 画面", "#38f2ff");
      }
    };
    window.__STARBLADE_CAPTURE_SHOT__ = captureShot;

    // V0019 换刃连携：输入层只负责转发，换刃斩/连段继承/每把 5 秒冷却在 game.hotSwapWeapon 内统一结算。
    const hotSwapWeapon = (dir = 1, wheel = false) => {
      if (game.mode !== "playing" || game.trial) return null;
      return game.hotSwapWeapon?.(dir, wheel) || null;
    };
    window.__STARBLADE_HOTSWAP__ = hotSwapWeapon;

    const anyUiOpen = () => !!(hub.open || market.open || game.world?.blocksCombatInput || document.querySelector(".overlay:not(.hidden)"));
    window.addEventListener("keydown", e => {
      if (e.code === "F12") {
        e.preventDefault();
        captureShot();
      } else if (remapKey(e.code) === "KeyN" && !e.ctrlKey && !e.metaKey && !e.altKey && !anyUiOpen()) {
        jukebox.nextTrack();
      } else if (remapKey(e.code) === "KeyV" && !e.repeat && !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.altKey && !anyUiOpen()) {
        if (!window.__STARBLADE_ICE_BOWLING__?.findKickTarget?.()) hotSwapWeapon(1); // 旁边有冻住的人，这一下是踢冰雕
      }
    });
    window.addEventListener("wheel", e => {
      if (game.mode === "playing" && !anyUiOpen() && Math.abs(e.deltaY) >= 24) {
        hotSwapWeapon(e.deltaY > 0 ? 1 : -1, true);
      }
    }, { passive: true });

    // Dynamic Desktop Window Title reflecting live mode, Boss Rush, weapon & active track
    if (window.starbladeDesktop?.setTitle) {
      let lastTitle = "";
      setInterval(() => {
        const nextTitle = horde.active
          ? `星刃裂渊 STARBLADE — 永动狂潮 ${horde.threatLv} 级 · ${game.weapon?.name || ""}`
          : bossRush.active
          ? `星刃裂渊 STARBLADE — 首领连战 ${bossRush.roundIdx + 1}/6 · ${game.weapon?.name || ""}`
          : game.mode === "playing"
          ? `星刃裂渊 STARBLADE — 第 ${game.stageIdx + 1} 关 · ${game.weapon?.name || ""}`
          : "星刃裂渊";
        if (nextTitle !== lastTitle) {
          lastTitle = nextTitle;
          Promise.resolve(window.starbladeDesktop.setTitle(nextTitle)).catch(() => {});
        }
      }, 900);
    }
  }, 50);
}

if (typeof window !== "undefined" && !window.__STARBLADE_ADDON_STARTED__) {
  window.__STARBLADE_ADDON_STARTED__ = true;
  initStarbladeAddon();
}
