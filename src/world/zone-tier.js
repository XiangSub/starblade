// V0049 区域难度分级：越靠近裂渊中枢威胁越高（Lv.1 → Lv.5），老区域巡逻敌不随通关膨胀，成长后回访老区可明显体验实力压制！
import { FONT } from "./city.js";

export const CITY_ZONE_TIERS = {
  harbor: { rank: 1, tier: 1.0,  label: "1 级 · 外环雨港",   color: "#5ef2c2" },
  market: { rank: 2, tier: 1.25, label: "2 级 · 天桥内街",   color: "#38f2ff" },
  ice:    { rank: 3, tier: 1.42, label: "3 级 · 寒域水厂",   color: "#9be8ff" },
  forge:  { rank: 4, tier: 1.52, label: "4 级 · 高危熔炉",   color: "#ff9f43" },
  core:   { rank: 5, tier: 1.85, label: "5 级 · 裂渊核心",   color: "#ff3b6b" },
};

export function tierToRank(tier) {
  if (tier <= 1.05) return 1;
  if (tier <= 1.3) return 2;
  if (tier <= 1.46) return 3;
  if (tier <= 1.65) return 4;
  return 5;
}

export function getZoneThreat(adv, zoneId, tierVal) {
  if (adv.map?.id === "city" && CITY_ZONE_TIERS[zoneId]) return CITY_ZONE_TIERS[zoneId];
  const r = tierToRank(tierVal || adv.tier || 1);
  const colors = ["", "#5ef2c2", "#38f2ff", "#9be8ff", "#ff9f43", "#ff3b6b"];
  return { rank: r, tier: tierVal || 1, label: `${r} 级 · 城外星域`, color: colors[r] || "#ffd166" };
}

export function getPlayerPowerRank(adv) {
  const s = adv.save || {};
  const wins = adv.wins || 0;
  const bought = Object.values(s.bought || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  const moves = Object.values(s.moveTree || {}).reduce((a, arr) => a + (arr?.length || 0), 0);
  const secrets = (s.secrets || []).length;
  return +(1 + wins * 0.45 + bought * 0.25 + moves * 0.12 + secrets * 0.06).toFixed(2);
}

export function getDominanceState(playerRank, zoneRank) {
  const diff = playerRank - zoneRank;
  if (diff >= 1.15) return { code: "dominant", text: "这里的敌人比你弱", color: "#5ef2c2" };
  if (diff <= -1.2) return { code: "danger",   text: "这里的敌人比你强，小心", color: "#ff5a78" };
  return { code: "even", text: "这里的敌人和你差不多", color: "#ffd166" };
}

const BADGE = { dominant: "比你弱", danger: "比你强", even: "差不多" };
// Crisp compact danger badge drawn cleanly under the top-right Minimap area (zero HUD overlap!)
export function drawZoneThreatBadge(adv, ctx, w, h) {
  if (adv.mapOpen || adv.down > 0) return;
  const zt = getZoneThreat(adv, adv.zone, adv.tier);
  const pRank = getPlayerPowerRank(adv);
  const dom = getDominanceState(pRank, zt.rank);

  const mw = Math.min(230, w * 0.18);
  const s = mw / adv.map.W;
  const mapTop = h - adv.map.H * s - 132;
  const bx = w - mw - 22;
  const by = mapTop - 44;

  ctx.save();
  ctx.fillStyle = "rgba(8, 12, 26, 0.88)";
  ctx.strokeStyle = dom.color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(bx - 7, by, mw + 14, 32, 9);
  ctx.fill();
  ctx.stroke();

  // Vector threat chevrons (5 pips lit up to zt.rank — NO emoji!)
  const pipX = bx + 2, pipY = by + 16;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < zt.rank ? zt.color : "rgba(148, 163, 184, 0.24)";
    ctx.fillRect(pipX + i * 8, pipY - 5, 5, 10);
  }

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = `800 11.5px ${FONT}`;
  ctx.fillStyle = "#ffffff";
  const ph = adv.phases?.phase;
  const phTxt = ph ? ` · ${ph.name}` : "";
  ctx.fillText(`${zt.rank} 级${phTxt}`, pipX + 44, pipY);

  ctx.textAlign = "right";
  ctx.font = `800 10.5px ${FONT}`;
  ctx.fillStyle = dom.color;
  ctx.fillText(BADGE[dom.code], bx + mw + 1, pipY);
  ctx.restore();
}
