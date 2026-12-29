// V0065 住民与对话系统：8 名裂渊城住民，各有专属矢量肖像头像、3 个分支对话选项，且台词随主线进度（初入→相识→熔炉重燃→终战后）实时演变！
import { remapKey, keyLabel, settingsStore } from "../settings.js";
import { FOLK } from "./city-data.js";
import { iconSvg } from "../icons.js";
import { folkPortrait } from "./folk.js";

export function getStoryStage(save) {
  if (save?.done) return "finale";
  if (save?.ch1Done || (save?.keys || []).includes("forge")) return "after_forge";
  if (save?.met) return "key_hunt";
  return "early";
}


function luoDirections(save) {
  if (!save.keys.includes("harbor")) return "雨港码头的刽子手还守着雨钥匙。先回雨港清掉巡逻，再去码头找他。";
  if (!save.shopVisited && !Object.keys(save.bought || {}).length && !save.keys.includes("market"))
    return "往西南走几步就能找到老陈。先打开商店看看，不买东西也能接着走。";
  if (!save.keys.includes("market")) return "去灯笼主街点亮存档点，清掉巡逻。千面商人倒下后，记得捡起灯钥匙。";
  if (!save.forgeSwitch) return "往北过吊桥，点亮熔炉区的存档点，清完巡逻再去拉下总闸。";
  return "总闸已经拉下。去打倒熔心监工，捡起火钥匙和电磁抓钩。";
}

export const NPC_SCRIPTS = {
  luo: {
    greetings: {
      early:       "你终于从雨港过来了！那把星刃认了你。裂渊城四个区都被暴走首领封死，必须拿齐四把钥匙才能打开城门与王座。",
      key_hunt:    "熔炉区总闸一关，整座城的备用电路都在发抖。去北边拉下熔炉总闸，干掉熔心监工把「电磁抓钩」拿回来！",
      after_forge: "漂亮！熔炉重燃了，抓钩也在你手里。接下来顺着城门去城外十二处收集八道封印，裂渊中枢的王座之门就会开启。",
      finale:      "星渊巨像倒下了，整座城的警报第一次停了下来。你随时可以在这儿自由行走，剩下的城外星域和秘宝也在等你。",
    },
    choices: [
      {
        label: "问清楚下一步该去哪",
        reply: (stage, _, adv) => {
          if (stage === "finale") return "城里的灯都亮了。看看大地图，去那些你还没走过的地方吧。";
          if (stage === "after_forge") return adv.save.keys.includes("ice")
            ? "四把钥匙集齐了。跟着金色标记出城收集封印，集齐八道就能去王座。"
            : "去冰封水厂，用电磁抓钩飞过断桥，拿到冰钥匙。";
          return luoDirections(adv.save) + "按 M 打开大地图，金色标记就是主线目标。";
        },
      },
      {
        label: "打听裂渊城隐藏的近路与秘宝",
        reply: () => "窄巷里有四扇从里侧拉闩的铁门近路，还有五处带金色裂纹的封锁墙——长按左键打出蓄力末击就能劈开新路！",
      },
      {
        label: "领取机修师的应急星尘补给（限一次）",
        onceKey: "gift_luo",
        reply: (stage, already) => already
          ? "备用电池都塞给你啦，省着点在老陈那儿升级武器招式树！"
          : "拿着这袋 +35✦ 备用星尘结晶，顺便帮你把星核能量充满，去大干一场吧！",
        effect: (adv, already) => {
          if (already) return;
          if (adv.game.meta?.data) { adv.game.meta.data.shards += 35; adv.game.meta.save?.(); }
          adv.game.player.energy = 100;
        },
      },
    ],
  },
  shopkeeper: {
    greetings: {
      early:       "新来的浪人？我是老陈。这里不搞虚头巴脑的随机抽卡——纳米护板、主动道具、兵器招式树、四部位外观，明码标价买完永久归你。",
      key_hunt:    "听说你在帮阿洛查四把钥匙？建议先买张「全区情报图」，再挑两颗烟雾弹或医疗针带在 C 键槽里保命。",
      after_forge: "熔炉总闸通电后我的冷链货全到了！抓紧把常用兵器的 6 招分支树点亮，去城外十二处轻松得多。",
      finale:      "大英雄光临寒舍！就算巨像倒了，全城 48 招兵器绝技和 16 件外观装备老陈依旧给你留着。",
    },
    choices: [
      {
        label: "直接打开集市商铺（装备 / 道具 / 招式树 / 外观）",
        reply: () => "好嘞，慢慢挑！",
        effect: (adv) => { adv.dialogue?.close(); adv.shop?.toggle(true); },
      },
      {
        label: "问问哪种主动道具最实用",
        reply: () => "想玩背刺一击必杀就带「影遁烟雾弹」，怕断血就带「纳米医疗针」，打弹幕密集的首领带「光盾护膜胶囊」最稳。",
      },
      {
        label: "随便聊聊集市的生意",
        reply: () => "桥下深渊快车每趟都震得货架响，但只要你把城里清净下来，天桥集市的灯笼就不会熄。",
      },
    ],
  },
  teahouse: {
    greetings: {
      early:       "雨下得这么大，进来避避雨吧。我叫阿岚，这间茶馆就在天桥东口，站西边桥上还能看见深渊快车呼啸而过。",
      key_hunt:    "城里这几天巡逻队越来越多，不过它们只盯着正前方看——你从视野红线背后绕过去，能直接无声解决。",
      after_forge: "刚才天空亮起一道橘红火光，是你重启了熔炉总闸吧？茶馆的暖气终于恢复了，真得谢谢你。",
      finale:      "今晚的雨小了许多。难得看见裂渊城这么安宁，你的热茶我永远给你留着一壶。",
    },
    choices: [
      {
        label: "喝一杯阿岚的热茶（回复生命）",
        reply: () => "慢慢喝，别烫着。雨夜在外奔波，身子暖起来出刀才稳。",
        effect: (adv) => {
          const p = adv.game.player;
          p.hp = Math.min(p.maxHp, p.hp + 35);
          adv.game.audio?.playPickup?.(true);
          adv.game.vfx?.addText?.(p.x, p.y - 36, "热茶暖身 +35 生命", "#5ef2c2", 18, -40, 1.0);
        },
      },
      {
        label: "打听茶馆屋顶的传闻",
        reply: () => "嘘……我家茶馆东侧墙边有条老消防梯，听说以前走私客在屋顶藏了只发光密匣，你可以按 G 爬上去看看。",
      },
      {
        label: "告辞离开",
        reply: () => "路上当心，累了随时回来喝茶。",
      },
    ],
  },
  skewer: {
    greetings: {
      early:       "来两串刚烤好的星火肉串不？我是大虎！往北走过那座吊桥就是高温熔炉区，没带足血量别硬闯！",
      key_hunt:    "嘿，听说你跟阿洛搭上线了！熔炉区里头全是液压冲压机和传送带，聪明的刀客会把怪引到黄黑格子下面活活砸扁！",
      after_forge: "哈哈！熔心监工居然真被你放倒了！这下全城最难啃的骨头都碎了，敬你一串双倍辣的！",
      finale:      "星渊巨像都给你劈成两半了，以后大虎这摊位改名叫「星刃烤串」肯定爆满！",
    },
    choices: [
      {
        label: "吃一串星火肉串（补充星核能量）",
        reply: () => "够劲吧！吃完这串满格星核能量，进场直接 Q 键开炸！",
        effect: (adv) => {
          adv.game.player.energy = Math.min(100, (adv.game.player.energy || 0) + 45);
          adv.game.audio?.playPickup?.(true);
        },
      },
      {
        label: "请教天桥战斗的实用窍门",
        reply: () => "在天桥上别傻傻跟怪对砍——要么用重斩把杂兵直接轰下桥摔进深渊，等你在熔炉拿到电磁抓钩后还能用鼠标中键把它们甩下去，爽得很！",
      },
      {
        label: "回头再来光顾",
        reply: () => "随时来，炭火二十四小时不断！",
      },
    ],
  },
  fortune: {
    greetings: {
      early:       "脚步轻快，刀意含锋……老朽盲眼周。此城暗藏二十处秘宝，皆有裂缝、爬梯或地面霓虹箭头为引。",
      key_hunt:    "卦象显「火」与「冰」两极相冲。先往东北熔炉取火与抓钩，再赴西北冰厂跨断桥，顺势而为事半功倍。",
      after_forge: "你身上已有雷火气运护体！记住：城外十二处星域每次重访皆会变天——初到、事发后、深夜三面各藏机缘。",
      finale:      "大劫已过，星渊归寂。然老朽观天象，你之武道尚未止步——其余城外秘境仍留有未解之谜。",
    },
    choices: [
      {
        label: "请盲眼周占卜秘宝与磁锁方位",
        reply: (stage, _, adv) => `你当前已发现 ${(adv.save.secrets || []).length}/20 处城内秘宝、解开 ${(adv.save.magLocks || []).length}/4 处磁锁。按住 G 吸引悬浮铁箱入槽，或沿街寻找发光裂缝墙！`,
      },
      {
        label: "询问东广场灯钥匙首领的情报",
        reply: () => "「千面商人」爱丢星雷又会召幻影帮手，先清外围杂兵避开雷区，抓准他蓄力红光右键弹反破防，一轮爆发即可克敌。",
      },
      {
        label: "谢过老先生指点",
        reply: () => "善哉，刀锋所向，心明则胜。",
      },
    ],
  },
  bladesmith: {
    greetings: {
      early:       "站住，让老铁瞧瞧你的刀！星刃虽利，但单靠轻斩劈不开巷子里的加固封锁墙——长按左键打出金色蓄力末击试试！",
      key_hunt:    "雨港和集市的暗巷里藏着五堵带菱形裂纹的石墙，劈碎后不仅能抄近路，还能翻出不少星尘。",
      after_forge: "熔炉通电后我这儿的锻炉火候总算够了！带着星尘回来，以后老铁帮你把兵器底子锻到顶峰。",
      finale:      "能用这把刀劈开星渊巨像，老铁这辈子修刀也算值了！随时回来磨刀试刃。",
    },
    choices: [
      {
        label: "请教蓄力破墙重击的技巧",
        reply: () => "按住鼠标左键不放，连续挥斩到最后一段重击就会自带金色破墙重击，伤害与范围暴涨，还能一刀轰碎带裂纹标记的封锁墙！",
      },
      {
        label: "请老铁帮忙免费磨刃（限一次 +25✦）",
        onceKey: "gift_smith",
        reply: (stage, already) => already
          ? "刃口还锋利着呢，拿去实战砍怪才是最好的开刃！"
          : "叮当两锤，寒光立现！顺手把炉底剩的 +25✦ 星尘也送你拿去点招式树。",
        effect: (adv, already) => {
          if (already) return;
          if (adv.game.meta?.data) { adv.game.meta.data.shards += 25; adv.game.meta.save?.(); }
        },
      },
      {
        label: "多谢老铁，我去试试刀",
        reply: () => "好！记得别把刀崩豁口了！",
      },
    ],
  },
  engineer: {
    greetings: {
      early:       "你怎么跑进熔炉区了？我是值守技师苏禾！这儿到处是传送带、液压冲压机和高温蒸汽口，没准备好别乱拉中轴总闸！",
      key_hunt:    "阿洛派你来重启总闸的吧！中轴总闸就在我南边不远——拉下就会惊醒熔心监工，赢了它能拿到「火钥匙」和「电磁抓钩」！",
      after_forge: "太强了！总闸重启后产线恢复正常，现在你还能随时再拉一次总闸把冲压机切到安全停机模式，方便通行！",
      finale:      "裂渊城的动力中枢全靠你保住了！熔炉区这批高压磁锁里也藏着好货，有空用磁力手开开看。",
    },
    choices: [
      {
        label: "询问熔心监工与熔炉机关的应对方法",
        reply: () => "地面黄黑斜纹一闪就是冲压机要砸下来了，把小怪引进去一击必杀！对付监工留好右键弹反，弹中直接 2.5 倍破防。",
      },
      {
        label: "询问熔炉东侧城门通往哪",
        reply: () => "拿到火钥匙后，最东边的城门就会解锁，门外是「雷电塔林」——那边漆黑一片还劈落雷，砍亮高塔站在灯下才安全。",
      },
      {
        label: "知道了，小心高温",
        reply: () => "你也当心脚下的熔岩槽，直接冲刺跨过去就行！",
      },
    ],
  },
  watcher: {
    greetings: {
      early:       "外头风雪大，我是水厂守闸人林伯。西边冷库地面全是镜面坚冰，走上去会打滑惯性飘移，千万留神别冲进深水池！",
      key_hunt:    "南边那座断桥还没修好，不过东侧临时铺了条窄钢栈桥能绕过来；要是你先在熔炉拿到「电磁抓钩」，直接中键一勾就荡过来了。",
      after_forge: "你有电磁抓钩啦！那过断桥可太利索了。还有，水厂里的蓝色液氮罐都能砍爆，炸出来的冰雾能冻住一整片敌人！",
      finale:      "水厂的寒雾总算散了点。西门外就是「空中花园」，浮空岛之间没桥，得靠风口和抓钩在云海里飞跃！",
    },
    choices: [
      {
        label: "打听蓄水池涨潮与液氮罐的规律",
        reply: () => "冷却池每 24 秒涨落一回，屏幕弹出警示就往高处撤；蓝色液氮罐在存档点歇一下就会重新装满，放心拿来炸怪。",
      },
      {
        label: "问问水厂里有没有隐藏近路",
        reply: () => "冷库和水塔之间有扇单向铁门，从北侧绕进去按 G 拉开门栓就能永久抄近道，省得次次踩冰面绕大圈。",
      },
      {
        label: "保重身体，林伯",
        reply: () => "去吧年轻人，冰面上收住脚！",
      },
    ],
  },
};

const DLG_CSS = `
.sbdlg-prompt{
  position:fixed;left:50%;bottom:calc(28px + var(--prompt-lift,0px));transform:translateX(-50%);z-index:24;
  display:none;align-items:center;gap:10px;padding:8px 16px;border-radius:999px;
  background:rgba(10,16,32,.92);border:1.5px solid rgba(94,242,194,.75);color:#fff;
  font:800 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
  box-shadow:0 12px 30px rgba(0,0,0,.6),0 0 20px rgba(94,242,194,.24);cursor:pointer;
}
.sbdlg-prompt.show{display:inline-flex}
.sbdlg-prompt .ic{width:16px;height:16px;color:#5ef2c2}
.sbdlg-overlay{
  position:fixed;inset:0;z-index:49;display:none;align-items:flex-end;justify-content:center;padding:0 24px 36px;
  background:rgba(4,6,16,.55);backdrop-filter:blur(4px);
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
}
.sbdlg-overlay.open{display:flex}
.sbdlg-box{
  display:grid;grid-template-columns:184px 1fr;gap:22px;align-items:start;width:min(880px,94vw);
  padding:18px 22px 18px 16px;max-height:calc(100vh - 72px);overflow:auto;
  color:#eff6ff;background:linear-gradient(108deg,#16273f 0 20%,#0c1427 20%);
  border:1px solid #41577a;border-left:4px solid var(--speaker);border-bottom:2px solid var(--speaker);
  clip-path:polygon(0 0,100% 0,100% calc(100% - 18px),calc(100% - 18px) 100%,0 100%);
}
.sbdlg-av{position:relative;background:var(--speaker);padding:0 4px 3px 0;clip-path:polygon(0 0,100% 0,85% 100%,0 100%)}
.sbdlg-av-svg{width:100%;display:block;clip-path:polygon(0 0,100% 0,85% 100%,0 100%)}
.sbdlg-role{position:absolute;bottom:9px;left:0;padding:5px 18px 5px 10px;background:#060e1e;color:#eef6ff;
  clip-path:polygon(0 0,100% 0,calc(100% - 8px) 100%,0 100%);font-size:13px;font-weight:800}
.sbdlg-main{display:flex;flex-direction:column;gap:11px;min-width:0}
.sbdlg-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.sbdlg-name{font-size:16px;font-weight:900;color:#060c1a;background:var(--speaker);padding:4px 18px;
  clip-path:polygon(8px 0,100% 0,calc(100% - 8px) 100%,0 100%)}
.sbdlg-stage{font-size:12px;font-weight:800;color:#abc0de}
.sbdlg-close{border:1px solid #445978;background:#15243c;color:#e2e8f0;border-radius:4px;padding:6px 11px;font-size:12px;font-weight:800;cursor:pointer}
.sbdlg-close:hover{border-color:#ff778a;color:#ff9bad}
.sbdlg-text{font-size:17px;font-weight:600;line-height:1.65;color:#eef4ff;min-height:56px;margin:0}
.sbdlg-opts{display:flex;flex-direction:column;gap:7px}
.sbdlg-opt{
  display:flex;align-items:center;gap:12px;text-align:left;padding:8px 12px;
  background:#131f34;border:1px solid #2f435f;color:#e2e8f0;cursor:pointer;
  font:700 14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
  transition:border-color .14s,background .14s;
}
.sbdlg-opt:hover,.sbdlg-opt[aria-pressed=true]{border-color:var(--speaker);background:#20354f;color:#fff}
.sbdlg-opt:focus-visible,.sbdlg-close:focus-visible{outline:2px solid #fff;outline-offset:2px}
.sbdlg-key{
  flex:none;width:24px;height:24px;border-radius:4px;display:inline-flex;align-items:center;justify-content:center;
  background:#0a1224;border:1px solid #536482;color:var(--speaker);font:900 13px/1 ui-monospace,monospace;
}
.sbdlg-opt[aria-pressed=true] .sbdlg-key{color:#080e20;background:var(--speaker)}
.sbdlg-done{margin-left:auto;white-space:nowrap;color:#83e8cc;font-size:12px}
`;

const STAGE_LABEL = {
  early: "初入雨港",
  key_hunt: "钥匙追猎",
  after_forge: "熔炉重燃",
  finale: "裂渊归寂",
};

export class DialogueSystem {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.open = false;
    this.nearNpcId = null;
    this.currentId = null;
    this.currentText = "";
    this._injectStyles();
    this._mountDom();
    this._bindKeys();
    window.__STARBLADE_DIALOGUE__ = this;
  }

  _injectStyles() {
    if (document.getElementById("sbdlg-style")) return;
    const st = document.createElement("style");
    st.id = "sbdlg-style";
    st.textContent = DLG_CSS;
    document.head.appendChild(st);
  }

  _mountDom() {
    if (!document.getElementById("sbdlg-prompt")) {
      const p = document.createElement("button");
      p.id = "sbdlg-prompt";
      p.type = "button";
      p.className = "sbdlg-prompt";
      p.addEventListener("click", () => { if (this.nearNpcId) this.openNpc(this.nearNpcId); });
      document.body.appendChild(p);
      this.promptEl = p;
    } else {
      this.promptEl = document.getElementById("sbdlg-prompt");
    }
    if (!document.getElementById("sbdlg-overlay")) {
      const ov = document.createElement("div");
      ov.id = "sbdlg-overlay";
      ov.className = "sbdlg-overlay";
      ov.addEventListener("click", e => { if (e.target === ov) this.close(); });
      document.body.appendChild(ov);
      this.overlay = ov;
    } else {
      this.overlay = document.getElementById("sbdlg-overlay");
    }
  }

  _bindKeys() {
    window.addEventListener("keydown", e => {
      if (!this.adv.active || this.game.mode !== "playing") return;
      if (this.open) {
        if (remapKey(e.code) === "KeyJ") {
          e.preventDefault(); e.stopImmediatePropagation();
          if (!e.repeat) this.overlay.querySelector("#sbdlg-quests")?.click();
          return;
        }
        if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); return; }
        if (["Digit1", "Digit2", "Digit3"].includes(e.code) && !e.repeat) {
          e.preventDefault(); e.stopImmediatePropagation();
          this.pickOption(Number(e.code.slice(5)) - 1);
        }
        return;
      }
      if (remapKey(e.code) === "KeyG" && !e.repeat && this.nearNpcId && !this.adv.isModalOpen?.() && !this.adv.askGate && !this.adv.map?.play?.nearSwitch && !this.adv.map?.play?.nearShortcut && !this.adv.map?.play?.nearSecret && this.adv.down <= 0) {
        // Leave Old Chen's [G] directly opening his Market Shop!
        if (this.nearNpcId === "shopkeeper") return;
        e.preventDefault();
        e.stopImmediatePropagation();
        this.openNpc(this.nearNpcId);
      }
    }, true);
  }

  setProximity(npcId) {
    const valid = npcId && npcId !== "shopkeeper" && !this.adv.switchFirst(FOLK[npcId]) && this.adv.active && this.game.mode === "playing" && !this.adv.mapOpen && !this.adv.shop?.open && this.adv.down <= 0;
    this.nearNpcId = valid ? npcId : null;
    if (this.promptEl) {
      this.promptEl.classList.toggle("show", !!this.nearNpcId && !this.open);
      if (this.nearNpcId) {
        const f = FOLK[this.nearNpcId];
        const key = keyLabel(settingsStore.data.keybinds.interact);
        const text = `与 ${f.name}（${f.role}）对话 · 按 [${key}] 或点击`;
        if (this.promptEl.textContent !== text) {
          this.promptEl.innerHTML = `${iconSvg("clash")}<span></span>`;
          this.promptEl.querySelector("span").textContent = text;
        }
      }
    }
  }

  openNpc(id) {
    const f = FOLK[id], sc = NPC_SCRIPTS[id];
    if (!f || !sc) return false;
    this.currentId = id;
    this.selectedOption = -1;
    this.open = true;
    const stage = getStoryStage(this.adv.save);
    this.currentText = id === "luo" && stage === "key_hunt"
      ? luoDirections(this.adv.save) : sc.greetings[stage] || sc.greetings.early;
    this.adv.save.talkedNpc = this.adv.save.talkedNpc || [];
    if (!this.adv.save.talkedNpc.includes(id)) {
      this.adv.save.talkedNpc.push(id);
      this.adv._persist();
    }
    this.game.duelIntro?.hide?.();
    this.game._clearInputs?.();
    this.game.audio?.playPickup?.(false);
    this.promptEl?.classList.remove("show");
    this.render();
    this.overlay?.classList.add("open");
    return true;
  }

  pickOption(idx) {
    const id = this.currentId, sc = NPC_SCRIPTS[id];
    const ch = sc?.choices?.[idx];
    if (!ch) return false;
    const stage = getStoryStage(this.adv.save);
    const gifts = (this.adv.save.npcGifts = this.adv.save.npcGifts || {});
    const already = ch.onceKey ? !!gifts[ch.onceKey] : false;
    this.selectedOption = idx;
    this.currentText = ch.reply(stage, already, this.adv);
    if (ch.onceKey && !already) {
      gifts[ch.onceKey] = true;
      this.adv._persist();
    }
    ch.effect?.(this.adv, already);
    // All three replies complete the introduction. Opening the menu alone does not.
    if (id === "luo") this.adv.finishLuoTalk();
    this.game.audio?.playPickup?.(false);
    if (this.open) this.render();
    return true;
  }

  close() {
    this.open = false;
    this.currentId = null;
    this.overlay?.classList.remove("open");
    if (this.nearNpcId) this.promptEl?.classList.add("show");
  }

  render() {
    const id = this.currentId, f = FOLK[id], sc = NPC_SCRIPTS[id];
    if (!f || !sc || !this.overlay) return;
    const stage = getStoryStage(this.adv.save);
    const npcQuest = this.adv.sideQuests?.getQuestForNpc?.(id);
    const sqActive = npcQuest && this.adv.save.sideQuests?.activeId === npcQuest.id;
    this.overlay.style.setProperty("--speaker", f.hat || "#68f3ff");
    this.overlay.innerHTML = `
      <div class="sbdlg-box">
        <div class="sbdlg-av">
          <img class="sbdlg-av-svg" src="${folkPortrait(id, f)}" alt="${f.name}" draggable="false">
          <span class="sbdlg-role">${f.role}</span>
        </div>
        <div class="sbdlg-main">
          <div class="sbdlg-head">
            <div style="display:flex;align-items:center;gap:10px">
              <span class="sbdlg-name">${f.name}</span>
              <span class="sbdlg-stage">${STAGE_LABEL[stage]}</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <button type="button" class="sbdlg-close" id="sbdlg-quests" style="border-color:rgba(56,242,255,.5);color:#38f2ff">支线委托 [J]</button>
              <button type="button" class="sbdlg-close" id="sbdlg-close">离开 [ESC]</button>
            </div>
          </div>
          <p class="sbdlg-text" id="sbdlg-text"></p>
          <div class="sbdlg-opts">
            ${id === "bladesmith" ? `
              <button type="button" class="sbdlg-opt" id="sbdlg-open-smithy" style="border-color:#ffd166;background:rgba(255,122,46,.16)">
                <span class="sbdlg-key" style="border-color:#ffd166;color:#ffd166">锻</span>
                <span>打开老铁修刀铺 · 消耗星尘永久锻造星刃与体质（永久保留）</span>
              </button>
            ` : ""}
            ${npcQuest ? `
              <button type="button" class="sbdlg-opt" id="sbdlg-npc-quest" style="border-color:${npcQuest.color};background:rgba(56,242,255,.09)">
                <span class="sbdlg-key" style="border-color:${npcQuest.color};color:${npcQuest.color}">支</span>
                <span>${sqActive ? `追踪中【${npcQuest.category}】${npcQuest.title}：${npcQuest.hint}` : `接取支线【${npcQuest.category}】${npcQuest.title}（+${npcQuest.reward}✦）`}</span>
              </button>
            ` : ""}
            ${sc.choices.map((c, i) => `
              <button type="button" class="sbdlg-opt" data-dlg-opt="${i}" aria-pressed="${i === this.selectedOption}">
                <span class="sbdlg-key">${i + 1}</span>
                <span>${c.label}</span>
                ${c.onceKey && this.adv.save.npcGifts?.[c.onceKey] ? '<span class="sbdlg-done">已领取</span>' : ""}
              </button>
            `).join("")}
          </div>
        </div>
      </div>
    `;
    const keys = settingsStore.data.keybinds;
    this.overlay.querySelector("#sbdlg-text").textContent = this.currentText.replace(
      /按(住?) ([MG])(?= )/g, (_, hold, code) => `按${hold} ${keyLabel(code === "M" ? keys.map : keys.interact)}`
    );
    this.overlay.querySelector("#sbdlg-quests").textContent =
      `支线委托 [${keyLabel(settingsStore.data.keybinds.journal)}]`;
    this.overlay.querySelector("#sbdlg-close")?.addEventListener("click", () => this.close());
    this.overlay.querySelector("#sbdlg-open-smithy")?.addEventListener("click", () => {
      this.close();
      this.adv.smithy?.toggle?.(true);
    });
    this.overlay.querySelector("#sbdlg-quests")?.addEventListener("click", () => {
      this.close();
      this.adv.sideQuests?.toggleBoard?.(true);
    });
    this.overlay.querySelector("#sbdlg-npc-quest")?.addEventListener("click", () => {
      if (npcQuest) {
        this.adv.sideQuests?.accept?.(npcQuest.id);
        this.close();
      }
    });
    this.overlay.querySelectorAll("[data-dlg-opt]").forEach(btn => {
      btn.addEventListener("click", () => this.pickOption(Number(btn.dataset.dlgOpt)));
    });
  }
}
