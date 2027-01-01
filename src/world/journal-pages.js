// 冒险日志的六页各怎么摆。写什么由 journal-facts.js 从存档算，外框、页签和按键在 journal.js
import { iconSvg } from "../icons.js";
import { controlHint } from "../settings.js";
import { FOLK } from "./city-data.js";
import { folkPortrait } from "./folk.js";
import { chronicle, metLords, nextUp, people, places, progress } from "./journal-facts.js";
import { SIDE_QUESTS } from "./side-quests.js";

export const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children.filter(o => o != null)); return node; };
const text = (tag, className, textContent) => el(tag, { className, textContent });
const caption = (title, note = "") => el("header", { className: "jn-cap" }, text("h3", "", title), note ? text("p", "", note) : null);
const chip = label => text("h4", "jn-chip", label);
const empty = said => text("p", "jn-empty", said);
const body = (className, ...children) => el("div", { className: `jn-body ${className}` }, ...children);
const bar = (share, className = "") => { const node = el("span", { className: `jn-bar ${className}` }); node.style.setProperty("--share", `${share}%`); return node; };

// ---------- 目标 ----------
function needs(adv) {
  const { keys, seals, paths } = progress(adv);
  const row = (label, ...children) => el("div", { className: "jn-need" }, text("b", "", label), el("div", {}, ...children));
  return [
    row(`钥匙 ${keys.filter(k => k.got).length}/${keys.length}`, ...keys.map(({ name, color, got }) => { const node = text("span", `jn-key${got ? " got" : ""}`, name); node.style.setProperty("--key", color); return node; })),
    row(`封印 ${seals.got}/${seals.need}`, ...Array.from({ length: seals.need }, (_, i) => el("span", { className: `jn-seal${i < seals.got ? " got" : ""}` }))),
    ...(paths ? [row("转职", text("span", "", [paths.chosen ? `选了${paths.chosen}` : paths.learned.length ? `过了${paths.learned.join("、")}的试炼，还没选` : "还没转", paths.teacher].filter(Boolean).join("。")))] : []),
  ];
}
function goalPage({ adv, turnTo }) {
  const goal = adv.guide.buildObjective(), { activeQuest: quest, progressText } = adv.sideQuests, event = adv.streetEvents?.active?.def;
  const facts = [["去哪", goal.where], ["还有多远", goal.distance == null ? "" : `${goal.distance} 米`], ["做完能得到", goal.reward]].filter(([, said]) => said);
  const also = [
    quest && !goal.title.includes(quest.title) && { name: `委托：${quest.title}`, how: controlHint(quest.hint), at: adv.map.id === "city" ? progressText : "" },
    event && { name: `街头事件：${event.name}`, how: event.desc, at: "" },
  ].filter(Boolean);
  return [
    caption(goal.tag),
    body("jn-goal",
      el("section", { className: "jn-now" }, chip("现在要做"), text("h2", "", goal.title), text("p", "", goal.how),
        el("dl", {}, ...facts.map(([label, said]) => el("div", {}, text("dt", "", label), text("dd", "", said))))),
      el("section", {}, chip("下一步"), text("p", "", nextUp(adv, goal))),
      el("section", { className: "jn-needs" }, chip("还差什么"), ...needs(adv)),
      el("section", {}, chip("也可以做"),
        ...also.map(o => el("div", { className: "jn-also" }, text("b", "", o.name), text("span", "", o.how), o.at ? text("em", "", o.at) : null)),
        el("button", { type: "button", className: "jn-go", textContent: quest ? "换一条委托" : "看看有什么委托", onclick: () => turnTo("quests") }))),
  ];
}

// ---------- 委托 ----------
// 在追的排最前，再是接了的、没接的，做完的收成一行放最后
function questCard(quest, state, accept) {
  const { id, title, icon, color, category, desc, giver, reward } = quest, done = state === "done";
  const button = el("button", { type: "button", className: `sbsq-btn ${state}`, disabled: done, textContent: { active: "当前追踪中", accepted: "改追这条", open: "接取并追踪", done: "已完成" }[state], onclick: () => accept(id) });
  button.dataset.sqId = id;
  const name = el("span", { className: "sbsq-name", innerHTML: iconSvg(icon) }, text("span", "", title)), kind = text("span", "sbsq-cat", category);
  name.style.color = kind.style.color = color;
  if (done) return el("div", { className: "sbsq-card done" }, el("div", { className: "sbsq-row" }, name, button));
  return el("div", { className: `sbsq-card ${state}` },
    el("div", { className: "sbsq-row" }, name, kind), text("p", "sbsq-desc", desc),
    el("div", { className: "sbsq-row" }, text("span", "sbsq-meta", `委托人：${FOLK[giver].name} · 奖励 +${reward}✦`), button));
}
function questsPage({ adv, accept }) {
  const { accepted = [], completed = [] } = adv.save.sideQuests || {}, active = adv.sideQuests.activeQuest?.id, order = ["active", "accepted", "open", "done"];
  const stateOf = ({ id }) => (completed.includes(id) ? "done" : id === active ? "active" : accepted.includes(id) ? "accepted" : "open");
  const list = SIDE_QUESTS.map(quest => ({ quest, state: stateOf(quest) })).sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  return [caption(`城里的委托 ${completed.length}/${SIDE_QUESTS.length}`, "一次追踪一条，每做完 3 条最大生命永久 +6"), body("sbsq-grid", ...list.map(({ quest, state }) => questCard(quest, state, accept)))];
}

// ---------- 经过 ----------
function storyPage({ adv }) {
  const events = chronicle(adv.save);
  if (!events.length) return [caption("走到现在"), body("", empty("还没发生什么。做完的事会一件一件记在这里。"))];
  return [caption("走到现在", `${events.length} 件事，最新的在最后`), body("", el("ol", { className: "jn-story" }, ...events.map(({ kind, text: said }) => text("li", kind, said))))];
}

// ---------- 人物 ----------
function peoplePage({ adv }) {
  const { met, strangers } = people(adv), rest = strangers ? `还有 ${strangers} 个人没认识` : "城里的人都认识了";
  const card = ({ id, name, who, said, errand }) => el("article", { className: "jn-person" },
    el("img", { src: folkPortrait(id, FOLK[id]), alt: "", draggable: false }),
    el("div", {}, text("h4", "", name), text("p", "", who), text("q", "", controlHint(said)), text("p", `jn-errand${errand.open ? " open" : ""}`, errand.text)));
  return [caption(met.length ? `认识的人 ${met.length}` : "认识的人", rest), body(met.length ? "jn-people" : "", ...(met.length ? met.map(card) : [empty("还没跟谁说过话。走到住民身边就能搭话。")]))];
}

// ---------- 首领 ----------
function lordDetail({ name, title, face, won, moves, unseen, parts }) {
  const line = (label, said) => el("li", {}, text("b", "", label), text("span", "", said));
  const noted = moves.length ? [el("ul", { className: "jn-moves" }, ...moves.map(o => line(o.name, o.tip)))] : [empty(won ? "这一场打得早，招式没记下来。" : "还没看清出招。")];
  return [
    el("div", { className: "jn-lord-head" }, el("img", { src: face, alt: "", draggable: false }),
      el("div", {}, text("h2", "", name), text("p", "", title), text("em", won ? "won" : "", won ? "已经打倒" : "还没打倒"))),
    el("section", {}, chip("见过的招"), ...noted, moves.length && unseen ? text("p", "jn-more", `还有 ${unseen} 招没见过`) : null),
    ...(parts.length ? [el("section", {}, chip("打得坏的地方"), el("ul", { className: "jn-moves" }, ...parts.map(o => line(o.name, `${o.where}。坏了就得换招${o.lost.length ? `，不再用${o.lost.join("、")}` : ""}`))))] : []),
  ];
}
function lordsPage({ adv, lord, pickLord }) {
  const met = metLords(adv.save);
  if (!met.length) return [caption("交过手的首领"), body("", empty("还没跟首领交过手。打过以后，见过的招和怎么躲都会记在这里。"))];
  const detail = el("div", { className: "jn-lord jn-scroll" }), list = el("div", { className: "jn-lords jn-scroll" }), now = met.find(o => o.id === lord) ?? met.at(-1);
  const show = picked => {
    pickLord(picked.id);
    for (const button of list.children) button.setAttribute("aria-checked", String(button.dataset.lord === picked.id));
    detail.replaceChildren(...lordDetail(picked));
    detail.scrollTop = 0;
  };
  list.setAttribute("role", "radiogroup"); list.setAttribute("aria-label", "交过手的首领");
  list.append(...met.map(o => {
    const button = el("button", { type: "button", onclick: () => show(o) }, el("img", { src: o.face, alt: "", draggable: false }), text("span", "", o.name));
    button.setAttribute("role", "radio"); button.dataset.lord = o.id;
    return button;
  }));
  show(now);
  return [caption(`交过手的首领 ${met.length}`, "只记你亲眼见过的招"), el("div", { className: "jn-duo" }, list, detail)];
}

// ---------- 地图 ----------
function mapPage({ adv }) {
  const { share, zones, unseenZones, outside } = places(adv), count = (label, got, all) => text("span", got >= all ? "full" : "", `${label} ${got}/${all}`);
  const row = (place, ...facts) => el("li", {}, el("div", { className: "jn-place" }, text("b", "", place.name), bar(place.share), text("em", "", `${place.share}%`)), el("p", {}, ...facts));
  const city = zones.map(o => row(o, count("存档点", o.lit, o.shrines), count("秘宝", o.found, o.secrets)));
  const beyond = outside.map(o => row(o, count("存档点", o.lit, o.shrines), o.sealed == null ? null : text("span", o.sealed ? "full" : "", o.sealed ? "封印到手" : "封印还没拿"),
    o.shut ? text("span", "jn-door", `还有 ${o.shut} 道暗门没开`) : null, ...o.clues.map(clue => text("span", "jn-clue", `线索：${clue}`))));
  return [
    caption(`裂渊城 探索 ${share}%`, unseenZones ? `还有 ${unseenZones} 个区没去过` : "五个区都去过了"),
    body("jn-map", el("section", {}, chip("城里"), el("ul", { className: "jn-places" }, ...city)), el("section", {}, chip("城外"), ...(beyond.length ? [el("ul", { className: "jn-places" }, ...beyond)] : [empty("还没出过城。")]))),
  ];
}

export const PAGES = Object.freeze([
  { id: "goal", label: "目标", draw: goalPage }, { id: "quests", label: "委托", draw: questsPage }, { id: "story", label: "经过", draw: storyPage },
  { id: "people", label: "人物", draw: peoplePage }, { id: "lords", label: "首领", draw: lordsPage }, { id: "map", label: "地图", draw: mapPage },
]);
