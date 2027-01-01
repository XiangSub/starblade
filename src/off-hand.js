// 随身两把兵器：手里一把，背后一把，只有最高难度「一刀修罗」能带（weapons.js 难度表的 twoWeapons）。按 V 或滚轮互换，第一下是换刃斩（swap-chain.js）。两把都是开局挑好的，别的换不了（loadout-lock.js）。
// 收起来的那把冷却照走，蓄力、架刀这些动作先收干净。换刃斩打在晕住、冻慢、破防的人身上更疼，所以前一把控住人、后一把接上去最划算
import { BUCKLER, freeHand, hasShield, wearsShield } from "./content/off-shield.js";
import { iconSvg } from "./icons.js";
import { actionLabel } from "./settings.js";

export const LINK = Object.freeze({ bonus: 1.3, window: 0.03, flight: 0.5 }); // 连携多疼；近战那一下算这么短的一刻；飞出去的（swapFlies）最多等它飞这么久
const EXPLAIN_EVERY = 8; // 别的难度按 V，隔这么多秒才再说一次为什么换不了
const PAIR = { bow: "katana" }, DEFAULT_PAIR = "bow"; // 没选过第二把：近战配弓，弓配太刀

export const carriesTwo = game => !!game.difficulty?.twoWeapons;

export function offHandOf(game, list) {
  const { data } = game.meta, cur = game.weapon.id, wanted = data.offWeapon || PAIR[cur] || DEFAULT_PAIR;
  return list.find(w => w.id === wanted && w.id !== cur) || list.find(w => w.id === (PAIR[cur] || DEFAULT_PAIR)) || list.find(w => w.id !== cur);
}

// 这一下换成哪把，换不了就是 null
export const swapTarget = (game, list) => (carriesTwo(game) ? offHandOf(game, list) : null);

// 换之前：手里这把的动作收干净，记下什么时候收起来的。换之后：把离手这段时间补给它
export function stow(game) {
  const p = game.player, w = game.weapon;
  if (!p) return;
  w.onStow?.(game);
  (p.stowedAt ||= {})[w.id] = game.time;
  game.buffers.parry = 0; // 按着的右键不会变成下一把的动作
}
export function draw(game) {
  const p = game.player, w = game.weapon, at = p?.stowedAt?.[w.id];
  if (at === undefined) return;
  delete p.stowedAt[w.id];
  w.onReturn?.(game, Math.max(0, game.time - at));
}

// 换刃的那一下：弓和链锯没有挥砍，用自己的方式打
export function swapStrike(game) {
  const p = game.player, w = game.weapon;
  p.link = { until: game.time + LINK.window, arrow: null, flying: w.swapFlies ? game.time + LINK.flight : 0 };
  if (!w.swapStrike) return game._trySlash();
  p.link.arrow = w.swapStrike(game)?.arrow || null;
  return true;
}

const SHIELD_HUD = { id: BUCKLER.owner, icon: "swordshield", color: BUCKLER.color, name: BUCKLER.name };
const isHeld = e => e.stunTimer > 0 || e.chillTimer > 0 || e.staggerTimer > 0;

export class OffHand {
  constructor(game, list) {
    this.game = game; this.list = list;
    game.events.on("before:hit", hit => this._link(hit));
    game.events.on("draw", ({ isBloom }) => { if (!isBloom) this._teach(); });
    game.events.on("start", () => { if (game.player) game.player.stowedAt = {}; });
    game.events.on("title", () => this.el?.classList.remove("show"));
  }

  // 用到时才建：选人页的预览也会另开一局，不能多出一格
  _build() {
    document.head.appendChild(Object.assign(document.createElement("style"), { textContent: `
.offhand{position:fixed;left:calc(30px + min(380px,30vw) + 26px);bottom:58px;z-index:22;display:none;align-items:center;gap:8px;color:#fff;font:700 12.5px/1 "PingFang SC","Microsoft YaHei",sans-serif;text-shadow:0 1px 5px #000;pointer-events:none}
.offhand.show{display:flex}
.offhand b{min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border:1px solid rgba(255,255,255,.6);border-radius:6px;display:inline-flex;align-items:center;justify-content:center;font-size:12px}
.offhand .ic{width:22px;height:22px}
.offhand i{display:block;position:relative;width:54px;height:3px;margin-top:5px;background:rgba(255,255,255,.18);transform:skewX(-24deg)}
.offhand i::after{content:"";position:absolute;inset:0;width:var(--ready,100%);background:var(--tint,#fff)}
.offhand.ready span{color:#ffd98a}
body:is(.finale-on,.cut-in,.lesson-on,.intro-on,.fallen,.duel-intro-on) .offhand{visibility:hidden}
` }));
    this.el = document.createElement("div");
    this.el.className = "offhand"; this.el.setAttribute("aria-label", "背后那把兵器");
    this.el.innerHTML = "<b></b><span class=\"ic-slot\"></span><div><span class=\"name\"></span><i></i></div>";
    document.body.appendChild(this.el);
  }

  // 被前一把控住的人，换刃斩打上去更疼
  _link(hit) {
    const { game } = this, link = game.player?.link, { enemy: e, cause } = hit;
    if (!link || cause?.phantom || cause?.ult) return;
    if (!isHeld(e)) return;
    if (game.time <= link.flying) Object.assign(link, { flying: 0, until: game.time + LINK.window }); // 飞到了，从现在起才算那一刻
    const mine = link.arrow ? cause?.arrow === link.arrow : game.time <= link.until;
    if (!mine) return;
    hit.damage *= LINK.bonus;
    if (link.told) return;
    link.told = true;
    game.vfx.addText(e.x, e.y - e.r - 36, "连携", game.weapon.color, 21, -46, 0.7);
    game.vfx.addRing(e.x, e.y, e.r + 46, game.weapon.color, 6, 0.26);
  }

  // 前一把刚把人控住，提醒一次可以换刃接上。说过几次就不再说
  _teach() {
    const g = this.game, p = g.player;
    if (!carriesTwo(g) || wearsShield(g) || !g.world || g.mode !== "playing" || !g.world.busyNearby || p.ult || g.time - (this.game.swapChainLog?.at(-1)?.time ?? -Infinity) < 3 || this.waitLeft(offHandOf(g, this.list).id) > 0) return;
    const e = g.enemies.find(o => o.hp > 0 && (o.stunTimer > 0.35 || o.chillTimer > 0.8) && Math.hypot(o.x - p.x, o.y - p.y) < 130);
    if (e) g.prompts.offer({ kind: "weak", text: `按 ${actionLabel("swap")} 换刃接上，更疼`, key: "swap-link", teach: "swap-link", x: e.x, y: e.y - e.r - 34, color: "#ffd98a" });
  }

  waitLeft(id) { const g = this.game, at = g.player?.swapChainCd?.[id]; return at === undefined ? 0 : Math.max(0, 5 - (g.time - at)); }

  // 只带一把的难度按了 V：说一声为什么没反应
  refuse() {
    const now = performance.now();
    if (now - (this.refusedAt ?? -Infinity) < EXPLAIN_EVERY * 1000) return;
    this.refusedAt = now;
    const g = this.game;
    if (hasShield(g.world?.save)) {
      g.ui.showToast("腕盾没戴上", freeHand(g.weapon.id) ? "在暂停页的副手栏戴上" : "只有回旋刃、御剑和链刃能用腕盾");
      return;
    }
    this.game.ui.showToast("只带了一把兵器", "最高难度「一刀修罗」才能背两把");
  }

  // 右下角道具旁边一小格：键、图标、换刃斩好了没
  sync() {
    const g = this.game, shield = wearsShield(g), show = (shield || carriesTwo(g)) && g.mode === "playing" && !g.trial && !g.tutorial?.active && !window.__STARBLADE_DOJO__?.active;
    if (!show) { this.el?.classList.remove("show"); return; }
    if (!this.el) this._build();
    this.el.classList.add("show");
    const s = shield && g.player.guard?.owner === BUCKLER.owner ? g.player.guard : null;
    const off = shield ? SHIELD_HUD : offHandOf(g, this.list);
    const left = shield ? Math.max(0, (s?.readyAt ?? 0) - g.time, s?.broken || 0) : this.waitLeft(off.id);
    const key = actionLabel("swap");
    if (this.shown !== off.id + key) {
      this.shown = off.id + key;
      this.el.setAttribute("aria-label", shield ? "副手盾" : "背后那把兵器");
      this.el.querySelector("b").textContent = key;
      this.el.querySelector(".ic-slot").innerHTML = iconSvg(off.icon);
      this.el.querySelector(".name").textContent = off.name;
      this.el.style.setProperty("--tint", off.color);
    }
    if (shield) {
      const label = s?.broken > 0 ? "崩盾" : s?.up ? "举盾" : left > 0 ? "盾撞冷却" : off.name;
      const name = this.el.querySelector(".name");
      if (name.textContent !== label) name.textContent = label;
    }
    this.el.classList.toggle("ready", left <= 0);
    this.el.style.setProperty("--ready", `${(shield ? s?.value ?? 100 : (1 - left / 5) * 100).toFixed(0)}%`);
  }
}
