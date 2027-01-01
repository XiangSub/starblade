// V0065 住民与对话系统：8 名裂渊城住民，各有专属矢量肖像头像、3 个分支对话选项，且台词随主线进度（初入→相识→熔炉重燃→终战后）实时演变！
import { UNIQUES } from "../content/uniques.js";
import { remapKey, actionLabel, controlHint, inputText, padName } from "../settings.js";
import { FOLK } from "./city-data.js";
import { STEP_IDS } from "./chapter-ids.js";
import { isReady } from "./pacing.js";
import { iconSvg } from "../icons.js";
import { guardRepeatClicks } from "./keeper-ui.js";
import { keeperPoster } from "./keeper-art.js";

export function getStoryStage(save) {
  if (save?.done) return "finale";
  if (save?.ch1Done || (save?.keys || []).includes("forge")) return "after_forge";
  if (save?.met) return "key_hunt";
  return "early";
}


const LUO_SAYS = {
  first_fight: "雨港那伙混混还堵着街。往西过桥，先替我把他们赶走。",
  smith: "雨港拉面店旁边就是老铁的修刀铺。回去找他淬火，头一次他不收钱。",
  docks: "码头仓库那批货还没追回来。往西过桥，去雨港南边的仓库。",
  shop: "老陈的店就在旁边，跟着金色箭头走几步。先挑一件装备，再去灯笼主街。",
  lantern: "灯笼主街上有一伙收保护费的。打退他们，点亮旁边的存档点。",
  duelist: "主街南边有个剑客专等人比试。他拔刀那一下弹得开。练熟这一手，再去碰首领。",
  guards: "刽子手的人守在雨港桥头。先把他们清掉，他自己会出来。",
  lord_harbor: "雨港码头的刽子手守着雨钥匙。他冲过来之前刀会先指着你，看准了往旁边躲。站他旁边能打断砍刀，上边能掀兜帽，下边能撕斗篷，坏了他就得换招。",
  north: "集市往北那条街，刽子手的同伙正在逃。追上去，别让他们缓过来。",
  lord_market: "千面商人守着灯钥匙。他会叫帮手，绕到他上边打碎面具，就再也叫不来了。倒下后记得捡钥匙。",
  forge_gate: "往北过吊桥就是熔炉区。打退守门的，点亮那里的存档点。",
  forge_elite: "炉膛边上守着一只矿渣傀儡，一身重甲，正面砍不动。等他砸空，绕到背后去。",
  switch: "傀儡倒了，去中轴把总闸拉下来。监工会醒，先把血回满。",
  lord_forge: "总闸已经拉下。去打倒熔心监工，捡起火钥匙和电磁抓钩。",
};

function luoDirections(save) {
  const step = STEP_IDS[save.ch1Step];
  // 旧档可能已经拿过雨钥匙，不能让人回去重打一遍开场。
  if (save.keys?.includes("harbor") && ["first_fight", "smith", "docks"].includes(step)) return LUO_SAYS.shop;
  if ((step === "luo" || step === "shop") && Object.keys(save.bought || {}).length) return LUO_SAYS.lantern;
  if (step === "lantern" && save.ch1Fights?.includes(step)) return "主街清净了。去街北边，把集市的存档点点亮。";
  if (step === "forge_gate" && save.ch1Fights?.includes(step)) return "守门的已经倒下了。顺着吊桥往北，去点亮熔炉区的存档点。";
  return LUO_SAYS[step] || LUO_SAYS.shop;
}

export const NPC_SCRIPTS = {
  luo: {
    greetings: {
      early:       "我是阿洛。你过桥时，听见裂渊底下的动静了吗？\n四个首领各守一把钥匙。要进王座，还得从城外带回八道封印。",
      key_hunt:    "四个首领各守一把钥匙。别急着去拼命，先把刀磨快、装备带齐，再去敲他们的门。",
      after_forge: "熔炉重新点着了！抓钩能带你过断桥。王座还得靠四把钥匙和八道封印才能打开。",
      finale:      "星渊巨像倒下了，整座城的警报第一次停了下来。你随时可以在这儿自由行走，剩下的城外星域和秘宝也在等你。",
    },
    choices: [
      {
        label: "我该先去哪儿？",
        reply: (stage, _, adv) => {
          if (stage === "finale") return "城里的灯都亮了。看看大地图，去那些你还没走过的地方吧。";
          if (adv.save.keys.length === 4) return adv.save.seals.length >= 8
            ? "钥匙、封印都齐了。去城心的王座，斩碎星渊巨像的核心。"
            : "四把钥匙集齐了。跟着金色标记出城收集封印，集齐八道就能去王座。";
          if (stage === "after_forge" && !adv.save.keys.includes("ice"))
            return "去冰封水厂，用电磁抓钩飞过断桥，拿到冰钥匙。";
          return luoDirections(adv.save) + "\n按 M 打开大地图，金色标记就是主线目标。";
        },
      },
      {
        label: "附近有近路吗？",
        reply: () => "留意巷口的铁门。从里头拉开门闩，下回就能抄近路了。",
      },
      {
        label: "应急补给 · 35 星尘，充满星核",
        onceKey: "gift_luo", stardust: 35,
        reply: (stage, already) => already
          ? "备用的星尘都给你了。星核没电了？打中敌人就能充。"
          : "这 35 星尘你收好。星核也给你充满了。",
        effect: (adv, already) => {
          if (already) return;
          adv.game.player.energy = 100;
        },
      },
    ],
  },
  shopkeeper: {
    greetings: {
      early:       "新来的？我叫老陈。靠门这排卖装备，往里走还有道具和招式。",
      key_hunt:    "听说你在帮阿洛查四把钥匙？建议先买张「全区情报图」，再带点烟雾弹或医疗针，紧要关头按 C 保命。",
      after_forge: "熔炉总闸通电后我的冷链货全到了！抓紧把常用兵器的 6 招分支树点亮，去城外十二处轻松得多。",
      finale:      "英雄，来得正好！你上回瞧中的那批货，我一直给你留着。",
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
        label: "喝杯热茶 · 回复 35 生命",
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
        label: "吃串烤肉 · 回复 45 星核",
        reply: () => "趁热吃！等星核攒满了，按 Q 就能放大招。每把兵器、每个人的都不一样。",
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
        label: "学放火 · 炎狱",
        when: adv => adv.pathTrial.offers("fire"),
        reply: () => "火不在手上，在你落刀的地方。来，老朽借你一用。",
        effect: adv => { adv.dialogue.close(); adv.pathTrial.invite("fire"); },
      },
      {
        label: "学引雷 · 雷霆",
        when: adv => adv.pathTrial.offers("bolt"),
        reply: () => "雷要有处可去。桩先插好，它自己认路。来，老朽借你一用。",
        effect: adv => { adv.dialogue.close(); adv.pathTrial.invite("bolt"); },
      },
      {
        label: "看看自己的影子 · 二转",
        when: adv => adv.pathTrial.offers("second"),
        reply: () => "五道封印照出了你的影子。打得赢它，本事才真是你的。",
        effect: adv => { adv.dialogue.close(); adv.pathTrial.invite("second"); },
      },
      {
        label: "问问城外的遗物",
        when: adv => adv.save.keys.length === 4 && UNIQUES.some(o => !adv.gear.isOwned(o.id)),
        reply: (stage, _, adv) => {
          const next = UNIQUES.find(o => !adv.gear.isOwned(o.id));
          return next ? `${next.hint}
进了${next.from}，解开三处机关，便能带回「${next.name}」。` : "你已见过那些旧物了。";
        },
      },
      {
        label: "请盲眼周占卜秘宝与磁锁方位",
        reply: (stage, _, adv) => `你当前已发现 ${(adv.save.secrets || []).length}/20 处城内秘宝、解开 ${(adv.save.magLocks || []).length}/4 处磁锁。按住 G 吸引悬浮铁箱入槽，或沿街寻找发光裂缝墙！`,
      },
      {
        label: "询问东广场灯钥匙首领的情报",
        when: adv => !adv.save.keys.includes("market"), // 拿到灯钥匙就不用问了
        reply: () => "「千面商人」爱丢星雷又会召幻影帮手，先清外围杂兵避开雷区，抓准他蓄力红光那一下，用右键看破破防，一轮爆发即可克敌。他身上三样都打得坏：旁边打折扇，上边打面具，下边打灯笼。面具一碎，他就叫不来帮手了。",
      },
      {
        label: "谢过老先生指点",
        when: adv => !["fire", "bolt", "second"].some(id => adv.pathTrial.offers(id)), // 有本事可学时让出一行，窗口矮也放得下
        reply: () => "善哉，刀锋所向，心明则胜。",
      },
    ],
  },
  bladesmith: {
    greetings: {
      early:       "站住，让老铁瞧瞧你的刀！星刃虽利，巷子里带裂纹的封锁墙，多劈几下就碎——按住左键连斩到末击，一刀就够！",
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
        label: "炉底的余料 · 25 星尘",
        onceKey: "gift_smith", stardust: 25,
        reply: (stage, already) => already
          ? "炉底都刮干净了，一粒也没剩。"
          : "这一炉还剩 25 星尘，归你了。留着下回淬火用。",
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
        reply: () => "黄黑斜纹一闪，冲压机就要砸下来了。把追兵引过去，自己先冲出去。监工手里的重锤、背上的冷却管、两条腿都能打坏：站他旁边打锤，绕到上边打管子，在下边打腿。坏了他就得换招。",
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
.sbdlg-overlay {
  position:fixed;inset:0;z-index:49;display:none;align-items:flex-end;justify-content:center;
  background:linear-gradient(#05081755,#05081766 22%,#060914ed 58%,#060914 84%);
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;
  --signal:#f42145; --line:#c5d3ed38; --paper:#fff9ef;
}
.sbdlg-overlay.open { display:flex; }
body:has(.sbdlg-overlay.open) :is(#hud,#stage-banner,#toast-stack,.skill-bar) { visibility:hidden !important; }
.sbdlg-box {
  position:relative;isolation:isolate;
  display:grid;grid-template-columns:32% minmax(0,1fr);gap:3%;
  width:min(93vw,156vh);max-height:96vh;align-items:end;
  color:var(--paper);
}
.sbdlg-av {
  position:relative;align-self:stretch;display:flex;align-items:end;
  isolation:isolate;pointer-events:none;
}
.sbdlg-av::before,.sbdlg-av::after {
  content:"";position:absolute;inset:6% 0 0 -13%;z-index:-1;
  clip-path:polygon(29% 0,100% 0,69% 100%,0 100%);
  background:radial-gradient(#0a12264d 16%,transparent 18%) 0 0/9px 9px,
    linear-gradient(160deg,var(--signal) 22%,#a00831 75%);
}
.sbdlg-av::after {
  clip-path:polygon(100% 0,100% 7%,71% 100%,0 100%,0 97%,70% 97%);
  background:#ff8797;
}
.sbdlg-av-svg {
  position:absolute;width:116%;height:105%;object-fit:contain;object-position:center bottom;
  left:-10%;bottom:0;
}
.sbdlg-av { mask-image:linear-gradient(#000 72%,transparent 100%); }
.sbdlg-main { min-width:0; padding:2vh 1vw 5vh; max-height:94vh; overflow:auto; scrollbar-width:thin; }
.sbdlg-head, .sbdlg-actions, .sbdlg-who { display:flex;align-items:center;gap:1.2vh; }
.sbdlg-head { flex-wrap:wrap;justify-content:space-between;gap:1vh 2vw;padding-bottom:1.55vh;border-bottom:1px solid var(--line); }
.sbdlg-name {
  font-size:max(24px,4vh);font-weight:950;transform:skew(-10deg);letter-spacing:.05em;
  text-shadow:.04em .04em #bb1634;line-height:1.2;
}
.sbdlg-role {
  font-size:max(13px,1.7vh);font-weight:800;
  background:var(--speaker);color:#0b0f1d;
  padding:.27em 1.15em;clip-path:polygon(.55em 0,100% 0,calc(100% - .55em) 100%,0 100%);
}
.sbdlg-close {
  border:1px solid var(--line);background:#070a16a6;color:#e3e8f2;
  padding:.6em .95em;font:inherit;font-size:max(12px,1.52vh);font-weight:700;cursor:pointer;
}
.sbdlg-close.answered {
  border:0;padding:.7em 1.4em;background:#db153d;color:#fff;
  clip-path:polygon(.6em 0,100% 0,calc(100% - .6em) 100%,0 100%);
}
.sbdlg-close.answered:is(:hover,:focus-visible) { background:var(--signal);text-decoration:underline;text-underline-offset:.2em; }
.sbdlg-close:hover { color:#fff;border-color:#fff; }
.sbdlg-text {
  font-size:max(17px,2.36vh);line-height:1.65;font-weight:600;color:#f6f3ee;min-height:3.3em;
  margin:1.95vh 0 2.7vh;text-shadow:0 2px 5px #000;white-space:pre-line;text-wrap:balance;
}
.sbdlg-opts { display:flex;flex-direction:column;gap:.65vh; }
.sbdlg-opt {
  display:flex;align-items:center;gap:1em;text-align:left;cursor:pointer;
  border:0;border-left:3px solid transparent;min-height:5vh;padding:.65vh 1.15vw;
  font:inherit;font-size:max(14px,1.92vh);font-weight:700;line-height:1.5;
  background:linear-gradient(98deg,#c3cbea14,transparent);color:#dce2ef;
}
.sbdlg-opt:hover, .sbdlg-opts:not(:has(:hover)) .sbdlg-opt:focus-visible,
.sbdlg-opts:not(:has(:hover,:focus-visible)) .sbdlg-opt[aria-pressed=true] {
  background:linear-gradient(108deg,#d61a3d,#951134e6 72%,#88112c00);border-left-color:white;color:#fff;
}
.sbdlg-opt:focus-visible,.sbdlg-close:focus-visible { outline:2px solid #fff;outline-offset:1px; }
.sbdlg-key {
  min-width:1.65em;height:1.55em;display:inline-grid;place-items:center;flex:none;
  font-size:.88em;font-weight:850;line-height:1;background:#0c0f1d;border:1px solid #ecf2ff88;
  color:#e9edfa;transform:skew(-9deg);
}
.sbdlg-done { margin-left:auto;white-space:nowrap;color:#fff2bf;font-size:.87em; }
#sbdlg-npc-quest {
  margin-top:1vh;border-top:1px solid var(--line);padding-top:1.25vh;
  font-size:max(13px,1.66vh);font-weight:550;color:#ccd4e6;
}
#sbdlg-npc-quest .sbdlg-key { min-width:3.25em;color:#7af6ed;border-color:#7af6ed80; }
#sbdlg-open-smithy .sbdlg-key { color:#ffd166;border-color:#ffd16688; }
@media (max-width:900px) {
  .sbdlg-box { grid-template-columns:22% minmax(0,1fr); }
  .sbdlg-av-svg { object-position:center; }
}
`;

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
      p.addEventListener("click", () => this._interact());
      document.body.appendChild(p);
      this.promptEl = p;
    } else {
      this.promptEl = document.getElementById("sbdlg-prompt");
    }
    if (!document.getElementById("sbdlg-overlay")) {
      const ov = document.createElement("div");
      ov.id = "sbdlg-overlay";
      ov.className = "sbdlg-overlay";
      ov.setAttribute("role", "dialog");
      ov.setAttribute("aria-modal", "true");
      ov.setAttribute("aria-labelledby", "sbdlg-name");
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
        if (e.code === "Tab" || e.code === "ArrowDown" || e.code === "ArrowUp") {
          e.preventDefault(); e.stopImmediatePropagation();
          const tab = e.code === "Tab";
          const buttons = [...this.overlay.querySelectorAll(tab ? "button" : ".sbdlg-opt")];
          const from = buttons.indexOf(document.activeElement);
          const step = (tab ? e.shiftKey : e.code === "ArrowUp") ? -1 : 1;
          const start = from >= 0 ? from : step > 0 ? -1 : 0;
          buttons[(start + step + buttons.length) % buttons.length].focus();
          return;
        }
        if (remapKey(e.code) === "KeyJ") {
          e.preventDefault(); e.stopImmediatePropagation();
          if (!e.repeat) this.overlay.querySelector("#sbdlg-quests")?.click();
          return;
        }
        if (e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); this.close(); return; }
        if (/^Digit[1-9]$/.test(e.code) && !e.repeat) {
          e.preventDefault(); e.stopImmediatePropagation();
          this.pickOption(Number(e.code.slice(5)) - 1);
        }
        return;
      }
      if (remapKey(e.code) === "KeyG" && !e.repeat && this._interact()) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }

  // 点提示和按交互键走同一个入口。老陈由商店接管，首次淬火直接进修刀铺。
  _interact() {
    const { adv, nearNpcId: id } = this, play = adv.map?.play;
    if (!id || id === "shopkeeper" || !adv.active || this.game.mode !== "playing" || adv.down > 0 ||
        adv.isModalOpen?.() || adv.askGate || play?.nearSwitch || play?.nearShortcut || play?.nearSecret) return false;
    if (!this._isErrand(id)) return this.openNpc(id);
    adv.smithy.toggle(true);
    return true;
  }

  _isErrand(npcId) { return npcId === "bladesmith" && this.adv.story.current?.id === "smith"; }

  setProximity(npcId) {
    const valid = npcId && npcId !== "shopkeeper" && !this.adv.switchFirst(FOLK[npcId]) && this.adv.active && this.game.mode === "playing" && !this.adv.mapOpen && !this.adv.shop?.open && this.adv.down <= 0;
    this.nearNpcId = valid ? npcId : null;
    if (this.promptEl) {
      this.promptEl.classList.toggle("show", !!this.nearNpcId && !this.open);
      if (this.nearNpcId) {
        const f = FOLK[this.nearNpcId];
        const key = actionLabel("interact");
        const text = this._isErrand(this.nearNpcId) ? `[${key}] 找${f.name}淬火` : `[${key}] 与${f.name}对话`;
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
    this.overlay?.classList.add("open");
    this.render();
    return true;
  }

  // 现在能选的几句。带 when 的到了时候才有
  _choices(id) { return NPC_SCRIPTS[id].choices.filter(c => !c.when || c.when(this.adv)); }

  pickOption(idx) {
    const id = this.currentId, sc = NPC_SCRIPTS[id];
    const ch = sc && this._choices(id)[idx];
    if (!ch) return false;
    const stage = getStoryStage(this.adv.save);
    const already = !!(ch.onceKey && this.adv.save.npcGifts?.[ch.onceKey]);
    this.selectedOption = idx;
    this.currentText = ch.reply(stage, already, this.adv);
    if (ch.onceKey && !already) this.adv.earn(ch.stardust || 0, save => { save.npcGifts = { ...save.npcGifts, [ch.onceKey]: true }; });
    ch.effect?.(this.adv, already);
    if (id === "luo") {
      this.adv.finishLuoTalk();
      // 首次见面时，领补给或问近路也会推进主线。把去向带在同一句回复里。
      if (idx !== 0 && this.adv.story.current?.id === "luo") this.currentText += "\n" + luoDirections(this.adv.save);
    }
    this.game.audio?.playPickup?.(false);
    if (this.open) this.render();
    return true;
  }

  close() {
    const { open, currentId } = this;
    this.open = false;
    this.currentId = null;
    if (open && currentId === "luo") this.adv.finishLuoTalk(); // 开场白就讲了钥匙和王座，听完直接走也算找到他了
    if (open && !this.adv.brawl) this.adv.guide.hushDash();
    this.overlay?.classList.remove("open");
    if (this.nearNpcId) this.promptEl?.classList.add("show");
  }

  render() {
    const id = this.currentId, f = FOLK[id], sc = NPC_SCRIPTS[id];
    if (!f || !sc || !this.overlay) return;
    const quests = isReady(this.game, "quests"), npcQuest = quests ? this.adv.sideQuests?.getQuestForNpc?.(id) : null;
    const sqActive = npcQuest && this.adv.save.sideQuests?.activeId === npcQuest.id;
    const answered = id === "luo" && this.selectedOption >= 0 && this.adv.story.current?.id === "luo";
    this.overlay.style.setProperty("--speaker", f.hat || "#68f3ff");
    this.overlay.innerHTML = `
      <div class="sbdlg-box">
        <div class="sbdlg-av">
          <img class="sbdlg-av-svg" src="${keeperPoster(id)}" alt="${f.name}" draggable="false">
        </div>
        <div class="sbdlg-main">
          <div class="sbdlg-head">
            <div class="sbdlg-who">
              <span class="sbdlg-role">${f.role}</span>
              <span class="sbdlg-name" id="sbdlg-name">${f.name}</span>
            </div>
            <div class="sbdlg-actions">
              ${quests ? '<button type="button" class="sbdlg-close" id="sbdlg-quests"></button>' : ""}
              <button type="button" class="sbdlg-close${answered ? " answered" : ""}" id="sbdlg-close">${answered ? "结束对话" : "离开"} ${inputText("[Esc]")}</button>
            </div>
          </div>
          <p class="sbdlg-text" id="sbdlg-text" aria-live="polite"></p>
          <div class="sbdlg-opts">
            ${id === "bladesmith" ? `
              <button type="button" class="sbdlg-opt" id="sbdlg-open-smithy">
                <span class="sbdlg-key">锻</span>
                <span>打开修刀铺 · 花星尘永久强化</span>
              </button>
            ` : ""}
            ${this._choices(id).map((c, i) => `
              <button type="button" class="sbdlg-opt" data-dlg-opt="${i}" aria-pressed="${i === this.selectedOption}">
                <span class="sbdlg-key">${i + 1}</span>
                <span>${c.label}</span>
                ${c.onceKey && this.adv.save.npcGifts?.[c.onceKey] ? '<span class="sbdlg-done">已领取</span>' : ""}
              </button>
            `).join("")}
            ${npcQuest ? `
              <button type="button" class="sbdlg-opt" id="sbdlg-npc-quest">
                <span class="sbdlg-key">可选</span>
                <span>${sqActive ? `追踪中 · ${npcQuest.title}　查看委托` : `接取支线 · ${npcQuest.title}　+${npcQuest.reward} ✦`}</span>
              </button>
            ` : ""}
          </div>
        </div>
      </div>
    `;
    guardRepeatClicks(this.overlay.querySelector(".sbdlg-box"));
    this.overlay.querySelector("#sbdlg-text").textContent = controlHint(this.currentText);
    if (quests) this.overlay.querySelector("#sbdlg-quests").textContent =
      `支线委托${padName("back") ? "" : ` [${actionLabel("journal")}]`}`; // 手柄在对话里没有直达的键，走过去按 A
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
      if (!sqActive) this.adv.sideQuests.accept(npcQuest.id);
      this.close();
      if (sqActive) this.adv.sideQuests.toggleBoard(true);
    });
    this.overlay.querySelectorAll("[data-dlg-opt]").forEach(btn => {
      btn.addEventListener("click", () => this.pickOption(Number(btn.dataset.dlgOpt)));
    });
    const selected = this.overlay.querySelector('[aria-pressed="true"]') || this.overlay.querySelector(".sbdlg-opt");
    selected?.focus({ preventScroll: true });
  }
}
