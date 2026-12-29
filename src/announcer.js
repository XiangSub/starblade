// Stylish Action Killstreak Announcer & Ultrakill/DMC-Style Live Combat Feed
import { settingsStore } from "./settings.js";

const STREAKS = [
  null,
  null,
  { title: "双杀!", color: "#38f2ff", pitch: 1.0 },
  { title: "三连斩!", color: "#1ed760", pitch: 1.15 },
  { title: "四连绝杀!!", color: "#f5c451", pitch: 1.3 },
  { title: "五连超神!!", color: "#ff8a3d", pitch: 1.45 },
  { title: "✦ 裂渊无双!! ✦", color: "#ff3b6b", pitch: 1.65 },
];

export class StyleAnnouncer {
  constructor(game) {
    this.game = game;
    this.streak = 0;
    this.streakTimer = 0;
    this.lastGrade = "D";
    this._mountDom();
  }

  _mountDom() {
    if (!document.getElementById("sbx-style-feed")) {
      const feed = document.createElement("div");
      feed.id = "sbx-style-feed";
      feed.style.cssText = `
        position:fixed;right:20px;bottom:22px;z-index:14;pointer-events:none;
        display:flex;flex-direction:column-reverse;align-items:flex-end;gap:4px;
      `;
      document.body.appendChild(feed);
      this.feedEl = feed;
    }
    if (!document.getElementById("sbx-streak-banner")) {
      const ban = document.createElement("div");
      ban.id = "sbx-streak-banner";
      ban.style.cssText = `
        position:fixed;left:50%;top:156px;transform:translateX(-50%) scale(.9);z-index:17;pointer-events:none;
        opacity:0;padding:6px 20px;border-radius:999px;font:900 18px/1.1 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
        letter-spacing:.08em;background:rgba(7,11,20,.88);border:1.5px solid #38f2ff;
        text-shadow:0 0 18px currentColor;transition:opacity .18s,transform .18s;
      `;
      document.body.appendChild(ban);
      this.bannerEl = ban;
    }
  }

  reset() {
    this.streak = 0;
    this.streakTimer = 0;
    this.lastGrade = "D";
    if (this.feedEl) this.feedEl.innerHTML = "";
    if (this.bannerEl) this.bannerEl.style.opacity = "0";
  }

  pushStyle(label, color = "#38f2ff") {
    if (settingsStore.data.minimalHud !== false) return;
    if (!this.feedEl || this.game.mode !== "playing") return;
    const item = document.createElement("div");
    item.style.cssText = `
      padding:2px 9px;border-radius:7px;background:rgba(7,11,20,.82);border-right:3px solid ${color};
      color:${color};font:900 11.5px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.04em;
      box-shadow:0 4px 12px rgba(0,0,0,.4);transition:opacity .35s,transform .35s;
    `;
    item.textContent = label;
    this.feedEl.prepend(item);
    while (this.feedEl.children.length > 6) this.feedEl.lastChild.remove();
    setTimeout(() => { item.style.opacity = "0"; item.style.transform = "translateX(14px)"; }, 1750);
    setTimeout(() => item.remove(), 2150);
  }

  showBanner(text, color) {
    if (settingsStore.data.minimalHud !== false) return;
    if (!this.bannerEl) return;
    this.bannerEl.textContent = text;
    this.bannerEl.style.color = color;
    this.bannerEl.style.borderColor = color;
    this.bannerEl.style.boxShadow = `0 0 26px ${color}55`;
    this.bannerEl.style.opacity = "1";
    this.bannerEl.style.transform = "translateX(-50%) scale(1.06)";
    clearTimeout(this._hideTimer);
    this._hideTimer = setTimeout(() => {
      if (!this.bannerEl) return;
      this.bannerEl.style.opacity = "0";
      this.bannerEl.style.transform = "translateX(-50%) scale(.92)";
    }, 1150);
  }

  onKill(e, isBarrel) {
    if (settingsStore.data.minimalHud !== false) return;
    if (this.game.mode !== "playing") return;
    this.streak++;
    this.streakTimer = 2.6;
    if (isBarrel) this.pushStyle("+ 连锁爆破", "#ff9f1c");
    if (e?.elite) this.pushStyle("+ 精英斩首", "#f5c451");
    if (e?.isBoss) this.pushStyle("✦ 首领击破", "#f5c451");

    const cfg = STREAKS[Math.min(this.streak, STREAKS.length - 1)];
    if (cfg) {
      this.showBanner(cfg.title, cfg.color);
      this.pushStyle(`+${this.streak} 连杀`, cfg.color);
      const a = this.game.audio;
      if (a && a.playAnnounce && !a.muted) {
        a.playAnnounce("streak", cfg.pitch);
      }
    }
  }

  onParry() {
    this.pushStyle("+ 完美弹反", "#f5c451");
  }

  onPerfectDodge() {
    this.pushStyle("+ 极限擦弹", "#38f2ff");
  }

  update(realDt) {
    if (settingsStore.data.minimalHud !== false) return;
    if (this.game.mode !== "playing") return;
    if (this.streakTimer > 0) {
      this.streakTimer -= realDt;
      if (this.streakTimer <= 0) this.streak = 0;
    }
    const gGrade = this.game.lastGrade || "D";
    if (gGrade !== this.lastGrade) {
      if (gGrade === "S" || gGrade === "SS" || gGrade === "SSS") {
        const col = gGrade === "SSS" ? "#f5c451" : gGrade === "SS" ? "#ff3b6b" : "#ff8a3d";
        this.pushStyle(`★ 战斗评级 ${gGrade}!`, col);
      }
      this.lastGrade = gGrade;
    }
  }
}
