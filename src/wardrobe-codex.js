import { traits } from "./content/elite-traits.js";
import { renderUnitImage } from "./content/unit-image.js";
// Self-Contained Cyber Hub Drawer for STARBLADE 2.2 ("OVERDRIVE ARSENAL")
// 7 Tabs: Skins (8) | Companion Drones (4) | Abyssal Mutators (6) | Boss Rush Cup (5 Rounds) |
//         Combat Music Jukebox (4 Tracks + Live Spectrum) | Custom Arena Lab | Bestiary & Gamepad/Desktop Tools

import { SKINS, DIY_FINISHES, skinStore } from "./skins.js";
import { WEAPONS, getWeapon } from "./weapons.js";
import { characterStore } from "./characters.js";
import { heroPortraitPath } from "./portraits.js";
import { drawRonin } from "./world/ronin.js";
import { createEnemy, createStageTerrain, spawnWaveEnemies } from "./enemies.js";
import { DRONES, droneStore } from "./companion.js";
import { MUTATORS, mutatorStore } from "./mutators.js";
import { BOSS_RUSH_ROUNDS, formatSplit } from "./boss-rush.js";
import { TRACKS } from "./jukebox.js";
import { formatTime } from "./horde-mode.js";
import { createBackup, progressOf, readBackup, restoreBackup } from "./save-backup.js";
import { LABS_OPEN } from "./labs.js";

const BESTIARY = [
  { key: "rusher",   name: "裂爪突击虫",   tier: "先锋近战", color: "#ff3b6b", hp: 54,   spd: 158, tip: "红线蓄力后高速扑击，贴脸按右键弹反可瞬间眩晕并刷新冷却。" },
  { key: "shooter",  name: "棱镜炮手",     tier: "精准火力", color: "#ff9f1c", hp: 48,   spd: 96,  tip: "开火后绕柱装填，贴身会先后跳。等双炮口亮起再准备弹反。" },
  { key: "spread",   name: "脉冲散射体",   tier: "弹幕压制", color: "#fb7185", hp: 78,   spd: 82,  tip: "半血后变成快慢两层扇射。看金色菱形预判反击弹的位置，先躲快弹再迎慢弹。" },
  { key: "assassin", name: "幻影刺客",     tier: "瞬移背刺", color: "#c084fc", hp: 64,   spd: 188, tip: "红色实圈里的三角是真身，紫色虚圈里的叉是残影。朝真身弹反。" },
  { key: "bomber",   name: "自爆星雷蜂",   tier: "高爆危险", color: "#ff5c33", hp: 44,   spd: 176, tip: "近身倒计时引爆！按右键弹反或重镰击退可直接把它踢进怪堆连锁大爆炸！" },
  { key: "sniper",   name: "轨道狙击手",   tier: "超视距狙击", color: "#38bdf8", hp: 68, spd: 88,  tip: "蓝线转金锁头后射出超高速金弹，躲掩体柱后或瞬间右键劈返可一发反秒！" },
  { key: "summoner", name: "蜂巢召唤体",   tier: "高优母体", color: "#a855f7", hp: 150,  spd: 62,  tip: "周期召唤高速突击蜂，切入优先秒杀或引爆附近油桶速清。" },
  { key: "warden",   name: "重装光束骑士", tier: "重甲激光", color: "#f97316", hp: 195,  spd: 70,  tip: "柱子能挡住激光。双骑士之间的橙线会挡住剑气，靠近挥刀斩断可使其失效四秒。" },
  { key: "twin_b", name: "绯红狙影", tier: "双子 · 远程", color: "#ff3b6b", hp: 780, spd: 175, tip: "留意狙击预警，绕柱躲开射线。另一名双子倒下后会狂暴。" },
  { key: "twin_a",   name: "极光幻影", tier: "双子 · 近战", color: "#c084fc", hp: 780, spd: 210, tip: "极光幻影与绯红狙影双人协同；先击倒一人会触发另一人狂暴，建议同步压血并弹反打入 X 终结斩！" },
  { key: "boss",     name: "星渊巨像", tier: "第 10 关终极首领", color: "#f5c451", hp: 1750, spd: 108, tip: "三阶段终极兵器（65%/30% 切阶段召小怪+十字激光）。弹反冲锋或金球触发 2.5× 易伤并削韧接 X 终结！" },
  { key: "carrier",  name: "天基轰炸母舰", tier: "3 号无畏首领", color: "#38f2ff", hp: 1980, spd: 86, tip: "全新轨道无畏母舰！可呼唤地毯式红圈天基轰炸、双翼宽幅激光与蜂群机库弹射；弹反金球迅速削韧反杀！" },
];

const ARENA_PRESETS = [
  ...traits.map(trait => ({ id: "trait_" + trait.id, name: "精英 · " + trait.label, desc: trait.tip,
    layout: "open_barrels", entries: [], trait })),
  { id: "warden_wall", name: "双骑士 · 斩断能量墙", desc: "远处发剑气观察拦截，靠近后挥刀切断橙线，趁四秒空档反击。", layout: "open_barrels", elites: false, entries: [{ type: "warden", n: 2 }] },
  { id: "assassin_feint", name: "刺客 · 虚实落点", desc: "练习中每次都出假动作。看红色实圈弹反，别追紫色虚影。", layout: "open_barrels", elites: false, entries: [{ type: "assassin", n: 1 }] },
  { id: "spread_fan", name: "散射体 · 双层扇射", desc: "散射体以半血入场，观察两排预警与金色菱形的位置。", layout: "open_barrels", elites: false, entries: [{ type: "spread", n: 1 }] },
  { id: "shooter_cover", name: "炮手 · 绕柱与后跳", desc: "绕到柱后追击炮手，贴近观察后跳与双炮口预警。", layout: "twin_pillars", elites: false, entries: [{ type: "shooter", n: 1 }] },
  { id: "barrel_mania", name: "油桶自爆狂潮", desc: "熔炉多油桶地形 + 10 只自爆星雷蜂 + 4 突击虫，一刀连锁大清屏！", layout: "furnace", elites: false, fullEnergy: true, entries: [{ type: "bomber", n: 10 }, { type: "rusher", n: 4 }] },
  { id: "parry_dojo",   name: "轨道狙击打铁道场", desc: "四柱掩体 + 4 名轨道狙击手 + 4 散射体，专练极致连续弹反与擦弹慢放！", layout: "quad_cover", elites: true, fullEnergy: false, entries: [{ type: "sniper", n: 4 }, { type: "spread", n: 4 }] },
  { id: "tri_kings",    name: "终焉三王 · 极限地狱", desc: "天基轰炸母舰 + 星渊巨像 + 双子刺客同台降临！终极操作试炼！", layout: "boss_pillars", elites: false, fullEnergy: true, entries: [{ type: "carrier", n: 1 }, { type: "boss", n: 1 }, { type: "twin_a", n: 1 }] },
  { id: "musou_20",     name: "20 怪无双割草", desc: "20 名混编机械军团 + 精英词缀，推荐裂渊重镰或相位回旋刃体验割草快感！", layout: "twin_pillars", elites: true, fullEnergy: true, entries: [{ type: "rusher", n: 8 }, { type: "shooter", n: 4 }, { type: "bomber", n: 4 }, { type: "assassin", n: 2 }, { type: "summoner", n: 2 }] },
];

const PREVIEW_SIZE = 176, PREVIEW_PX = 528; // 换装预览按 176 排版，按 528 像素画，高分屏不糊
const BESTIARY_PX = 320;

// 敌人画在画布正中，四周留白很大；裁到只剩本体，图鉴里才看得清
function cropToArt(canvas) {
  const { width, height } = canvas, alpha = canvas.getContext("2d").getImageData(0, 0, width, height).data;
  let left = width, top = height, right = 0, bottom = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (alpha[(y * width + x) * 4 + 3] < 24) continue;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right < left) return canvas;
  const side = Math.max(right - left, bottom - top) + 1, out = document.createElement("canvas");
  out.width = out.height = side;
  out.getContext("2d").drawImage(canvas, (side - right - left) / 2, (side - bottom - top) / 2);
  return out;
}

const SCOPED_CSS = `
.sbx-dock-btn{
  position:fixed;left:20px;bottom:18px;z-index:26;
  display:inline-flex;align-items:center;gap:8px;padding:9px 15px;border-radius:999px;
  background:rgba(10,16,29,.92);border:1px solid rgba(56,242,255,.45);color:#eef6ff;
  font:800 12px/1 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
  cursor:pointer;backdrop-filter:blur(12px);
  box-shadow:0 10px 28px rgba(0,0,0,.55),0 0 18px rgba(56,242,255,.2);
  transition:transform .14s,border-color .15s,box-shadow .16s;
}
.sbx-dock-btn:hover{transform:translateY(-2px);border-color:#f5c451;box-shadow:0 12px 32px rgba(0,0,0,.65),0 0 24px rgba(245,196,81,.34)}
.sbx-dock-btn.sbx-hidden,.sbx-carnage-fab.sbx-hidden{display:none!important}
.sbx-carnage-fab{
  position:fixed;right:20px;bottom:18px;z-index:26;
  display:inline-flex;align-items:center;gap:8px;padding:10px 18px;border-radius:999px;
  background:linear-gradient(135deg,#ff3b6b,#f97316);border:1px solid rgba(255,220,180,.55);color:#fff;
  font:900 12.5px/1 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
  cursor:pointer;box-shadow:0 10px 28px rgba(255,59,107,.42),0 0 22px rgba(249,115,22,.32);
  transition:transform .14s,box-shadow .16s;
}
.sbx-carnage-fab:hover{transform:translateY(-2px) scale(1.02);box-shadow:0 14px 34px rgba(255,59,107,.6)}
.sbx-dot{width:8px;height:8px;border-radius:50%;background:#38f2ff;box-shadow:0 0 10px #38f2ff}
.sbx-badge-pill{padding:2px 7px;border-radius:999px;background:rgba(245,196,81,.18);color:#f5c451;font-size:10.5px;font-weight:900}
.sbx-overlay{
  position:fixed;inset:0;z-index:45;display:flex;align-items:center;justify-content:center;padding:20px;
  background:rgba(4,7,14,.78);backdrop-filter:blur(8px);
}
.sbx-overlay.sbx-hidden{display:none!important}
.sbx-modal{
  width:min(1220px,95vw);max-height:min(88vh,860px);display:flex;flex-direction:column;border-radius:22px;overflow:hidden;
  background:linear-gradient(160deg,rgba(12,20,35,.98),rgba(6,10,19,.99));
  border:1px solid rgba(56,242,255,.35);box-shadow:0 30px 90px rgba(0,0,0,.85);color:#f1f6fc;
}
.sbx-diy-color{appearance:none;-webkit-appearance:none;width:36px;height:26px;padding:2px;border-radius:7px;border:1px solid rgba(56,242,255,.45);background:#0c1424;cursor:pointer}
.sbx-diy-color::-webkit-color-swatch-wrapper{padding:0}
.sbx-diy-color::-webkit-color-swatch{border:0;border-radius:4px}
.sbx-diy-select{flex:1;appearance:none;-webkit-appearance:none;background:#0c1424 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%237dd3fc' d='M3 4.5l3 3 3-3z'/%3E%3C/svg%3E") no-repeat right 7px center;color:#e8f2ff;border:1px solid rgba(56,242,255,.38);border-radius:7px;padding:4px 22px 4px 8px;font-size:11px;font-weight:700;cursor:pointer}
@media (min-width: 1200px){
  #hud .hud-left{min-width:352px}
}
@media (min-width: 2100px){
  #title-overlay .title-hero, #title-overlay .title-left{zoom:1.18}
  .modal-box{zoom:1.18}
}
.sbx-import-ask:empty{display:none}
.sbx-import-ask{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px 12px;border-left:3px solid #f5c451;background:rgba(245,196,81,.08)}
.sbx-import-ask p{grid-column:1/-1;margin:0;font-size:12.5px;line-height:1.7;color:#f3e6c4}
.sbx-audio-labs{margin-top:14px;border-radius:14px;border:1px solid rgba(56,242,255,.22);background:rgba(8,14,26,.72);padding:8px 12px}
.sbx-audio-labs summary{cursor:pointer;font-size:12px;font-weight:900;color:#9cc7e8;list-style:none;display:flex;align-items:center;justify-content:space-between;padding:4px 2px}
.sbx-audio-labs summary::-webkit-details-marker{display:none}
.sbx-audio-labs summary::after{content:"展开 ▾";font-size:11px;color:#38f2ff;padding:2px 8px;border-radius:999px;border:1px solid rgba(56,242,255,.35);background:rgba(56,242,255,.1)}
.sbx-audio-labs[open] summary::after{content:"收起 ▴"}
.sbx-audio-labs-body{margin-top:10px;display:flex;flex-direction:column;gap:8px}
.sbx-lab-sec{font-size:12px;font-weight:900;color:#f5c451;letter-spacing:.04em;margin:12px 0 8px;display:flex;align-items:center;gap:8px}
.sbx-lab-sec:first-of-type{margin-top:2px}
.sbx-lab-sec::after{content:"";flex:1;height:1px;background:rgba(245,196,81,.22)}
.sbx-preset-head{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%}
.sbx-preset-go{font-size:10.5px;font-weight:900;color:#38f2ff;padding:2px 8px;border-radius:999px;background:rgba(56,242,255,.12);border:1px solid rgba(56,242,255,.32);white-space:nowrap}
.sbx-header{
  display:flex;flex-direction:column;gap:10px;padding:12px 20px;
  border-bottom:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.025);
}
.sbx-header-top{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%}
.sbx-header-right{display:flex;align-items:center;gap:10px;flex:none}
.sbx-title-wrap{min-width:0}
.sbx-title-wrap h3{margin:0;font-size:18px;font-weight:900;letter-spacing:.04em}
.sbx-title-wrap small{display:block;font-size:10px;font-weight:900;letter-spacing:.12em;color:#f5c451;margin-bottom:2px}
.sbx-tabs{display:flex;gap:6px;flex-wrap:wrap;width:100%}
.sbx-tab{
  padding:6px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.14);
  background:rgba(255,255,255,.04);color:#b2c2d8;font-size:12px;font-weight:800;cursor:pointer;
}
.sbx-tab.active{background:rgba(56,242,255,.16);border-color:#38f2ff;color:#fff;box-shadow:0 0 16px rgba(56,242,255,.22)}
.sbx-close{
  width:34px;height:34px;border-radius:10px;border:1px solid rgba(255,255,255,.16);
  background:rgba(255,255,255,.05);color:#eef6ff;font-size:16px;font-weight:900;cursor:pointer;
}
.sbx-close:hover{border-color:#ff3b6b;color:#ff3b6b}
.sbx-body{padding:18px 22px 26px;overflow-y:auto;flex:1}
.sbx-body::-webkit-scrollbar{width:7px}
.sbx-body::-webkit-scrollbar-track{background:rgba(255,255,255,.05);border-radius:99px}
.sbx-body::-webkit-scrollbar-thumb{background:rgba(56,242,255,.5);border-radius:99px}

.sbx-wardrobe-layout{display:grid;grid-template-columns:248px 1fr;gap:14px;align-items:start}
.sbx-preview-box{
  padding:10px 12px;border-radius:14px;background:radial-gradient(circle at 50% 42%,rgba(56,242,255,.12),rgba(7,11,20,.96) 72%);
  border:1px solid rgba(56,242,255,.28);text-align:center;
}
.sbx-preview-canvas{width:176px;height:176px;display:block;margin:0 auto;border-radius:12px;background:#070c16;border:1px solid rgba(56,242,255,.18)}
.sbx-preview-weapons{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:8px}
.sbx-mini-btn{
  padding:4px 6px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.05);
  color:#cbd5e1;font-size:10.5px;font-weight:800;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.sbx-mini-btn.active{border-color:#38f2ff;color:#38f2ff;background:rgba(56,242,255,.14)}
.sbx-skin-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.sbx-card{
  padding:10px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);
  display:flex;flex-direction:column;gap:6px;min-width:0;
}
.sbx-card.equipped{border-color:#38f2ff;box-shadow:0 0 20px rgba(56,242,255,.2);background:rgba(56,242,255,.08)}
.sbx-card.active-gold{border-color:#f5c451;box-shadow:0 0 20px rgba(245,196,81,.22);background:rgba(245,196,81,.08)}
.sbx-swatch{width:100%;height:5px;border-radius:99px}
.sbx-skin-head{display:flex;align-items:center;gap:8px;min-width:0}
.sbx-skin-thumb{width:46px;height:46px;border-radius:9px;object-fit:cover;border:1.5px solid rgba(255,255,255,.22);background:#0c1324;flex-shrink:0}
.sbx-skin-meta{min-width:0;display:flex;flex-direction:column;gap:2px}
.sbx-card strong{font-size:13.5px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sbx-card small{font-size:9.5px;letter-spacing:.08em;color:#8a9cb5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.sbx-card p{margin:0;font-size:11.5px;color:#b2c2d8;line-height:1.45;flex:1}
.sbx-card .sbx-btn{margin-top:auto}
.sbx-btn{
  border:0;border-radius:10px;padding:7px 12px;font-size:12px;font-weight:900;cursor:pointer;
  background:linear-gradient(135deg,#38f2ff,#17b8ff);color:#041019;
}
.sbx-btn.gold{background:linear-gradient(135deg,#f5c451,#ff9f1c);color:#140e04}
.sbx-btn.crimson{background:linear-gradient(135deg,#ff3b6b,#e11d48);color:#fff}
.sbx-btn.ghost{background:rgba(255,255,255,.08);color:#e2e8f0;border:1px solid rgba(255,255,255,.15)}
.sbx-btn:disabled{opacity:1;cursor:not-allowed;background:#172033;color:#94a3b8;border:1px solid rgba(148,163,184,.24);box-shadow:none}

.sbx-grid-3{display:grid;grid-template-columns:repeat(3,1fr);gap:11px}
.sbx-grid-2{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
.sbx-banner-bar{
  display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;border-radius:15px;margin-bottom:14px;
  background:rgba(245,196,81,.09);border:1px solid rgba(245,196,81,.38);font-size:13px;
}
.sbx-banner-bar strong{color:#f5c451;font-size:15px}
.sbx-br-rounds{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin-bottom:14px}
.sbx-br-step{
  padding:11px;border-radius:14px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);
  display:flex;flex-direction:column;gap:5px;
}
.sbx-br-step b{color:#f5c451;font-size:11px;letter-spacing:.08em}
.sbx-br-step strong{font-size:13px;color:#fff}
.sbx-br-step span{font-size:11px;color:#94a3b8;line-height:1.4}

.sbx-spec-canvas{width:100%;height:58px;border-radius:12px;background:#070c16;border:1px solid rgba(56,242,255,.22);display:block;margin-bottom:10px}

.sbx-enemy-card{
  display:flex;gap:12px;align-items:center;padding:11px 13px;border-radius:15px;
  background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.09);
}
.sbx-enemy-img{
  width:68px;height:68px;flex:none;border-radius:12px;background:#070c16;border:1px solid rgba(255,255,255,.1);
  object-fit:contain;padding:4px;
}
.sbx-enemy-info{min-width:0;flex:1}
.sbx-enemy-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.sbx-enemy-head strong{font-size:13.5px;color:#fff}
.sbx-tag{font-size:10px;font-weight:900;padding:2px 7px;border-radius:6px;background:rgba(255,255,255,.08)}
.sbx-enemy-stats{font-size:11px;color:#94a3b8;margin:2px 0}
.sbx-enemy-tip{margin:0;font-size:11.5px;color:#cbd5e1;line-height:1.4}

.sbx-preset{
  text-align:left;padding:12px 14px;border-radius:14px;cursor:pointer;
  background:rgba(255,255,255,.04);border:1px solid rgba(245,196,81,.26);color:#fff;
}
.sbx-preset:hover{border-color:#f5c451;background:rgba(245,196,81,.09)}
.sbx-preset strong{display:block;font-size:13.5px;color:#f5c451}
.sbx-preset span{display:block;font-size:11.5px;color:#b2c2d8;margin-top:4px;line-height:1.4}
.sbx-lab-builder{padding:14px 16px;border-radius:16px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.1);margin-top:12px}
.sbx-lab-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;font-size:12.5px}
.sbx-lab-row select{background:#0c1424;color:#fff;border:1px solid rgba(56,242,255,.35);border-radius:8px;padding:5px 10px;font-weight:700}
.sbx-slider-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:14px}
.sbx-slider-cell{padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);font-size:11.5px}
.sbx-slider-cell label{display:flex;justify-content:space-between;font-weight:800;margin-bottom:4px;color:#e2e8f0}
.sbx-slider-cell input{width:100%;accent-color:#38f2ff}
.sbx-panel{padding:14px;border-radius:16px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.1)}
.sbx-panel h4{margin:0 0 9px;font-size:14px;color:#38f2ff}
.sbx-pad-badge{display:inline-flex;align-items:center;gap:7px;padding:6px 11px;border-radius:10px;margin-bottom:10px;font-size:12px;font-weight:800;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12)}
.sbx-pad-badge.on{background:rgba(30,215,96,.15);border-color:#1ed760;color:#86efac}
.sbx-map-list{display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11.5px;color:#cbd5e1;margin-bottom:12px}
.sbx-tool-actions{display:flex;flex-direction:column;gap:8px}
`;

export class WardrobeCodexUI {
  constructor(game, deps = {}) {
    this.game = game;
    this.gamepad = deps.gamepad || null;
    this.bossRush = deps.bossRush || null;
    this.jukebox = deps.jukebox || null;
    this.telemetry = deps.telemetry || null;
    this.quests = deps.quests || null;
    this.supplyDrops = deps.supplyDrops || null;
    this.horde = deps.horde || null;
    this.market = deps.market || null;
    this.recorder = deps.recorder || null;
    this.activeTab = "wardrobe";
    this.open = false;
    this.previewWeapon = game.weapon?.id || "katana";
    this.previewAngle = 0;
    this.previewRaf = 0;

    this._injectStyles();
    this._mountDom();
    this._watchVisibility();
    import("./modes-loader.js").then(m => m.bootSeason1Modules?.(this.game, this)).catch(() => {});
  }

  _injectStyles() {
    if (document.getElementById("sbx-addon-style")) return;
    const st = document.createElement("style");
    st.id = "sbx-addon-style";
    st.textContent = SCOPED_CSS;
    document.head.appendChild(st);
  }

  _mountDom() {
    // V0089：删除标题页左下「星刃中枢」悬浮条与右下「永动血战」角标；中枢改为从「星刃工坊 → 星刃超频中枢」进入
    this.dockBtn = null;
    this.carnageFab = null;
    this.overlay = document.createElement("div");
    this.overlay.id = "sbx-hub-overlay";
    this.overlay.className = "sbx-overlay sbx-hidden";
    this.overlay.innerHTML = `
      <div class="sbx-modal">
        <div class="sbx-header">
          <div class="sbx-header-top">
            <div class="sbx-title-wrap">
              <small>涂装 / 伴侣机 / 词缀 / 连战 / 电台 / 工坊 / 图鉴</small>
              <h3>星刃超频中枢</h3>
            </div>
            <div class="sbx-header-right">
              <div class="sbx-hero-badge">
                <img id="sbx-hero-img" src="assets/portraits/hero-kage-katana-kage_cyan.png" alt="当前角色" draggable="false">
                <div><strong id="sbx-hero-name">星刃行者 · 裂渊浪人</strong><small id="sbx-hero-sub">太刀 · 苍穹零式</small></div>
              </div>
              <button type="button" class="sbx-close" id="sbx-close-btn" title="关闭 (ESC)">✕</button>
            </div>
          </div>
          <div class="sbx-tabs">
            <button type="button" class="sbx-tab active" data-tab="wardrobe">涂装与配色</button>
            <button type="button" class="sbx-tab" data-tab="drones">伴侣机</button>
            <button type="button" class="sbx-tab" data-tab="mutators">深渊词缀</button>
            <button type="button" class="sbx-tab" data-tab="bossrush">永动与首领杯</button>
            <button type="button" class="sbx-tab" data-tab="jukebox">电台 [N]</button>
            <button type="button" class="sbx-tab" data-tab="lab">竞技场工坊</button>
            <button type="button" class="sbx-tab" data-tab="bestiary">图鉴与工具</button>
          </div>
        </div>
        <div class="sbx-body" id="sbx-body"></div>
      </div>
    `;
    document.body.appendChild(this.overlay);

    this.overlay.querySelector("#sbx-close-btn").addEventListener("click", () => this.toggle(false));
    this.overlay.addEventListener("click", e => { if (e.target === this.overlay) this.toggle(false); });
    this.overlay.querySelectorAll(".sbx-tab").forEach(btn => {
      btn.addEventListener("click", () => {
        this.activeTab = btn.dataset.tab;
        this.overlay.querySelectorAll(".sbx-tab").forEach(b => b.classList.toggle("active", b === btn));
        this.renderBody();
      });
    });
    window.addEventListener("keydown", e => {
      if (e.code === "Escape" && this.open) this.toggle(false);
    });
    this.game.ui?.syncHeroIdentity?.(true);
  }

  _refreshDockLabel() {
    if (!this.dockBtn) return;
    const claimable = this.quests?.getClaimableCount?.() || 0;
    const bonus = Math.round(mutatorStore.getRewardBonus() * 100);
    const drone = droneStore.getActive();
    const extra = claimable > 0
      ? `<span class="sbx-badge-pill" style="background:rgba(30,215,96,.22);color:#86efac">可领 ${claimable} 悬赏!</span>`
      : bonus > 0
      ? `<span class="sbx-badge-pill">词缀 +${bonus}%✦</span>`
      : `<span class="sbx-badge-pill">${drone.name}</span>`;
    this.dockBtn.innerHTML = `<span class="sbx-dot"></span><span>星刃中枢 · 涂装/伴侣机/首领连战/电台</span>${extra}`;
  }

  _watchVisibility() {
    // V0089：不再挂载任何常驻悬浮条/角标
  }

  toggle(force) {
    this.open = typeof force === "boolean" ? force : !this.open;
    this.overlay.classList.toggle("sbx-hidden", !this.open);
    if (this.open) this.game.ui?.syncHeroIdentity?.(true);
    if (this.open) {
      this.previewWeapon = this.game.weapon?.id || "katana";
      this.renderBody();
      this._startAnimLoop();
    } else {
      this._refreshDockLabel();
      if (this.previewRaf) { cancelAnimationFrame(this.previewRaf); this.previewRaf = 0; }
    }
  }

  renderBody() {
    const host = this.overlay.querySelector("#sbx-body");
    if (!host) return;
    if (this.activeTab === "wardrobe") this._renderWardrobe(host);
    else if (this.activeTab === "drones") this._renderDrones(host);
    else if (this.activeTab === "mutators") this._renderMutators(host);
    else if (this.activeTab === "bossrush") this._renderBossRush(host);
    else if (this.activeTab === "jukebox") this._renderJukebox(host);
    else if (this.activeTab === "lab") this._renderLab(host);
    else this._renderBestiaryAndTools(host);
  }

  _renderWardrobe(host) {
    const rawShards = this.game.meta?.data?.shards;
    const shards = Number.isFinite(rawShards) ? rawShards : 0;
    const active = skinStore.getActive();
    const activeChar = characterStore.getActive();
    const diy = skinStore.data.custom || { accentHex: "#00f5d4", finish: "obsidian" };
    host.innerHTML = `
      <div class="sbx-wardrobe-layout">
        <div class="sbx-preview-box">
          <canvas id="sbx-preview-canvas" class="sbx-preview-canvas" width="${PREVIEW_PX}" height="${PREVIEW_PX}"></canvas>
          <div style="margin-top:6px;font-weight:900;font-size:13px;color:${active.accentHex}">${active.name}</div>
          <div style="font-size:11px;color:#f5c451;margin-top:2px">持有星尘：✦ ${shards}</div>
          <div class="sbx-preview-weapons">
            ${WEAPONS.map(w => `<button type="button" class="sbx-mini-btn${w.id === this.previewWeapon ? " active" : ""}" data-pw="${w.id}">${w.name}</button>`).join("")}
          </div>
          <div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.1);text-align:left">
            <div style="font-size:10.5px;font-weight:900;color:#38f2ff;margin-bottom:5px">自定义战甲配色</div>
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px">
              <input type="color" id="sbx-diy-color" class="sbx-diy-color" value="${diy.accentHex}">
              <select id="sbx-diy-finish" class="sbx-diy-select">
                ${Object.entries(DIY_FINISHES).map(([k, v]) => `<option value="${k}"${k === diy.finish ? " selected" : ""}>${v.name}</option>`).join("")}
              </select>
            </div>
            <button type="button" class="sbx-btn ghost" style="width:100%;padding:6px 10px;border-color:rgba(56,242,255,.45);color:#ccf9ff" id="sbx-apply-diy">应用自定义配色</button>
          </div>
        </div>
        <div class="sbx-skin-grid">
          ${SKINS.map(s => {
            const owned = skinStore.isUnlocked(s.id);
            const eq = active.id === s.id;
            const canBuy = !owned && shards >= s.cost;
            const thumb = heroPortraitPath(activeChar.id, this.previewWeapon, s.id);
            return `
              <div class="sbx-card${eq ? " equipped" : ""}">
                <div class="sbx-swatch" style="background:linear-gradient(90deg,${s.accentHex},#ffffff)"></div>
                <div class="sbx-skin-head">
                  <img class="sbx-skin-thumb" src="${thumb}" alt="${s.name}" style="border-color:${s.accentHex}" draggable="false">
                  <div class="sbx-skin-meta">
                    <strong>${s.name}</strong>
                    <small>${s.en}</small>
                  </div>
                </div>
                <p>${s.desc}</p>
                <button type="button" class="sbx-btn ${owned ? (eq ? "ghost" : "") : "gold"}" data-skin="${s.id}" ${!owned && !canBuy ? "disabled" : ""}>
                  ${eq ? "✓ 当前装备" : owned ? "装备涂装" : `解锁 · ✦ ${s.cost}`}
                </button>
              </div>
            `;
          }).join("")}
        </div>
      </div>
      ${window.__STARBLADE_MASTERY__?.renderMasteryPanelHtml?.() || ""}
    `;
    host.querySelector("#sbx-apply-diy")?.addEventListener("click", () => {
      const hex = host.querySelector("#sbx-diy-color")?.value || "#00f5d4";
      const fin = host.querySelector("#sbx-diy-finish")?.value || "obsidian";
      skinStore.setCustomSkin(hex, fin);
      this.game.audio?.playSynergy?.();
      this.game.ui?.showToast?.("DIY 战甲涂装已生效!", `主光色 ${hex}`, hex);
      this.renderBody();
    });
    host.querySelectorAll("[data-pw]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.previewWeapon = btn.dataset.pw;
        this.game.selectWeapon?.(btn.dataset.pw);
        this.renderBody();
      });
    });
    host.querySelectorAll("[data-skin]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.skin;
        if (skinStore.isUnlocked(id)) {
          skinStore.equip(id);
          this.game.audio?.playUpgradePick?.();
        } else if (skinStore.unlockWithMeta(id, this.game.meta)) {
          this.game.audio?.playSynergy?.();
          this.game.ui?.syncMeta?.(this.game.meta);
          this.game.ui?.showToast?.("新涂装已解锁!", `已装备 ${skinStore.getActive().name}`, skinStore.getActive().accentHex);
        }
        this.renderBody();
      });
    });
  }

  _renderDrones(host) {
    const shards = this.game.meta?.data?.shards ?? 0;
    const active = droneStore.getActive();
    host.innerHTML = `
      <div class="sbx-banner-bar">
        <div><strong>战术浮游伴侣机</strong> · 全程伴随星刃行者自动索敌/拦弹/雷链/天基炮击</div>
        <strong style="color:#f5c451">持有星尘：✦ ${shards}</strong>
      </div>
      <div class="sbx-grid-3">
        ${DRONES.map(d => {
          const owned = droneStore.isUnlocked(d.id);
          const eq = active.id === d.id;
          const canBuy = !owned && shards >= d.cost;
          return `
            <div class="sbx-card${eq ? " equipped" : ""}">
              <div class="sbx-swatch" style="background:${d.color}"></div>
              <div><strong>${d.name}</strong> <small>${d.en}</small></div>
              <span class="sbx-tag" style="align-self:flex-start;color:${d.color}">${d.tag}</span>
              <p>${d.desc}</p>
              <button type="button" class="sbx-btn ${owned ? (eq ? "ghost" : "") : "gold"}" data-drone="${d.id}" ${!owned && !canBuy ? "disabled" : ""}>
                ${eq ? "✓ 出战中" : owned ? "出战部署" : `研发解锁 · ✦ ${d.cost}`}
              </button>
            </div>
          `;
        }).join("")}
      </div>
    `;
    host.querySelectorAll("[data-drone]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.drone;
        if (droneStore.isUnlocked(id)) {
          droneStore.equip(id);
          this.game.audio?.playUpgradePick?.();
        } else if (droneStore.unlockWithMeta(id, this.game.meta)) {
          this.game.audio?.playSynergy?.();
          this.game.ui?.syncMeta?.(this.game.meta);
          this.game.ui?.showToast?.("新伴侣机研发完成!", `已部署 ${droneStore.getActive().name}`, droneStore.getActive().color);
        }
        this._refreshDockLabel();
        this.renderBody();
      });
    });
  }

  _renderMutators(host) {
    const bonusPct = Math.round(mutatorStore.getRewardBonus() * 100);
    host.innerHTML = `
      <div class="sbx-banner-bar">
        <div><strong>深渊惩罚契约（可自由多选叠加）</strong> · 开启后立刻生效于下一局，带来高额星尘结晶加成！</div>
        <div style="display:flex;align-items:center;gap:10px">
          <strong>当前词缀星尘加成：+${bonusPct}% ✦</strong>
          <button type="button" class="sbx-btn ghost" id="sbx-mut-clear" ${bonusPct === 0 ? "disabled" : ""}>全部关闭</button>
        </div>
      </div>
      <div class="sbx-grid-3">
        ${MUTATORS.map(m => {
          const on = mutatorStore.has(m.id);
          return `
            <div class="sbx-card${on ? " active-gold" : ""}">
              <div class="sbx-swatch" style="background:${m.color}"></div>
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>${m.name}</strong>
                <span class="sbx-tag" style="color:${m.color}">+${Math.round(m.bonus * 100)}% ✦</span>
              </div>
              <p>${m.desc}</p>
              <button type="button" class="sbx-btn ${on ? "gold" : "ghost"}" data-mut="${m.id}">
                ${on ? "✓ 协议已激活" : "激活词缀协议"}
              </button>
            </div>
          `;
        }).join("")}
      </div>
      ${window.__STARBLADE_HEAT__?.renderPanelHtml?.() || ""}
    `;
    host.querySelector("#sbx-mut-clear")?.addEventListener("click", () => {
      mutatorStore.clear();
      this._refreshDockLabel();
      this.renderBody();
    });
    window.__STARBLADE_HEAT__?.bindPanelEvents?.(host, () => {
      this._refreshDockLabel();
      this.renderBody();
    });
    host.querySelectorAll("[data-mut]").forEach(btn => {
      btn.addEventListener("click", () => {
        mutatorStore.toggle(btn.dataset.mut);
        this.game.audio?.playDash?.(false);
        this._refreshDockLabel();
        this.renderBody();
      });
    });
  }

  _renderBossRush(host) {
    const rec = this.bossRush?.records || { clears: 0, bestSec: 0, history: [] };
    const hRec = this.horde?.records || { bestSec: 0, bestKills: 0 };
    host.innerHTML = `
      <div class="sbx-banner-bar" style="background:rgba(255,59,107,.12);border-color:rgba(255,59,107,.55)">
        <div>
          <strong style="color:#ff3b6b">永动狂潮（零停顿无限刷怪狂潮）</strong>
          <div style="font-size:12px;color:#cbd5e1;margin-top:3px">传送门源源不断涌敌 · 击杀攒经验直接按 [1/2/3] 战斗中不暂停选强化 · 每 45 秒三大首领轮番空降！</div>
        </div>
        <div style="display:flex;align-items:center;gap:14px">
          <div style="text-align:right;font-size:11.5px;color:#cbd5e1">
            <div>最高存活 <b style="color:#ff3b6b">${formatTime(hRec.bestSec)}</b></div>
            <div>最高斩杀 <b style="color:#f5c451">${hRec.bestKills} 斩</b></div>
          </div>
          <button type="button" class="sbx-btn crimson" style="padding:10px 18px;font-size:13px" id="sbx-start-horde">立即血战</button>
        </div>
      </div>
      <div class="sbx-banner-bar" style="background:rgba(255,107,53,.12);border-color:rgba(255,140,66,.52)">
        <div>
          <strong style="color:#ff9f43">守炉模式（15 波地心熔炉防卫）</strong>
          <div style="font-size:12px;color:#cbd5e1;margin-top:3px">死守中央地心熔炉 15 波围攻 · 波间只能消耗本局拾取的废铁/焦炭/熔晶加固护盾、炮台与熔岩环！</div>
        </div>
        <div style="display:flex;align-items:center;gap:14px">
          <div style="text-align:right;font-size:11.5px;color:#cbd5e1">
            <div>通关 <b style="color:#ffd166">${window.__STARBLADE_FURNACE_DEFENSE__?.records?.clears || 0} 次</b></div>
            <div>最高 <b style="color:#ff9f43">${window.__STARBLADE_FURNACE_DEFENSE__?.records?.bestWave || 0} / 15 波</b></div>
          </div>
          <button type="button" class="sbx-btn gold" style="padding:10px 18px;font-size:13px" id="sbx-start-fdef">启动守炉</button>
        </div>
      </div>
      <div class="sbx-banner-bar" style="background:rgba(244,63,94,.11);border-color:rgba(255,90,54,.52)">
        <div>
          <strong style="color:#ff5a36">角斗合约（十连精英苛刻决斗）</strong>
          <div style="font-size:12px;color:#cbd5e1;margin-top:3px">连续击败 10 名指定精英冠军 · 限时/禁冲刺/必弹反/禁奥义/无伤/1 点生命逐场升级，十连全胜额外斩获 +360 ✦！</div>
        </div>
        <div style="display:flex;align-items:center;gap:14px">
          <div style="text-align:right;font-size:11.5px;color:#cbd5e1">
            <div>制霸 <b style="color:#ffd166">${window.__STARBLADE_GLADIATOR__?.records?.clears || 0} 次</b></div>
            <div>最高 <b style="color:#ff5a36">${window.__STARBLADE_GLADIATOR__?.records?.bestBout || 0} / 10 场</b></div>
          </div>
          <button type="button" class="sbx-btn crimson" style="padding:10px 18px;font-size:13px" id="sbx-open-gladiator">开启角斗</button>
        </div>
      </div>
      <div class="sbx-banner-bar" style="background:rgba(255,209,102,.10);border-color:rgba(255,209,102,.5)">
        <div>
          <strong style="color:#ffd166">首领赌斗（自选加码高倍赏金）</strong>
          <div style="font-size:12px;color:#cbd5e1;margin-top:3px">开打前自选首领并叠加一血/无伤/速斩/禁冲刺/狂暴等 8 条赌约 · 条件越狠赔率越高（最高 ×6.25）！</div>
        </div>
        <div style="display:flex;align-items:center;gap:14px">
          <div style="text-align:right;font-size:11.5px;color:#cbd5e1">
            <div>胜场 <b style="color:#ffd166">${window.__STARBLADE_BOSS_WAGER__?.records?.wins || 0} 次</b></div>
            <div>最高倍率 <b style="color:#ff9f43">×${(window.__STARBLADE_BOSS_WAGER__?.records?.bestMultiplier || 0).toFixed(2)}</b></div>
          </div>
          <button type="button" class="sbx-btn gold" style="padding:10px 18px;font-size:13px" id="sbx-open-wager">开启赌斗</button>
        </div>
      </div>
      <div class="sbx-banner-bar" style="background:rgba(56,242,255,.10);border-color:rgba(56,242,255,.46)">
        <div>
          <strong style="color:#38f2ff">每日兵器（当日固定兵器 + 三槽部件 + 专属规则）</strong>
          <div style="font-size:12px;color:#cbd5e1;margin-top:3px">每天随机锁定一套兵器、刃/柄/芯三部件与当日词条，同日全员配置一致，三轮速通赢每日首通大奖！</div>
        </div>
        <div style="display:flex;align-items:center;gap:14px">
          <div style="text-align:right;font-size:11.5px;color:#cbd5e1">
            <div>累计通关 <b style="color:#38f2ff">${window.__STARBLADE_DAILY_WEAPON__?.records?.totalClears || 0} 天</b></div>
            <div>今日 <b style="color:#ffd166">${window.__STARBLADE_DAILY_WEAPON__?.getTodaySpec?.()?.weapon?.name || ""}</b></div>
          </div>
          <button type="button" class="sbx-btn" style="padding:10px 18px;font-size:13px" id="sbx-open-dw">开启试炼</button>
        </div>
      </div>
      <div class="sbx-banner-bar">
        <div>
          <strong>星渊连战 · 竞速杯（6 轮含 3 号母舰首领车轮战）</strong>
          <div style="font-size:12px;color:#cbd5e1;margin-top:3px">开局满星核能量 +35 生命，每胜 1 轮回血并抽 1 次强化，通关斩获 +350 ✦ 星尘大奖！</div>
        </div>
        <div style="display:flex;align-items:center;gap:14px">
          <div style="text-align:right;font-size:11.5px;color:#cbd5e1">
            <div>个人最快纪录</div>
            <strong style="font-size:15px">${rec.bestSec ? formatSplit(rec.bestSec) : "--:--.--"}</strong>
          </div>
          <button type="button" class="sbx-btn gold" style="padding:10px 18px;font-size:13px" id="sbx-start-br">启动竞速</button>
        </div>
      </div>
      <div class="sbx-br-rounds">
        ${BOSS_RUSH_ROUNDS.map(r => `
          <div class="sbx-br-step">
            <b>第 ${r.round} 轮</b>
            <strong>${r.name}</strong>
            <span>${r.desc}</span>
          </div>
        `).join("")}
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:16px;font-size:12px;color:#94a3b8">
        <div>
          历史通关次数：<b style="color:#fff">${rec.clears}</b>
          ${rec.history.length ? ` · 最近纪录：${rec.history.slice(0, 3).map(h => `${formatSplit(h.sec)} (${h.weapon})`).join(" / ")}` : ""}
        </div>
      </div>
      ${this.quests ? `
        <div class="sbx-banner-bar" style="background:rgba(30,215,96,.08);border-color:rgba(30,215,96,.36);margin-bottom:10px">
          <div><strong style="color:#1ed760">无限循环 · 跨局星刃悬赏任务板</strong> · 领完星尘立刻刷新新任务！（累计完成 ${this.quests.data.completedTotal} 项）</div>
        </div>
        <div class="sbx-grid-3">
          ${this.quests.data.active.map(q => {
            const done = q.progress >= q.target;
            const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
            return `
              <div class="sbx-card${done ? " active-gold" : ""}">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <strong>${q.title}</strong>
                  <span class="sbx-tag" style="color:#f5c451">+${q.reward} ✦</span>
                </div>
                <p>${q.desc}</p>
                <div style="height:6px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden">
                  <div style="width:${pct}%;height:100%;background:${done ? "#1ed760" : "#38f2ff"}"></div>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#94a3b8">
                  <span>进度 ${q.progress} / ${q.target}</span>
                  <button type="button" class="sbx-btn ${done ? "gold" : "ghost"}" data-claim-q="${q.uid}" ${done ? "" : "disabled"}>
                    ${done ? "领取奖励!" : "进行中"}
                  </button>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      ` : ""}
    `;
    host.querySelector("#sbx-start-horde")?.addEventListener("click", () => {
      this.toggle(false);
      this.horde?.start();
    });
    host.querySelector("#sbx-start-fdef")?.addEventListener("click", () => {
      this.toggle(false);
      window.__STARBLADE_FURNACE_DEFENSE__?.start?.();
    });
    host.querySelector("#sbx-open-gladiator")?.addEventListener("click", () => {
      this.toggle(false);
      window.__STARBLADE_GLADIATOR__?.open?.();
    });
    host.querySelector("#sbx-open-wager")?.addEventListener("click", () => {
      this.toggle(false);
      window.__STARBLADE_BOSS_WAGER__?.open?.();
    });
    host.querySelector("#sbx-open-dw")?.addEventListener("click", () => {
      this.toggle(false);
      window.__STARBLADE_DAILY_WEAPON__?.open?.();
    });
    host.querySelector("#sbx-start-br")?.addEventListener("click", () => {
      this.toggle(false);
      this.bossRush?.start();
    });
    host.querySelectorAll("[data-claim-q]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (this.quests?.claim(btn.dataset.claimQ)) {
          this.game.ui?.showToast?.("✦ 悬赏星尘已入账!", "已自动刷新下一项跨局挑战任务", "#f5c451");
          this._refreshDockLabel();
          this.renderBody();
        }
      });
    });
  }

  _renderJukebox(host) {
    const cur = this.jukebox?.getTrack()?.id || "synthwave";
    const seasonCount = window.__STARBLADE_JUKEBOX_SEASONS__?.getDiagnostics?.().albumsTotal || 3;
    const labPanels = !LABS_OPEN ? [] : [
      window.__STARBLADE_REVERB__?.renderPanelHtml?.() || "",
      window.__STARBLADE_WHALE_SONG__?.renderPanelHtml?.() || "",
      window.__STARBLADE_ICE_CRACK__?.renderPanelHtml?.() || "",
      window.__STARBLADE_MAIDEN_THEME__?.renderPanelHtml?.() || "",
      window.__STARBLADE_BLIZZARD__?.renderPanelHtml?.() || "",
      window.__STARBLADE_BODY_HEARTBEAT__?.renderPanelHtml?.() || "",
      window.__STARBLADE_ICE_CHIME__?.renderPanelHtml?.() || "",
      window.__STARBLADE_STRONGHOLD_MUSIC__?.renderPanelHtml?.() || "",
      window.__STARBLADE_FORGE_MUSIC__?.renderPanelHtml?.() || "",
      window.__STARBLADE_HAMMER_BEAT__?.renderPanelHtml?.() || "",
      window.__STARBLADE_CHAINSAW_AUDIO__?.renderPanelHtml?.() || "",
      window.__STARBLADE_LAVA_STEAM__?.renderPanelHtml?.() || "",
      window.__STARBLADE_ARMOR_AUDIO__?.renderPanelHtml?.() || "",
      window.__STARBLADE_TYRANT_THEME__?.renderPanelHtml?.() || "",
      window.__STARBLADE_WYRM_SUBBASS__?.renderPanelHtml?.() || "",
      window.__STARBLADE_QUENCH_SFX__?.renderPanelHtml?.() || "",
      window.__STARBLADE_LOUDNESS__?.renderPanelHtml?.() || "",
    ].filter(Boolean);
    host.innerHTML = `
      <div class="sbx-banner-bar">
        <div><strong>暗夜赛博电台 · ${seasonCount} 季分辑 · ${TRACKS.length} 套原创实时合成战斗配乐</strong> · 战斗中按 <kbd>N</kbd> 键随时无缝切歌</div>
        <button type="button" class="sbx-btn" id="sbx-next-track">下一首 [N]</button>
      </div>
      <canvas id="sbx-spec-canvas" class="sbx-spec-canvas" width="960" height="44"></canvas>
      ${window.__STARBLADE_JUKEBOX_SEASONS__?.renderAlbumsHtml?.() || ""}
      ${labPanels.length ? `<details class="sbx-audio-labs"><summary><span>高级声学与音效实验室 · ${labPanels.length} 项环境声与试音模块</span></summary><div class="sbx-audio-labs-body">${labPanels.join("")}</div></details>` : ""}
      ${window.__STARBLADE_JUKEBOX_SEASONS__ ? "" : `<div class="sbx-grid-2">
        ${TRACKS.map(t => {
          const on = t.id === cur;
          return `
            <div class="sbx-card${on ? " equipped" : ""}">
              <div class="sbx-swatch" style="background:${t.color}"></div>
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>${t.name}</strong>
                <span class="sbx-tag" style="color:${t.color}">${t.bpm} 拍/分</span>
              </div>
              <p>${t.desc}</p>
              <button type="button" class="sbx-btn ${on ? "ghost" : ""}" data-track="${t.id}">
                ${on ? "♪ 正在播放 / 选定" : "立即切歌试听"}
              </button>
            </div>
          `;
        }).join("")}
      </div>`}
    `;
    host.querySelector("#sbx-next-track")?.addEventListener("click", () => {
      this.jukebox?.nextTrack();
      this.renderBody();
    });
    host.querySelectorAll("[data-track]").forEach(btn => {
      btn.addEventListener("click", () => {
        this.jukebox?.setTrack(btn.dataset.track, true);
        if (this.game.mode === "title") this.game.audio?.startBgm?.();
        this.renderBody();
      });
    });
    window.__STARBLADE_REVERB__?.bindPanelEvents?.(host);
    window.__STARBLADE_WHALE_SONG__?.bindPanelEvents?.(host);
    window.__STARBLADE_ICE_CRACK__?.bindPanelEvents?.(host);
    window.__STARBLADE_MAIDEN_THEME__?.bindPanelEvents?.(host);
    window.__STARBLADE_BLIZZARD__?.bindPanelEvents?.(host);
    window.__STARBLADE_BODY_HEARTBEAT__?.bindPanelEvents?.(host);
    window.__STARBLADE_ICE_CHIME__?.bindPanelEvents?.(host);
    window.__STARBLADE_STRONGHOLD_MUSIC__?.bindPanelEvents?.(host);
    window.__STARBLADE_FORGE_MUSIC__?.bindPanelEvents?.(host);
    window.__STARBLADE_HAMMER_BEAT__?.bindPanelEvents?.(host);
    window.__STARBLADE_CHAINSAW_AUDIO__?.bindPanelEvents?.(host);
    window.__STARBLADE_LAVA_STEAM__?.bindPanelEvents?.(host);
    window.__STARBLADE_ARMOR_AUDIO__?.bindPanelEvents?.(host);
    window.__STARBLADE_TYRANT_THEME__?.bindPanelEvents?.(host);
    window.__STARBLADE_WYRM_SUBBASS__?.bindPanelEvents?.(host);
    window.__STARBLADE_QUENCH_SFX__?.bindPanelEvents?.(host);
    window.__STARBLADE_LOUDNESS__?.bindPanelEvents?.(host);
  }

  _renderLab(host) {
    const unitDefs = [
      ["rusher", "突击虫", 4], ["shooter", "棱镜炮手", 2], ["spread", "散射体", 1],
      ["assassin", "幻影刺客", 1], ["bomber", "自爆蜂", 2], ["sniper", "狙击手", 1],
      ["summoner", "召唤体", 0], ["warden", "光束骑士", 1], ["twin_a", "双子首领", 0],
      ["boss", "星渊巨像", 0], ["carrier", "天基母舰", 0],
    ];
    const traitPresets = ARENA_PRESETS.filter(p => p.trait);
    const drillPresets = ARENA_PRESETS.filter(p => !p.trait && ["warden_wall", "assassin_feint", "spread_fan", "shooter_cover"].includes(p.id));
    const modePresets = ARENA_PRESETS.filter(p => !p.trait && !["warden_wall", "assassin_feint", "spread_fan", "shooter_cover"].includes(p.id));
    const renderPresetBtn = (p, tag) => `
      <button type="button" class="sbx-preset" data-preset="${p.id}">
        <div class="sbx-preset-head"><strong>${p.name}</strong><span class="sbx-preset-go">${tag}</span></div>
        <span>${p.desc}</span>
      </button>`;
    host.innerHTML = `
      <div class="sbx-banner-bar">
        <div><strong>竞技场演练工坊</strong> · 点击任一演练卡片立即入场，或滚动到底部自由配置敌人阵容与地形</div>
      </div>
      <div class="sbx-lab-sec">精英词缀专项演练（${traitPresets.length} 项）</div>
      <div class="sbx-grid-2">${traitPresets.map(p => renderPresetBtn(p, "进入演练 →")).join("")}</div>
      <div class="sbx-lab-sec">敌军机制拆解训练（${drillPresets.length} 项）</div>
      <div class="sbx-grid-2">${drillPresets.map(p => renderPresetBtn(p, "开始训练 →")).join("")}</div>
      <div class="sbx-lab-sec">特色高能极限预设（${modePresets.length} 项）</div>
      <div class="sbx-grid-2">${modePresets.map(p => renderPresetBtn(p, "立即开战 →")).join("")}</div>
      <div class="sbx-lab-sec">自定义对局工坊</div>
      <div class="sbx-lab-builder">
        <div class="sbx-lab-row">
          <strong>自定义对局工坊：</strong>
          <label>地形
            <select id="sbx-layout">
              <option value="twin_pillars">双柱掩体</option>
              <option value="quad_cover">四柱战术掩体</option>
              <option value="furnace">熔炉连爆油桶阵</option>
              <option value="boss_pillars">首领王座掩体</option>
              <option value="open_barrels">开放油桶区</option>
            </select>
          </label>
          <label><input type="checkbox" id="sbx-elites" checked> 启用精英词缀</label>
          <label><input type="checkbox" id="sbx-full-en" checked> 开局满星核能量</label>
        </div>
        <div class="sbx-slider-grid">
          ${unitDefs.map(([k, label, def]) => `
            <div class="sbx-slider-cell">
              <label><span>${label}</span><b id="sbx-val-${k}">${def}</b></label>
              <input type="range" min="0" max="${k === "boss" || k === "twin_a" || k === "carrier" ? 2 : 12}" value="${def}" data-unit="${k}">
            </div>
          `).join("")}
        </div>
        <button type="button" class="sbx-btn gold" id="sbx-launch-custom">启动自定义决斗</button>
      </div>
    `;
    host.querySelectorAll("[data-preset]").forEach(btn => {
      btn.addEventListener("click", () => {
        const preset = ARENA_PRESETS.find(p => p.id === btn.dataset.preset);
        if (preset) this._launchCustomArena(preset);
      });
    });
    host.querySelectorAll("[data-unit]").forEach(inp => {
      inp.addEventListener("input", () => {
        const lbl = host.querySelector(`#sbx-val-${inp.dataset.unit}`);
        if (lbl) lbl.textContent = inp.value;
      });
    });
    host.querySelector("#sbx-launch-custom").addEventListener("click", () => {
      const entries = [];
      host.querySelectorAll("[data-unit]").forEach(inp => {
        const n = Number(inp.value);
        if (n <= 0) return;
        if (inp.dataset.unit === "twin_a") {
          for (let i = 0; i < n; i++) entries.push({ type: "twin_a", n: 1 }, { type: "twin_b", n: 1 });
        } else {
          entries.push({ type: inp.dataset.unit, n });
        }
      });
      if (entries.length === 0) entries.push({ type: "rusher", n: 4 });
      this._launchCustomArena({
        name: "自定义竞技场", desc: "自由配置的星刃决斗实验室",
        layout: host.querySelector("#sbx-layout").value,
        elites: host.querySelector("#sbx-elites").checked,
        fullEnergy: host.querySelector("#sbx-full-en").checked,
        entries,
      });
    });
  }

  _launchCustomArena(cfg) {
    const g = this.game;
    this.bossRush?.abort();
    this.toggle(false);
    g.startRun(true);
    const terrain = createStageTerrain(cfg.layout || "twin_pillars", g.arenaW, g.arenaH);
    g.pillars = terrain.pillars;
    g.barrels = terrain.barrels;
    g.enemies = spawnWaveEnemies(cfg.entries, g.arenaW, g.arenaH, g.player, 1.0, {
      pillars: g.pillars, eliteChance: cfg.elites ? 0.35 : 0, speedMult: g.difficulty?.speedMult || 1,
    });
    if (cfg.trait) {
      g.barrels = [];
      g.enemies.push(createEnemy("rusher", g.player.x, g.player.y - 290, 2, { affixId: cfg.trait.id }));
      if (["leader", "revenge"].includes(cfg.trait.id)) {
        g.enemies.push(createEnemy("shooter", g.player.x + 120, g.player.y - 285));
      }
    }
    if (cfg.id === "warden_wall") {
      g.barrels = [];
      g.player.mods.wave = 1;
      Object.assign(g.player, { x: g.arenaW / 2, y: g.arenaH * 0.72 });
      g.enemies.forEach((e, i) => Object.assign(e, {
        x: g.arenaW / 2 + (i ? 118 : -118), y: g.player.y - 268, stateTimer: 2,
      }));
    }
    if (cfg.id === "assassin_feint") {
      g.barrels = [];
      g.enemies[0].practiceFeint = true;
    }
    if (cfg.id === "spread_fan") {
      g.barrels = [];
      for (const e of g.enemies) e.hp = Math.floor(e.maxHp / 2);
    }
    g.player.energy = cfg.fullEnergy ? 100 : 0;
    const hasBoss = g.enemies.some(e => e.isBoss);
    g.audio?.setBossMode?.(hasBoss);
    g.currentBossName = g.enemies.some(e => e.isCarrier) && g.enemies.some(e => e.type === "boss")
      ? "终焉三王"
      : g.enemies.some(e => e.isCarrier)
      ? "天基轰炸母舰"
      : g.enemies.some(e => e.type === "boss") && g.enemies.some(e => e.isTwinBoss)
      ? "双王同台"
      : g.enemies.some(e => e.isTwinBoss) ? "双子棱镜刺客" : "星渊巨像";
    g.showBanner("自定义战场", cfg.name, cfg.desc);
    g._syncHud?.();
  }

  _renderBestiaryAndTools(host) {
    const pad = this.gamepad ? this.gamepad.getStatus() : { connected: false, name: "未检测" };
    const isDesk = !!window.starbladeDesktop?.isDesktop;
    const telOn = !!this.telemetry?.visible;
    host.innerHTML = `
      <div class="sbx-grid-2" style="margin-bottom:14px">
        <div class="sbx-panel">
          <h4>360° 双摇杆手柄与震动</h4>
          <div class="sbx-pad-badge${pad.connected ? " on" : ""}">
            ${pad.connected ? `● 已连接：${pad.name}` : "○ 插入 Xbox / PS / Switch 手柄按任意键即自动激活"}
          </div>
          <div class="sbx-map-list">
            <span><b>左摇杆</b>：全向移动</span><span><b>右摇杆</b>：360° 瞄准</span>
            <span><b>RT / X(□)</b>：兵器连斩</span><span><b>LT / B(○)</b>：弹反劈弹</span>
            <span><b>A(✕) / RB</b>：残影冲刺</span><span><b>Y(△) / L3</b>：大招/终结</span>
          </div>
          <button type="button" class="sbx-btn" id="sbx-test-rumble" ${pad.connected ? "" : "disabled"}>测试双马达震动</button>
        </div>
        <div class="sbx-panel">
          <h4>工具与存档备份</h4>
          <div class="sbx-tool-actions">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <button type="button" class="sbx-btn ${telOn ? "gold" : "ghost"}" id="sbx-toggle-tel">伤害统计 [TAB]</button>
              <button type="button" class="sbx-btn ${window.__STARBLADE_INPUT_LATENCY__?.visible ? "gold" : "ghost"}" id="sbx-toggle-latency">输入延迟面板 [F3]</button>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <button type="button" class="sbx-btn ghost" style="border-color:rgba(255,91,110,.42);color:#ffd5de" id="sbx-toggle-rec">60fps 录屏 [F9]</button>
              <button type="button" class="sbx-btn ghost" style="border-color:rgba(56,242,255,.42);color:#c8f7ff" id="sbx-shot-btn">高清截屏 [F12]</button>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
              <button type="button" class="sbx-btn ghost" style="border-color:rgba(245,196,81,.42);color:#ffeab3" id="sbx-export-save">导出全部进度</button>
              <button type="button" class="sbx-btn ghost" id="sbx-import-save">导入存档备份</button>
            </div>
            <div id="sbx-import-ask" class="sbx-import-ask"></div>
            <div>
              ${isDesk ? `<button type="button" class="sbx-btn ghost" style="width:100%" id="sbx-open-shots">打开截屏文件夹</button>` : `<button type="button" class="sbx-btn ghost" style="width:100%" id="sbx-bm-hint">战中按 [B] 开启黑市补给</button>`}
            </div>
          </div>
        </div>
      </div>
      <div class="sbx-grid-2">
        ${BESTIARY.map(b => `
          <div class="sbx-enemy-card">
            <img class="sbx-enemy-img" data-model="${b.key}" alt="${b.name}" draggable="false">
            <div class="sbx-enemy-info">
              <div class="sbx-enemy-head">
                <strong>${b.name}</strong>
                <span class="sbx-tag" style="color:${b.color}">${b.tier}</span>
              </div>
              <div class="sbx-enemy-stats">基础生命 ${b.hp} · 机动 ${b.spd}</div>
              <p class="sbx-enemy-tip">${b.tip}</p>
            </div>
          </div>
        `).join("")}
      </div>
      ${LABS_OPEN && window.__STARBLADE_HIT_FEEDBACK__ ? (() => {
        const hf = window.__STARBLADE_HIT_FEEDBACK__;
        const tbl = hf.getTable();
        const order = hf.getDiagnostics().order;
        return `<details class="sbx-panel" id="sbx-hitfb-table" style="margin-top:14px">
          <summary style="cursor:pointer;font-size:13px;font-weight:900;color:#8fb4d0;list-style:none">▸ 进阶打击手感参数参考（四档顿帧 / 震屏 / 音量 / 火花）</summary>
          <div style="overflow-x:auto;margin-top:10px">
            <table style="width:100%;border-collapse:collapse;font:800 10.5px/1.5 ui-monospace,Menlo,monospace;color:#dbeafe">
              <thead><tr style="color:#8fb4d0;text-align:left"><th style="padding:4px 6px">档位</th><th style="padding:4px 6px">顿帧</th><th style="padding:4px 6px">震屏</th><th style="padding:4px 6px">音量</th><th style="padding:4px 6px">火花数</th><th style="padding:4px 6px">颜色</th></tr></thead>
              <tbody>
                ${order.map(k => { const c = tbl[k]; return `<tr data-hitfb-row="${k}" style="border-top:1px solid rgba(255,255,255,.07)">
                  <td style="padding:4px 6px"><span class="hitfb-tag ${k}">${c.label} · ${c.en}</span></td>
                  <td style="padding:4px 6px;color:#fff3c4">${Math.round(c.hitstop * 1000)} 毫秒</td>
                  <td style="padding:4px 6px">${c.shake}</td>
                  <td style="padding:4px 6px">${c.volume}</td>
                  <td style="padding:4px 6px">${c.sparks}</td>
                  <td style="padding:4px 6px;color:${c.color}">■ ${c.color}</td>
                </tr>`; }).join("")}
              </tbody>
            </table>
          </div>
          <small style="display:block;margin-top:6px;color:#8fb4d0">数值来自 <code>HIT_FEEDBACK_TABLE</code>；四档四维严格递增，首领击杀保留 0.14s / 28 震屏。</small>
        </details>`;
      })() : ""}
    `;
    for (const b of BESTIARY) {
      const img = host.querySelector(`img[data-model="${b.key}"]`);
      const model = renderUnitImage({ type: b.key, color: b.color, r: 36 }, 0.87, 142, BESTIARY_PX);
      if (model && img) img.src = cropToArt(model).toDataURL();
    }
    host.querySelector("#sbx-test-rumble")?.addEventListener("click", () => this.gamepad?.rumble(260, 0.75, 0.9));
    host.querySelector("#sbx-toggle-tel")?.addEventListener("click", () => {
      this.telemetry?.toggle();
      this.renderBody();
    });
    host.querySelector("#sbx-toggle-latency")?.addEventListener("click", () => {
      window.__STARBLADE_INPUT_LATENCY__?.toggle();
      this.renderBody();
    });
    host.querySelector("#sbx-toggle-rec")?.addEventListener("click", () => {
      this.toggle(false);
      this.recorder?.toggle();
    });
    host.querySelector("#sbx-shot-btn")?.addEventListener("click", () => {
      this.toggle(false);
      setTimeout(() => window.__STARBLADE_CAPTURE_SHOT__?.(), 160);
    });
    host.querySelector("#sbx-open-shots")?.addEventListener("click", () => window.starbladeDesktop?.openScreenshots?.());
    host.querySelector("#sbx-export-save")?.addEventListener("click", () => this._exportSave());
    host.querySelector("#sbx-import-save")?.addEventListener("click", () => this._importSave());
  }

  _startAnimLoop() {
    if (this.previewRaf) cancelAnimationFrame(this.previewRaf);
    const tick = () => {
      if (!this.open) return;
      this.previewRaf = requestAnimationFrame(tick);

      // 1. 实时漫改浪人预览（严格与实战模型、角色、兵器、涂装完全同步，彻底替换旧俯视机甲！）
      const pCanvas = document.getElementById("sbx-preview-canvas");
      if (pCanvas) {
        const ctx = pCanvas.getContext("2d");
        const W = PREVIEW_SIZE, H = PREVIEW_SIZE;
        ctx.setTransform(PREVIEW_PX / PREVIEW_SIZE, 0, 0, PREVIEW_PX / PREVIEW_SIZE, 0, 0);
        this.previewAngle += 0.024;
        ctx.fillStyle = "#0a1022";
        ctx.fillRect(0, 0, W, H);
        const skin = skinStore.getActive();
        const ch = characterStore.getActive?.();
        const accent = (skin.id === "kage_cyan" && ch?.accent) ? ch.accent : skin.accentHex;
        // 斜向漫改霓虹背景光带 + 微妙网点，与立绘完全同款画风
        ctx.save();
        ctx.translate(W * 0.5, H * 0.5);
        ctx.rotate(-0.46);
        ctx.fillStyle = accent;
        ctx.globalAlpha = 0.22;
        ctx.fillRect(-W, -H * 0.16, W * 2, H * 0.34);
        ctx.globalAlpha = 0.14;
        ctx.fillRect(-W, H * 0.24, W * 2, H * 0.05);
        ctx.restore();
        // 地面立足光环
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(W * 0.5, H * 0.77, 48, 13, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        const mockGame = {
          time: this.previewAngle * 1.4,
          weapon: getWeapon(this.previewWeapon),
          world: null,
          player: {
            x: 0, y: 0, vx: 0, vy: 0,
            aimAngle: -0.35 + Math.sin(this.previewAngle * 0.85) * 0.45,
            hitFlash: 0, invuln: 0, parryActive: 0, dashTimer: 0,
            slashSwingTimer: 0, maxDashes: 0, energy: 0, bladeSide: 1,
          },
        };
        ctx.save();
        ctx.translate(W * 0.47, H * 0.57);
        ctx.scale(1.55, 1.55);
        drawRonin(ctx, mockGame, false);
        ctx.restore();
      }

      // 2. Jukebox live audio frequency spectrum canvas!
      const sCanvas = document.getElementById("sbx-spec-canvas");
      if (sCanvas) {
        const ctx = sCanvas.getContext("2d");
        const w = sCanvas.width, h = sCanvas.height;
        ctx.fillStyle = "#070c16";
        ctx.fillRect(0, 0, w, h);
        const data = this.jukebox?.getSpectrum?.();
        const col = this.jukebox?.getTrack()?.color || "#38f2ff";
        const bars = 32;
        const bw = (w - 32) / bars;
        for (let i = 0; i < bars; i++) {
          const val = data ? data[i % data.length] / 255 : (0.14 + 0.1 * Math.sin(performance.now() * 0.004 + i * 0.5));
          const bh = Math.max(6, val * (h - 22));
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.45 + val * 0.55;
          ctx.fillRect(16 + i * bw + 3, h - 10 - bh, bw - 6, bh);
        }
        ctx.globalAlpha = 1;
      }
    };
    tick();
  }

  async _exportSave() {
    this.game.world?._persist?.();
    const payload = JSON.stringify(createBackup());
    const done = where => this.game.ui?.showToast?.("全部进度已导出", where, "#38f2ff");
    if (window.starbladeDesktop?.exportSave) {
      const res = await window.starbladeDesktop.exportSave(payload);
      if (res?.ok) done(res.filePath);
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([payload], { type: "application/json" }));
    link.download = `starblade-save-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    done("在另一台电脑上用「导入存档备份」打开这个文件");
  }

  async _pickSaveFile() {
    if (window.starbladeDesktop?.importSave) {
      const res = await window.starbladeDesktop.importSave();
      return res?.ok ? res.content : null;
    }
    return new Promise(resolve => {
      const input = Object.assign(document.createElement("input"), { type: "file", accept: ".json,application/json" });
      input.addEventListener("change", async () => resolve(await input.files?.[0]?.text() ?? null));
      input.addEventListener("cancel", () => resolve(null));
      input.click();
    });
  }

  async _importSave() {
    const text = await this._pickSaveFile();
    if (text === null) return;
    try {
      this._askImport(readBackup(text));
    } catch (error) {
      this.game.ui?.showToast?.("没有导入", error.message, "#ff3b6b");
    }
  }

  // 导入会换掉现有进度，先写清楚换掉哪份、换成哪份
  _askImport(backup) {
    const ask = this.overlay.querySelector("#sbx-import-ask");
    if (!ask) return; // 选文件的时候已经离开这一页
    this.game.world?._persist?.();
    const mine = progressOf(createBackup().entries), day = backup.savedAt.slice(0, 10);
    const incoming = backup.entries ? `主线进度：${progressOf(backup.entries) || "还没开始"}` : "科技树、涂装和伴侣机，不含主线进度";
    ask.replaceChildren(
      Object.assign(document.createElement("p"), { textContent: `这份存档${day ? `导出于 ${day}，` : ""}${incoming}。${mine && backup.entries ? `现在的主线进度（${mine}）会收进标题页的备份，其他进度会被换掉。` : ""}` }),
      Object.assign(document.createElement("button"), { type: "button", id: "sbx-import-yes", className: "sbx-btn", textContent: "换成这份存档" }),
      Object.assign(document.createElement("button"), { type: "button", id: "sbx-import-no", className: "sbx-btn ghost", textContent: "先不换" }),
    );
    ask.querySelector("#sbx-import-no").addEventListener("click", () => ask.replaceChildren());
    ask.querySelector("#sbx-import-yes").addEventListener("click", () => this._applyImport(backup));
  }

  _applyImport(backup) {
    try {
      restoreBackup(backup);
    } catch (error) {
      console.error("导入存档失败，已还原", error);
      this.game.ui?.showToast?.("没有导入", "存储空间不够，现有进度没有变", "#ff3b6b");
      return;
    }
    this.game.world?.abandon?.(); // 离开页面时会自动存档，别把旧进度写回来
    location.reload();
  }
}
