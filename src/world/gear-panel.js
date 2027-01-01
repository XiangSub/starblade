// 暂停菜单右边的「身上带着」：手里的兵器和五个部位各是什么、有什么用、什么代价。手上有几件的点一下就换，打架时只能看。
import { iconSvg } from "../icons.js";
import { WEAPON_VARIANTS } from "../weapon-mastery.js";
import { PATHS, knowsPath } from "../content/paths/index.js";
import { DEFAULT_GEAR, GEAR_CATALOG, GEAR_SLOTS } from "./gear.js";

const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const icon = name => el("span", { className: "pg-icon", innerHTML: iconSvg(name) });

export class GearPanel {
  constructor(adventure, gear) {
    Object.assign(this, { adv: adventure, gear, root: null });
    adventure.game.events.on("pause", open => (open && adventure.active && !adventure.lesson.active ? this.show() : this.hide()));
    adventure.game.events.on("title", () => this.hide());
  }

  get locked() { const { adv } = this; return adv.fighting || !!adv.busyNearby || !!adv.fight?.running; }

  show() {
    this.hide();
    this.root = el("section", { id: "pause-gear" });
    this.root.setAttribute("aria-label", "身上带着");
    document.getElementById("pause-overlay").append(this.root);
    this._draw();
  }
  hide() { this.root?.remove(); this.root = null; }

  _draw() {
    this.root.replaceChildren(
      el("h3", { textContent: "身上带着" }),
      this._weapon(), ...this._path(), ...GEAR_SLOTS.map(slot => this._slot(slot)),
      el("p", { className: "pg-note", textContent: this.locked ? "附近还有敌人，打完再换。" : "有几件的，点一下就换上。更多装备在老陈那里。" }));
  }

  _row(slot, iconName, label, name, lines, picks = []) {
    const row = el("div", { className: "pg-row" }, icon(iconName),
      el("div", { className: "pg-say" }, el("h4", {}, el("em", { textContent: label }), name), ...lines, ...(picks.length ? [el("div", { className: "pg-picks" }, ...picks)] : [])));
    row.dataset.slot = slot;
    return row;
  }

  // 兵器：练到几级、已经会了哪几样、下一样还差几级
  _weapon() {
    const { weapon } = this.adv.game, level = window.__STARBLADE_MASTERY__?.getLevel(weapon.id) ?? 1, all = WEAPON_VARIANTS[weapon.id] || [];
    const known = all.filter(v => v.lv <= level), next = all.find(v => v.lv > level), last = known.at(-1);
    return this._row("weapon", "blade", "兵器", weapon.name, [
      el("p", { textContent: `熟练 ${level} 级，学会 ${known.length}/${all.length} 样${last ? `。最新：${last.name}，${last.desc}` : ""}` }),
      ...(next ? [el("p", { className: "pg-price", textContent: `${next.lv} 级学会：${next.name}，${next.desc}` })] : []),
    ]);
  }

  // 传承：学会了才有这一行。随时换，不花钱
  _path() {
    const { adv } = this, known = Object.values(PATHS).filter(o => knowsPath(adv.save, o.id)), now = known.find(o => o.id === adv.save.gear?.path);
    if (!known.length) return [];
    const picks = [...known, null].map(o => {
      const button = el("button", { type: "button", textContent: o?.name ?? "先不走", disabled: this.locked, onclick: () => this._walk(o?.id ?? null) });
      button.setAttribute("aria-pressed", String((o?.id ?? null) === (now?.id ?? null))); button.dataset.path = o?.id ?? "none";
      return button;
    });
    const lines = now ? [el("p", { textContent: now.lines.slice(0, 2).join("") }), el("p", { className: "pg-price", textContent: `代价：${now.price}` })] : [el("p", { textContent: `学会了${known.map(o => o.name).join("、")}，现在没在用` })];
    return [this._row("path", now?.icon ?? known[0].icon, "传承", now?.name ?? "空着", lines, picks)];
  }
  _walk(id) {
    if (this.locked || !this.adv.pathTrial.choose(id)) return;
    this._draw();
    this.root.querySelector(`[data-path="${id ?? "none"}"]`)?.focus({ preventScroll: true });
  }

  _slot({ id, label, icon: iconName }) {
    const worn = this.gear.getEquipped()[id], owned = GEAR_CATALOG[id].filter(def => this.gear.isOwned(def.id)), bare = id === "relic" && worn.id === DEFAULT_GEAR.relic;
    const picks = owned.length < 2 ? [] : owned.map(def => {
      const button = el("button", { type: "button", textContent: def.name, disabled: this.locked, onclick: () => this._wear(id, def.id) });
      button.setAttribute("aria-pressed", String(def.id === worn.id)); button.dataset.gear = def.id;
      return button;
    });
    const lines = [el("p", { textContent: bare && owned.length < 2 ? "还没有。打赢厉害的对手会送，老陈那里也卖" : worn.trait }), ...(worn.price ? [el("p", { className: "pg-price", textContent: `代价：${worn.price}` })] : [])];
    return this._row(id, iconName, label, worn.name, lines, picks);
  }

  _wear(slot, id) {
    if (this.locked || !this.gear.wear(slot, id)) return;
    this._draw();
    this.root.querySelector(`[data-gear="${id}"]`)?.focus({ preventScroll: true });
  }
}
