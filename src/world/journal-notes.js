// 冒险日志自己要记的两样：跟哪个首领交过手、见过他哪几招（save.seenMoves），哪个住民在主线走到哪儿的时候跟你说过话（save.heard）。
// 老存档没有这两样，当成还没记过。见到新的才写一次存档
import { colossusMoveAt } from "../content/colossus-moves.js";
import { getStoryStage } from "./dialogue.js";

export const TECH = "tech:"; // 高难度的变招，和平常的招分开记
const READYING = ["windup", "cast"]; // 首领准备出招的两种状态；这时候招已经看得见了

const add = (list, item) => (list.includes(item) ? list : [...list, item]);
// 存档里的一栏：坏掉的、认不出来的当成空的
export const notesOf = (book, id) => (Array.isArray(book?.[id]) ? book[id].filter(o => typeof o === "string") : []);
const hasPage = (book, id) => Array.isArray(book?.[id]);

// 他现在正要出哪一招；没在出招就是 null
export function moveInView(e) {
  if (e.state === "technique") return e.technique ? TECH + e.technique.moves[e.technique.index] : null;
  return e.isLord ? (READYING.includes(e.state) ? e.move : null) : colossusMoveAt(e.state);
}

export class JournalNotes {
  constructor(adventure) {
    this.adv = adventure;
    adventure.game.events.on("step", () => { if (adventure.active) this._watch(); });
  }

  // 正在跟你打的首领。他叫来的影子和手下不算
  get foe() { const { adv } = this; return adv.game.enemies.find(e => e.hp > 0 && !e.caller && ((e.isLord && e.alert) || e === adv.boss)) ?? null; }

  _watch() {
    const { adv, foe } = this, { dialogue } = adv;
    if (foe) this._note("seenMoves", foe.type, moveInView(foe));
    if (dialogue.open && dialogue.currentId) this._note("heard", dialogue.currentId, getStoryStage(adv.save));
  }

  _note(book, id, item) {
    const { save } = this.adv, had = notesOf(save[book], id), now = item ? add(had, item) : had;
    if (hasPage(save[book], id) && now.length === had.length) return;
    save[book] = { ...save[book], [id]: now };
    this.adv._persist();
  }
}
