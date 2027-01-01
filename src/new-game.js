// 开局：选存档位 → 难度 → 角色 → 兵器，再进城。选到哪一项马上生效，兵器那一页的预览用的就是正式的引擎。
// 换存档位要重载页面，重载后接着做什么记在 sessionStorage 里（NEXT_KEY）
import { createSlotBackup } from "./save-backup.js";
import { downloadSave } from "./save-file.js";
import { CHARACTERS, characterStore } from "./characters.js";
import { LoadoutPreview } from "./loadout-preview.js";
import { loadoutMoves } from "./loadout-moves.js";
import { ACTIVE_KEY, activeSlot, deleteSlot, entriesOf, fillSlots, firstEmpty, spareSlots, sealStorage, switchSlot, trashed, undoDelete } from "./save-slots.js";
import { actionLabel } from "./settings.js";
import { LEVEL_NOTES } from "./difficulty-notes.js";
import { unsettled } from "./loadout-lock.js";
import { slotCard, slotCards } from "./slot-cards.js";
import { KEEPS, RESTS, cycleName, nextCycle } from "./world/cycle.js";
import { drawPilot } from "./title-art.js";
import { equipmentIcon, paintRelic } from "./title-menu.js";
import { skinStore } from "./skins.js";
import { DIFFICULTIES, WEAPONS, getWeapon } from "./weapons.js";

const NEXT_KEY = "starblade-next", FROM_KEY = "starblade-from"; // 重载后要做的事："play" 接着玩，"new" 选难度；从哪一档过来的，反悔时回去
const el = (tag, props = {}, ...children) => {
  const { data, aria, ...rest } = props, node = Object.assign(document.createElement(tag), rest);
  Object.assign(node.dataset, data);
  for (const [key, value] of Object.entries(aria ?? {})) node.setAttribute(`aria-${key}`, value);
  node.append(...children.filter(child => child != null && child !== false));
  return node;
};

export class NewGame {
  // enter：真正进城（要在按键或点击里调用，声音才放得出来）
  constructor(game, { enter, openSaves }) {
    Object.assign(this, { game, enter, openSaves, step: "", picked: {}, asking: null });
    this.root = el("section", { id: "new-game", className: "ng hidden", role: "dialog", aria: { modal: "true", labelledby: "ng-title" } });
    document.getElementById("title-overlay").after(this.root);
    window.addEventListener("keydown", e => this._onKey(e), true);
    window.addEventListener("storage", e => { if (e.key === ACTIVE_KEY) this._movedElsewhere(); });
    game.events.on("title", () => queueMicrotask(() => this.syncTitle()));
    this.syncTitle();
    this._resume();
  }

  get isOpen() { return !this.root.classList.contains("hidden"); }
  get hasProgress() { return slotCard(activeSlot()).state === "used"; }
  get steps() { return ["level", "hero", "weapon", ...(this.game.difficulty.twoWeapons ? ["second"] : [])]; }

  // ---------- 标题页 ----------
  syncTitle() {
    const cards = slotCards(), here = cards.find(o => o.active), main = document.getElementById("btn-adventure"), other = document.getElementById("btn-new-game");
    main.textContent = here.state === "used" ? "继续冒险" : "新的冒险";
    other.textContent = here.state === "used" ? "新的冒险" : "读取存档";
    other.classList.toggle("hidden", here.state !== "used" && !cards.some(o => o.state === "used"));
    document.getElementById("btn-load-save").classList.toggle("hidden", here.state !== "used"); // 跟在「上次玩到」后面，主菜单不多出一行
  }
  /** 标题页的主按钮：有进度接着玩，没有就从选难度开始 */
  start() {
    if (!this.hasProgress) { this.open("level"); return; }
    this.settling = unsettled(); // 旧存档、二周目还没定过难度、角色和兵器：先挑好，只问这一次
    if (this.settling) this.open("level"); else this.enter();
  }

  open(step) {
    this.asking = null;
    this.root.classList.remove("hidden");
    document.getElementById("title-overlay").inert = true;
    this._show(step);
  }
  close() {
    this.settling = false;
    this.root.classList.add("hidden");
    document.getElementById("title-overlay").inert = false;
    document.getElementById("btn-adventure").focus({ preventScroll: true });
  }

  // ---------- 换存档位 ----------
  _resume() {
    const next = sessionStorage.getItem(NEXT_KEY);
    sessionStorage.removeItem(NEXT_KEY);
    if (next === "new" && !this.hasProgress) this.open("level");
    else if (next === "play" && this.hasProgress) queueMicrotask(() => this.start());
  }
  _go(n, next, options) {
    try {
      this.game.world?.abandon?.();
      if (next === "new" && n !== activeSlot()) sessionStorage.setItem(FROM_KEY, String(activeSlot())); else sessionStorage.removeItem(FROM_KEY);
      switchSlot(n, options);
      sessionStorage.setItem(NEXT_KEY, next);
    } catch (error) {
      console.error("存档位没有换成", error);
      this._show("slot", error.name === "QuotaExceededError" ? "没有换成：浏览器空间不够。先下载再删掉一档。现在的进度没有变。" : `没有换成：${error.message}`);
      return;
    }
    sealStorage();
    location.reload();
  }
  _pickSlot(card) {
    if (card.state === "used") {
      if (card.active) { this.close(); this.start(); } else this._go(card.n, "play");
    } else if (card.state === "empty") {
      if (card.active) this._show("level");
      else this._go(card.n, "new", { fresh: !Object.keys(entriesOf(card.n)).length, seed: this._seed() }); // 只打过试炼、没进过城的位子，星尘留着
    }
  }
  // 新档唯一带过去的：现在是不是静音
  _seed() { return this.game.meta.data.muted ? { starblade_save_v2: JSON.stringify({ muted: true }) } : {}; }
  async _download(card) {
    const where = await downloadSave(createSlotBackup(card.n), `${card.n}`);
    if (where) this._show("slot", `${card.n} 号位下载到${where}`);
  }
  _delete(card) {
    const here = card.active;
    if (here) this.game.world?.abandon?.();
    try { deleteSlot(card.n); } catch (error) { console.error("没有删成", error); this._show("slot", "没有删成：浏览器空间不够。"); return; }
    if (here) { sealStorage(); location.reload(); return; }
    this._show("slot", `${card.n} 号位删掉了。`);
  }
  _undo() {
    const n = undoDelete();
    if (n && n === activeSlot()) { sealStorage(); location.reload(); return; }
    this._show("slot", n ? `放回 ${n} 号位了。` : "五个位都满了，没有地方放。");
  }
  _movedElsewhere() {
    this.game.world?.abandon?.(); // 另一个窗口换了存档位，这边再存就会盖到别的档上
    sealStorage();
    location.reload();
  }

  // ---------- 画面 ----------
  _show(step, message = "") {
    this.step = step;
    this.message = message;
    const at = this.steps.indexOf(step), names = { level: "难度", hero: "角色", weapon: "兵器", second: "背后那把" };
    const title = { slot: "选一个存档位", level: "选难度", hero: "选角色", weapon: "选兵器", second: "再挑一把背在身后" }[step];
    const note = { slot: "每一档各玩各的，进度、星尘、装备都不混。", level: "选好就定了，这一档一直是这个难度。", hero: "三个人闪避、被动和大招都不一样。选好就定了，这一档一直是他。", weapon: "右边是真打给你看。教学会教你这把怎么用。选好就定了，这一档一直用它。", second: "打的时候按 V 互换，前一把没打完的连段接着算。选好就定了。" }[step];
    const last = at === this.steps.length - 1, once = this.settling && at === 0 ? "从现在起，难度、角色和兵器一档只选一次。进度都还在。" : "";
    this.root.dataset.step = step;
    this.root.replaceChildren(
      el("header", { className: "ng-head" },
        at >= 0 && el("ol", { className: "ng-steps" }, ...this.steps.map((id, i) => el("li", { className: i === at ? "on" : i < at ? "done" : "", textContent: names[id], ...(i === at && { aria: { current: "step" } }) }))),
        el("h2", { id: "ng-title", textContent: title }), el("p", { textContent: once + note })),
      this.body = el("div", { className: `ng-body ng-${step}` }),
      el("footer", { className: "ng-foot" },
        el("button", { type: "button", id: "ng-back", textContent: "返回", onclick: () => this.back() }),
        el("p", { id: "ng-message", role: "status", textContent: message }),
        step === "slot" ? el("button", { type: "button", id: "ng-tools", textContent: "下载、导入和自动备份", onclick: () => { this.close(); this.openSaves(); } })
          : el("button", { type: "button", id: "ng-next", className: "ng-main", textContent: last ? "进入裂渊城" : "下一步", onclick: () => this.next() })),
    );
    this[`_${step}`]();
    this._sum();
    this._focus();
  }
  _focus() { (this.root.querySelector("#ng-no") || this.body.querySelector('[aria-checked="true"]') || this.body.querySelector(".ng-save.pick .ng-open") || this.root.querySelector("#ng-next"))?.focus({ preventScroll: true }); }
  // 页脚写着到现在选了什么
  _sum() {
    if (this.message || this.step === "slot") return;
    const { game } = this, parts = [game.difficulty.name, characterStore.getActive().name, game.weapon.name].slice(0, this.steps.indexOf(this.step) + 1);
    document.getElementById("ng-message").textContent = parts.join(" · ");
  }

  next() {
    const at = this.steps.indexOf(this.step);
    if (this.step === "weapon") this.picked.weapon = this.game.weapon.id;
    if (at < this.steps.length - 1) { this._show(this.steps[at + 1]); return; }
    if (this.step === "second") this.game.meta.setWeapon(this.game.weapon.id, this.picked.second);
    sessionStorage.removeItem(FROM_KEY);
    this.close();
    this.enter();
  }
  back() {
    if (this.asking) { this._show("slot"); return; }
    const at = this.steps.indexOf(this.step);
    if (at > 0) { this._show(this.steps[at - 1]); return; }
    const from = Number(sessionStorage.getItem(FROM_KEY));
    if (this.step === "level" && from) { sessionStorage.removeItem(FROM_KEY); this._go(from, "title"); return; } // 开新档又反悔：回到原来那一档
    this.close();
  }

  // 一排里选一个。picked 是现在选中的，选了马上生效
  _choices(list, picked, choose) {
    const row = el("div", { className: "ng-row", role: "radiogroup", aria: { labelledby: "ng-title" } });
    row.append(...list.map(({ id, className, nodes, label, color }) => {
      const button = el("button", { type: "button", role: "radio", className: `ng-card ${className ?? ""}`, data: { id }, aria: { checked: String(id === picked), ...(label && { label }) }, onclick: () => pick(button), ondblclick: () => this.next() }, ...nodes);
      if (color) button.style.setProperty("--tint", color);
      return button;
    }));
    const pick = button => {
      for (const other of row.children) other.setAttribute("aria-checked", String(other === button));
      button.focus({ preventScroll: true });
      choose(button.dataset.id);
      this._sum();
    };
    this.pick = pick;
    this.body.append(row);
    return row;
  }

  _slot() {
    const cards = slotCards(), focus = (this.wantEmpty && firstEmpty()) || activeSlot(), full = !cards.some(o => o.state === "empty");
    this.body.append(...cards.map(card => {
      const used = card.state === "used", lines = used ? [el("strong", { textContent: card.hero }), el("span", { textContent: `${card.cycle ? `${card.cycle} · ` : ""}${card.level} 级 · ${card.gear}` }), el("strong", { className: "ng-region", textContent: card.region }), el("span", { textContent: card.place }), el("small", { textContent: card.saved })]
        : [el("strong", { textContent: card.state === "broken" ? "这一档读不出来" : "空位" }), el("span", { textContent: card.state === "broken" ? "可以删掉，或者先去下面导入备份" : "在这里开新的冒险" })];
      return el("div", { className: `ng-save ${card.state}${card.active ? " active" : ""}${card.n === focus ? " pick" : ""}`, data: { slot: card.n } },
        el("button", { type: "button", className: "ng-open", disabled: card.state === "broken", onclick: () => this._pickSlot(card) },
          el("b", { textContent: card.n }), used && el("img", { src: card.portrait, alt: "", draggable: false }), el("div", {}, ...lines), used && this._scene(card), el("em", { textContent: used ? (card.active ? "继续" : "读取") : card.state === "empty" ? "新的冒险" : "" })),
        card.done && el("button", { type: "button", className: "ng-keep ng-again", textContent: "再来一周目", aria: { label: `用 ${card.n} 号位的本事再来一周目` }, onclick: () => this._askAgain(card) }),
        card.state === "used" && el("button", { type: "button", className: "ng-keep", textContent: "下载", aria: { label: `下载 ${card.n} 号位` }, onclick: () => this._download(card) }),
        card.state !== "empty" && el("button", { type: "button", className: "ng-delete", textContent: "删除", aria: { label: `删除 ${card.n} 号位` }, onclick: () => this._ask(card) }));
    }));
    const gone = trashed();
    if (gone) this.body.append(el("p", { className: "ng-gone" }, "刚删掉的那一档还在。", el("button", { type: "button", id: "ng-undo", textContent: "找回来", onclick: () => this._undo() })));
    if (full && !this.message) document.getElementById("ng-message").textContent = "五个位都满了。想开新的，先删掉一档。";
  }
  // 那个地方的小图（scripts/build-place-shots.mjs 拍的）。图取不到就只剩底下的斜切色块
  _scene(card) { return el("i", { className: "ng-scene" }, el("img", { src: card.scene, alt: "", draggable: false, onerror: e => e.target.remove() })); }
  _ask(card) {
    this._question(card, card.state === "used" ? `删掉 ${card.n} 号位？${card.hero}，在${card.region}，${card.place}。删完还能找回一次，再删别的就找不回了。` : `删掉 ${card.n} 号位里读不出来的东西？`, "删掉", () => this._delete(card));
  }
  // 再来一周目：先说清楚带什么、什么从头来、放到哪
  _askAgain(card) {
    const [to] = spareSlots();
    if (!to) { this._show("slot", "五个位都满了。想再来一周目，先下载再删掉一档。"); return; }
    const { cycle = 0 } = JSON.parse(entriesOf(card.n).starblade_adventure_v1);
    this._question(card, `开始${cycleName(cycle + 1)}？${KEEPS}都带着；${RESTS}从头来，难度、角色和兵器重新挑，敌人更强。${card.n} 号位原样留着，新的放进 ${to} 号位。`, "开始", () => this._again(card, to));
  }
  _again(card, to) {
    try { fillSlots([{ n: to, entries: nextCycle(entriesOf(card.n)) }]); } catch (error) {
      console.error("二周目没有开成", error);
      this._show("slot", error.name === "QuotaExceededError" ? "没有开成：浏览器空间不够。先下载再删掉一档。现在的进度没有变。" : `没有开成：${error.message}`);
      return;
    }
    this._go(to, "play");
  }
  _question(card, text, yes, act) {
    this._show("slot");
    this.asking = card;
    this.body.append(el("div", { className: "ng-ask", role: "alertdialog", aria: { labelledby: "ng-ask-text" } },
      el("p", { id: "ng-ask-text", textContent: text }),
      el("button", { type: "button", id: "ng-yes", textContent: yes, onclick: () => { this.asking = null; act(); } }),
      el("button", { type: "button", id: "ng-no", className: "ng-main", textContent: "先不要", onclick: () => this.back() })));
    this._focus();
  }

  _level() {
    this._choices(DIFFICULTIES.map(({ id, name, color }) => ({ id, color, nodes: [el("em", { textContent: LEVEL_NOTES[id].who }), el("strong", { textContent: name }), el("ul", {}, ...LEVEL_NOTES[id].facts.map(text => el("li", { textContent: text })))] })),
      this.game.difficulty.id, id => { this.game.selectDifficulty(id); this._refreshSteps(); });
  }
  // 选到最高难度会多出「背后那把」一步，上面那排跟着变
  _refreshSteps() {
    const list = this.root.querySelector(".ng-steps"), two = list.querySelector(".extra");
    if (this.game.difficulty.twoWeapons && !two && list.children.length < 4) list.append(el("li", { className: "extra", textContent: "背后那把" }));
    else if (!this.game.difficulty.twoWeapons && list.children.length > 3) list.lastElementChild.remove();
  }

  _hero() {
    const skin = skinStore.getActive(), weapon = this.game.weapon;
    this._choices(CHARACTERS.map(character => {
      const canvas = el("canvas", { width: 960, height: 790, aria: { hidden: "true" } }), c = canvas.getContext("2d");
      c.translate(927, 32); c.scale(-1, 1);
      drawPilot(c, { character, skin, weapon });
      return { id: character.id, color: character.accent, nodes: [canvas, el("strong", { textContent: character.name }), el("em", { textContent: character.title }), el("span", { textContent: character.dodge }), el("span", { className: "gold", textContent: character.passive })] };
    }), characterStore.getActive().id, id => { characterStore.equip(id); this.game.ui.syncMeta(this.game.meta); });
  }

  _weapon() { this._arsenal(WEAPONS, this.game.weapon.id, id => this.game.selectWeapon(id)); }
  _second() {
    const main = this.game.weapon.id, others = WEAPONS.filter(w => w.id !== main), saved = this.game.meta.data.offWeapon;
    this.picked.second = others.some(w => w.id === saved) ? saved : others[0].id;
    this._arsenal(others, this.picked.second, id => { this.picked.second = id; }, id => getWeapon(id));
  }
  // 左边是兵器名单，右边是选中那把的立绘、活动预览和三行说明
  _arsenal(list, picked, choose) {
    const poster = el("canvas", { width: 880, height: 760, aria: { hidden: "true" } }), live = el("canvas", { className: "live", aria: { hidden: "true" } }), name = el("strong"), tag = el("em"), moves = el("div", { className: "ng-moves" });
    const paint = id => {
      const weapon = getWeapon(id);
      paintRelic(poster, weapon);
      name.textContent = weapon.name; tag.textContent = weapon.tag;
      moves.replaceChildren(...loadoutMoves(id, characterStore.getActive().id, actionLabel("burst")).map(([key, text]) => el("p", {}, el("kbd", { textContent: key }), el("span", { textContent: text }))));
      this.preview?.restart();
    };
    this._choices(list.map(weapon => ({ id: weapon.id, className: "ng-arm", label: weapon.name, nodes: [Object.assign(el("i"), { innerHTML: equipmentIcon(weapon) }), el("span", { textContent: weapon.name })] })), picked, id => { choose(id); paint(id); });
    this.body.append(el("div", { className: "ng-show" }, el("div", { className: "ng-stage" }, poster, live), name, tag, moves));
    this.preview = this.step === "weapon" ? new LoadoutPreview(this.game, live, act => [...moves.children].forEach((row, i) => row.classList.toggle("on", i === act))) : null; // 背后那把不拿在手里，只看立绘
    paint(picked);
  }

  // ---------- 键盘 ----------
  _onKey(e) {
    if (!this.isOpen) return;
    const buttons = [...this.root.querySelectorAll("button:enabled")].filter(b => b.getClientRects().length), at = buttons.indexOf(document.activeElement), here = document.activeElement;
    if (e.code === "Tab") {
      e.preventDefault();
      buttons[(at + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
    } else if (e.code === "Escape") {
      e.preventDefault();
      if (!e.repeat) this.back();
    } else if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      this._arrow(e.key, buttons, at);
    } else if ((e.code === "Enter" || e.code === "NumpadEnter") && here?.matches('[role="radio"]')) {
      e.preventDefault();
      if (!e.repeat) this.next();
    } else if (e.code === "Enter" && e.repeat) e.preventDefault(); // 按着回车不会一路跳到底
    e.stopImmediatePropagation();
  }
  _arrow(key, buttons, at) {
    const row = this.body.querySelector('[role="radiogroup"]');
    if (!row) { buttons[(at + (key === "ArrowDown" || key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length]?.focus(); return; }
    const options = [...row.children], now = options.findIndex(b => b.getAttribute("aria-checked") === "true"), columns = getComputedStyle(row).gridTemplateColumns.split(" ").length;
    const to = now + { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[key];
    if (options[to]) this.pick(options[to]);
    else if (Math.abs(to - now) === 1) this.pick(options[(to + options.length) % options.length]);
  }
}
