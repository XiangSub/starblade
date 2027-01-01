// V0047 兵器招式树：每把兵器各 6 个永久可解锁招式（3 阶分支树），解锁后永久生效，在冒险模式彻底替代随机三选一！
import { WEAPONS } from "../weapons.js";
import { ownWeapons } from "../loadout-lock.js";
import { iconSvg } from "../icons.js";
import { groundRift } from "../content/blunt-hit.js";
import { BOW_REACH } from "../content/bow.js";
import { getChainsawState } from "../content/chainsaw.js";
import { sightReach } from "../content/reach.js";

const TAU = Math.PI * 2;
const BOLT_REACH = 230; // 招式放出去的剑气、飞镖飞多远：差不多到画面上下边，不打看不见的人
const SAW_HOT = 2.7, SAW_STORM_HITS = 21; // 链锯最高升温 2.8；每 0.095 秒锯一下，21 下约 2 秒

export const WEAPON_TREES = {
  katana: [
    { id: "k1", tier: 1, col: 2, req: [],           cost: 45,  icon: "blade",     name: "拔刀迅斩",   desc: "太刀斩击范围 +8%，每次挥斩额外回复 +4 能量。" },
    { id: "k2", tier: 2, col: 1, req: ["k1"],       cost: 75,  icon: "wave",      name: "剑气纵横",   desc: "连斩末击向前斩出一道穿透青蓝剑气波（52 伤害）。" },
    { id: "k3", tier: 2, col: 3, req: ["k1"],       cost: 75,  icon: "sprint",    name: "电光残影",   desc: "完美擦弹/冲刺后下次斩击必暴并获得 +35% 增伤。" },
    { id: "k4", tier: 3, col: 1, req: ["k2"],       cost: 110, icon: "frost",     name: "霜刃断流",   desc: "斩击附带 2.2 秒寒霜减速，对受寒敌军伤害 +22%。" },
    { id: "k5", tier: 3, col: 3, req: ["k3"],       cost: 110, icon: "lightning", name: "看破雷弧",   desc: "成功看破向附近 3 名敌人劈落连锁金雷（各 68 伤害）。" },
    { id: "k6", tier: 3, col: 2, req: ["k2", "k3"], cost: 145, icon: "comet",     name: "星陨居合阵", desc: "末击引爆 13 米金青剑阵震波（95 伤害 + 清近身弹幕）。" },
  ],
  daggers: [
    { id: "d1", tier: 1, col: 2, req: [],           cost: 45,  icon: "rapid",     name: "疾风连刺",   desc: "双刃基础暴击率 +10%，起手连斩攻速更凌厉。" },
    { id: "d2", tier: 2, col: 1, req: ["d1"],       cost: 75,  icon: "clash",     name: "影刃飞镖",   desc: "连斩末击额外朝前方甩出 2 枚高速紫影飞镖（各 36 伤害）。" },
    { id: "d3", tier: 2, col: 3, req: ["d1"],       cost: 75,  icon: "heart",     name: "幻影续航",   desc: "击杀敌军立刻回复 1 段体力并恢复 +6 生命。" },
    { id: "d4", tier: 3, col: 1, req: ["d2"],       cost: 110, icon: "heavy",     name: "暗影穿心",   desc: "末击必定暴击并附加 +40% 处决伤害加成。" },
    { id: "d5", tier: 3, col: 3, req: ["d3"],       cost: 110, icon: "dodge",     name: "折跃影环",   desc: "完美闪避时原地引爆 10 米紫影切割环（60 伤害）。" },
    { id: "d6", tier: 3, col: 2, req: ["d2", "d3"], cost: 145, icon: "nova",      name: "千刃绝影杀", desc: "末击向周围放射 6 枚穿透星影刃弹（各 42 伤害）。" },
  ],
  scythe: [
    { id: "s1", tier: 1, col: 2, req: [],           cost: 45,  icon: "heavy",     name: "阔弧收割",   desc: "星镰横扫范围 +8%，每次击杀额外回复 +5 生命。" },
    { id: "s2", tier: 2, col: 1, req: ["s1"],       cost: 75,  icon: "nova",      name: "引力漩涡",   desc: "末击将 15 米内轻敌向中心聚拢并造成 45 暗影伤害。" },
    { id: "s3", tier: 2, col: 3, req: ["s1"],       cost: 75,  icon: "heart",     name: "血月狂澜",   desc: "生命低于 65% 时镰刃伤害自动 +30% 且每击回血 +3。" },
    { id: "s4", tier: 3, col: 1, req: ["s2"],       cost: 110, icon: "bomb",      name: "魂火灼烧",   desc: "命中引燃目标并爆发 36 点猩红灵魂溅射伤害。" },
    { id: "s5", tier: 3, col: 3, req: ["s3"],       cost: 110, icon: "parry",     name: "死神反震",   desc: "成功看破引爆 13 米猩红镰波（95 伤害 + 清弹）。" },
    { id: "s6", tier: 3, col: 2, req: ["s2", "s3"], cost: 145, icon: "comet",     name: "深渊终焉舞", desc: "末击释放 360° 裂渊双环爆震（110 伤害 + 强击退）。" },
  ],
  lance: [
    { id: "l1", tier: 1, col: 2, req: [],           cost: 45,  icon: "sprint",    name: "超导突刺",   desc: "枪矛贯通射程 +8%，每次出枪额外回复 +5 能量。" },
    { id: "l2", tier: 2, col: 1, req: ["l1"],       cost: 75,  icon: "lightning", name: "高压电弧",   desc: "命中触发 12 米蓝电跳跃至周边 2 名敌人（各 44 伤害）。" },
    { id: "l3", tier: 2, col: 3, req: ["l1"],       cost: 75,  icon: "clash",     name: "磁轨震击",   desc: "末击冲击波大幅击退周边轻敌，轻松轰落深渊。" },
    { id: "l4", tier: 3, col: 1, req: ["l2"],       cost: 110, icon: "blade",     name: "破甲贯通",   desc: "末击超导光束必暴且基础伤害 +35%。" },
    { id: "l5", tier: 3, col: 3, req: ["l3"],       cost: 110, icon: "parry",     name: "脉冲炮反",   desc: "成功看破朝前方射出一道穿透轨道脉冲炮（105 伤害）。" },
    { id: "l6", tier: 3, col: 2, req: ["l2", "l3"], cost: 145, icon: "comet",     name: "天基电浆炮", desc: "末击在尖端引爆 9 米高能电浆环（125 伤害 + 麻痹）。" },
  ],
  chakram: [
    { id: "c1", tier: 1, col: 2, req: [],           cost: 45,  icon: "rapid",     name: "相位加速",   desc: "回旋刃范围 +8%，并附带永久移速 +6%。" },
    { id: "c2", tier: 2, col: 1, req: ["c1"],       cost: 75,  icon: "wave",      name: "棱镜分裂",   desc: "末击额外向左右 ±22° 射出 2 枚青绿分裂星刃（各 40 伤害）。" },
    { id: "c3", tier: 2, col: 3, req: ["c1"],       cost: 75,  icon: "dodge",     name: "星环充能",   desc: "每次闪避/擦弹回复 +14 能量并立刻刷新斩击冷却。" },
    { id: "c4", tier: 3, col: 1, req: ["c2"],       cost: 110, icon: "frost",     name: "冰晶折射",   desc: "命中冻结缓速 2.4 秒并附加 32 点寒晶碎裂伤害。" },
    { id: "c5", tier: 3, col: 3, req: ["c3"],       cost: 110, icon: "parry",     name: "看破旋刃阵", desc: "成功看破环绕自身发射 4 枚外扩星刃清扫周围。" },
    { id: "c6", tier: 3, col: 2, req: ["c2", "c3"], cost: 145, icon: "nova",      name: "无限相位暴", desc: "末击引爆 10 米相位风暴环（105 伤害 + 震碎敌弹）。" },
  ],
  gauntlets: [
    { id: "g1", tier: 1, col: 2, req: [],           cost: 45,  icon: "heavy",     name: "重拳蓄压",   desc: "拳套攻击范围 +8%，每次出拳附带额外 +15% 伤害。" },
    { id: "g2", tier: 2, col: 1, req: ["g1"],       cost: 75,  icon: "wave",      name: "熔岩冲击波", desc: "末击向前轰出一道炽热熔岩气浪（62 伤害）。" },
    { id: "g3", tier: 2, col: 3, req: ["g1"],       cost: 75,  icon: "heart",     name: "铁壁反击",   desc: "成功看破回复 +14 生命并获得 3 秒狂热猛攻。" },
    { id: "g4", tier: 3, col: 1, req: ["g2"],       cost: 110, icon: "bomb",      name: "震地裂波",   desc: "末击引爆 11 米震地波，晕眩非首领敌军 1.2 秒。" },
    { id: "g5", tier: 3, col: 3, req: ["g3"],       cost: 110, icon: "nova",      name: "超新星护体", desc: "击杀敌军触发 9 米烈日火花爆破（54 伤害）。" },
    { id: "g6", tier: 3, col: 2, req: ["g2", "g3"], cost: 145, icon: "comet",     name: "裂星苍穹破", desc: "末击触发双层超新星爆裂（130 伤害 + 强力击飞）。" },
  ],
  anchor: [
    { id: "an1", tier: 1, col: 2, req: [],             cost: 45,  icon: "frost",     name: "霜链淬炼",   desc: "霜鲸锚三段链条长度 +10%，链越长，范围和伤害越高。" },
    { id: "an2", tier: 2, col: 1, req: ["an1"],        cost: 75,  icon: "wave",      name: "甩锚破浪",   desc: "「甩」甩出的锚头激起 16 米冰浪，对沿线敌人追加 40 伤害。" },
    { id: "an3", tier: 2, col: 3, req: ["an1"],        cost: 75,  icon: "heavy",     name: "重锚蓄势",   desc: "按住左键蓄链速度 +30%，链长上限额外 +0.4。" },
    { id: "an4", tier: 3, col: 1, req: ["an2"],        cost: 110, icon: "bomb",      name: "冰震落锚",   desc: "「砸」落地爆发 9 米冰环，震碎范围内敌方弹幕。" },
    { id: "an5", tier: 3, col: 3, req: ["an3"],        cost: 110, icon: "parry",     name: "寒链反缠",   desc: "成功看破后，下一次命中直接把敌人冻成冰雕（首领只减速）。" },
    { id: "an6", tier: 3, col: 2, req: ["an2", "an3"], cost: 145, icon: "comet",     name: "霜鲸摆尾",   desc: "「砸」落地后锚头回旋，再补一圈横扫（86 伤害）。" },
  ],
  bow: [
    { id: "b1", tier: 1, col: 2, req: [],             cost: 45,  icon: "rapid",     name: "冰弦凝神",   desc: "拉弓蓄弦速度 +18%，射出的冰弦箭飞行速度 +12%。" },
    { id: "b2", tier: 2, col: 1, req: ["b1"],        cost: 75,  icon: "wave",      name: "穿云冰矢",   desc: "射出完美箭时，旁边再飞出一支穿透冰矢（56 伤害）。" },
    { id: "b3", tier: 2, col: 3, req: ["b1"],        cost: 75,  icon: "frost",     name: "寒弦碎步",   desc: "箭命中后移速 +25%，持续 1.2 秒，方便边退边射。" },
    { id: "b4", tier: 3, col: 1, req: ["b2"],        cost: 110, icon: "bomb",      name: "冰爆箭簇",   desc: "完美箭命中首个敌人时炸开 9 米冰环（48 伤害）。" },
    { id: "b5", tier: 3, col: 3, req: ["b3"],        cost: 110, icon: "dodge",     name: "弦上霜华",   desc: "完美拉弓窗口延长 0.14 秒，蓄满时获得一次短暂无敌。" },
    { id: "b6", tier: 3, col: 2, req: ["b2", "b3"],  cost: 145, icon: "comet",     name: "极光连珠",   desc: "射出完美箭时，再扇形补射 3 支冰矢（各 44 伤害）。" },
  ],
  hammer: [
    { id: "h1", tier: 1, col: 2, req: [],           cost: 45,  icon: "heavy",     name: "锻打起势",   desc: "落地冲击波范围 +12%，每次抡锤额外回复 +5 能量。" },
    { id: "h2", tier: 2, col: 1, req: ["h1"],       cost: 75,  icon: "wave",      name: "熔岩裂隙",   desc: "第二下重砸向前喷出一道熔岩浪（70 伤害）。" },
    { id: "h3", tier: 2, col: 3, req: ["h1"],       cost: 75,  icon: "rapid",     name: "铁匠的耐性", desc: "砸空后的硬直减半，不再怕挥早一拍。" },
    { id: "h4", tier: 3, col: 1, req: ["h2"],       cost: 110, icon: "bomb",      name: "碎甲余震",   desc: "重砸引爆 9 米熔岩环（70 伤害），晕眩非首领敌人 0.8 秒。" },
    { id: "h5", tier: 3, col: 3, req: ["h3"],       cost: 110, icon: "parry",     name: "铁砧回响",   desc: "成功看破震出 13 米冲击（90 伤害），清掉近身弹幕。" },
    { id: "h6", tier: 3, col: 2, req: ["h2", "h3"], cost: 145, icon: "hammer",    name: "炉心坠落",   desc: "重砸时前方再落下一柄熔金巨锤（140 伤害 + 强力击飞）。" },
  ],
  whipsword: [
    { id: "wb1", tier: 1, col: 2, req: [],             cost: 45,  icon: "whipsword", name: "长鳞", desc: "链子长一成，多出来的那截全算刀尖。" },
    { id: "wb2", tier: 2, col: 1, req: ["wb1"],        cost: 75,  icon: "bomb",      name: "裂鳞", desc: "刀尖打中人时炸开 4 米（26 伤害），一次最多三处。" },
    { id: "wb3", tier: 2, col: 3, req: ["wb1"],        cost: 75,  icon: "clash",     name: "缠劲", desc: "多缠 1.5 秒，缠住的人多挨两成伤害。" },
    { id: "wb4", tier: 3, col: 1, req: ["wb2"],        cost: 110, icon: "wave",      name: "回龙", desc: "绕身那一圈末了再震开 12 米（45 伤害）。" },
    { id: "wb5", tier: 3, col: 3, req: ["wb3"],        cost: 110, icon: "dash",      name: "借力", desc: "荡出去的地方炸开 9 米（70 伤害），马上又能缠人。" },
    { id: "wb6", tier: 3, col: 2, req: ["wb2", "wb3"], cost: 145, icon: "whipsword", name: "龙吟", desc: "荡过去以后 3 秒内，下一次绕身一圈全算刀尖，再重五成。" },
  ],
  flyswords: [
    { id: "fs1", tier: 1, col: 2, req: [],             cost: 45,  icon: "flyswords", name: "第七把剑", desc: "多悬一把，变成七把。" },
    { id: "fs2", tier: 2, col: 1, req: ["fs1"],        cost: 75,  icon: "wave",      name: "回锋",     desc: "收剑时路上的伤害提高四成。" },
    { id: "fs3", tier: 2, col: 3, req: ["fs1"],        cost: 75,  icon: "parry",     name: "剑幕",     desc: "绕身那一圈大一成半、疼三成；飞回来的剑会打碎路上的子弹。" },
    { id: "fs4", tier: 3, col: 1, req: ["fs2"],        cost: 110, icon: "bomb",      name: "落地生根", desc: "插在地上的剑，每 0.8 秒震一次身边 7 米（18 伤害）。" },
    { id: "fs5", tier: 3, col: 3, req: ["fs3"],        cost: 110, icon: "clash",     name: "合璧",     desc: "一次收剑有四把从同一个人身上过，就在他身上炸开（90 伤害）。" },
    { id: "fs6", tier: 3, col: 2, req: ["fs2", "fs3"], cost: 145, icon: "flyswords", name: "压阵一剑", desc: "最后那把剑射中时炸开 9 米（80 伤害）。" },
  ],
  pistols: [
    { id: "ps1", tier: 1, col: 2, req: [],             cost: 45,  icon: "pistols", name: "加长弹匣", desc: "一匣多两发，变成八发；换弹也快一成。" },
    { id: "ps2", tier: 2, col: 1, req: ["ps1"],        cost: 75,  icon: "wave",    name: "穿星弹",   desc: "每一发都能打穿，站成一排的都挨。" },
    { id: "ps3", tier: 2, col: 3, req: ["ps1"],        cost: 75,  icon: "clash",   name: "霰弹膛",   desc: "右键轰退的范围大一成半，伤害多三成。" },
    { id: "ps4", tier: 3, col: 1, req: ["ps2"],        cost: 110, icon: "bomb",    name: "爆星",     desc: "每匣最后一发打中时炸开 9 米（70 伤害）。" },
    { id: "ps5", tier: 3, col: 3, req: ["ps3"],        cost: 110, icon: "parry",   name: "稳手",     desc: "换弹时金色那一段宽一倍，更容易掐准。" },
    { id: "ps6", tier: 3, col: 2, req: ["ps2", "ps3"], cost: 145, icon: "pistols", name: "双星齐鸣", desc: "掐准的那一匣，每一发都是两枪一起打。" },
  ],
  bulwark: [
    { id: "bw1", tier: 1, col: 2, req: [],             cost: 45,  icon: "bulwark", name: "宽盾",   desc: "顶、掀、砸都够得更远，范围大 10%。" },
    { id: "bw2", tier: 2, col: 1, req: ["bw1"],        cost: 75,  icon: "bomb",    name: "盾缘裂地", desc: "下砸在落点炸开 8 米（85 伤害）。" },
    { id: "bw3", tier: 2, col: 3, req: ["bw1"],        cost: 75,  icon: "parry",   name: "还山",   desc: "顿盾看破以后 4 秒内，下一次冲撞不花防御值。" },
    { id: "bw4", tier: 3, col: 1, req: ["bw2"],        cost: 110, icon: "wave",    name: "余震",   desc: "下砸往前裂出一道地缝，缝上的人都挨一下（70 伤害）。" },
    { id: "bw5", tier: 3, col: 3, req: ["bw3"],        cost: 110, icon: "heavy",   name: "借山",   desc: "冲撞伤害提高六成。" },
    { id: "bw6", tier: 3, col: 2, req: ["bw2", "bw3"], cost: 145, icon: "bulwark", name: "崩岳",   desc: "冲撞到头时震开 10 米（130 伤害）。" },
  ],
  swordshield: [
    { id: "ss1", tier: 1, col: 2, req: [],             cost: 45,  icon: "swordshield", name: "快盾",     desc: "盾击恢复快三成。" },
    { id: "ss2", tier: 2, col: 1, req: ["ss1"],        cost: 75,  icon: "wave",        name: "玉锋",     desc: "每一下刺都送出一道穿透剑气（26 伤害）。" },
    { id: "ss3", tier: 2, col: 3, req: ["ss1"],        cost: 75,  icon: "clash",       name: "还盾",     desc: "成功看破时震开身边的人（60 伤害），回复 +10 能量。" },
    { id: "ss4", tier: 3, col: 1, req: ["ss2"],        cost: 110, icon: "bomb",        name: "裂风拍",   desc: "盾缘横拍在身前炸开 8 米（80 伤害）。" },
    { id: "ss5", tier: 3, col: 3, req: ["ss3"],        cost: 110, icon: "parry",       name: "盾后有锋", desc: "举着盾刺，伤害不再打折。" },
    { id: "ss6", tier: 3, col: 2, req: ["ss2", "ss3"], cost: 145, icon: "swordshield", name: "千重玉阙", desc: "盾缘横拍时甩出三面玉盾，一路撞过去（各 60 伤害）。" },
  ],
  greatsword: [
    { id: "gs1", tier: 1, col: 2, req: [],             cost: 45,  icon: "heavy",      name: "沉肩起势", desc: "蓄力快 18%，更早到三级。" },
    { id: "gs2", tier: 2, col: 1, req: ["gs1"],        cost: 75,  icon: "wave",       name: "断浪剑气", desc: "竖劈向前劈出一道穿透剑气（70 伤害）。" },
    { id: "gs3", tier: 2, col: 3, req: ["gs1"],        cost: 75,  icon: "clash",      name: "铁肩",     desc: "肩撞恢复快四分之一，撞到人回复 +6 能量。" },
    { id: "gs4", tier: 3, col: 1, req: ["gs2"],        cost: 110, icon: "bomb",       name: "裂地",     desc: "二级以上的竖劈在落点炸开 9 米（95 伤害）。" },
    { id: "gs5", tier: 3, col: 3, req: ["gs3"],        cost: 110, icon: "parry",      name: "不动如山", desc: "成功看破后 3 秒内，下一次蓄力直接从二级开始。" },
    { id: "gs6", tier: 3, col: 2, req: ["gs2", "gs3"], cost: 145, icon: "greatsword", name: "江断两岸", desc: "三级竖劈的两侧再各落下一剑（各 120 伤害 + 击飞）。" },
  ],
  chainsaw: [
    { id: "w1", tier: 1, col: 2, req: [],           cost: 45,  icon: "heavy",     name: "加大油箱",   desc: "油箱容量 +25%，空转掉油慢两成。" },
    { id: "w2", tier: 2, col: 1, req: ["w1"],       cost: 75,  icon: "rapid",     name: "锯屑飞溅",   desc: "锯中敌人时，每 6 下甩出 2 枚火花弹（各 38 伤害）。" },
    { id: "w3", tier: 2, col: 3, req: ["w1"],       cost: 75,  icon: "heart",     name: "嗜油",       desc: "击杀多补 12 油，并回复 +4 生命。" },
    { id: "w4", tier: 3, col: 1, req: ["w2"],       cost: 110, icon: "nova",      name: "过热",       desc: "锯到最热时，每 1.2 秒爆开一圈热浪（55 伤害）。" },
    { id: "w5", tier: 3, col: 3, req: ["w3"],       cost: 110, icon: "parry",     name: "反冲点火",   desc: "看破一次多补 30 油，链锯直接升到最热。" },
    { id: "w6", tier: 3, col: 2, req: ["w2", "w3"], cost: 145, icon: "chainsaw",  name: "链锯风暴",   desc: "连续锯中 2 秒，放出一圈 6 枚链齿（各 48 伤害）。" },
  ],
};

// 从上一张卡的底边拐到下一张卡的顶边，只走两排之间的空。学会了的最后画，压在没学的上面
function drawLinks(tree, links) {
  if (!tree.offsetParent) return; // 商店关掉了
  const card = id => tree.querySelector(`[data-mt-node="${id}"]`);
  const lines = links.map(({ from, to, lit }) => {
    const a = card(from), b = card(to), row = a.offsetParent, below = b.offsetParent;
    const x1 = row.offsetLeft + a.offsetLeft + a.offsetWidth / 2, y1 = row.offsetTop + a.offsetTop + a.offsetHeight, x2 = below.offsetLeft + b.offsetLeft + b.offsetWidth / 2, y2 = below.offsetTop + b.offsetTop;
    return { lit, d: `M${x1} ${y1}V${(y1 + y2) / 2}H${x2}V${y2}` };
  }).sort((a, b) => a.lit - b.lit);
  const svg = tree.querySelector(".sbmt-lines");
  svg.setAttribute("viewBox", `0 0 ${tree.offsetWidth} ${tree.offsetHeight}`);
  svg.innerHTML = lines.map(({ d, lit }) => `<path d="${d}" fill="none" stroke="${lit ? "#5ef2c2" : "rgba(148,163,184,0.4)"}" stroke-width="2"/>`).join("");
}

export class WeaponMoveTree {
  constructor(adventure) {
    this.adv = adventure;
    this.game = adventure.game;
    this.selectedWeapon = "katana";
    this._dodgeBuff = false;
    this._sawHits = 0;
    this._last = {};
    this._bindCombatHooks();
    window.__STARBLADE_MOVETREE__ = this;
  }

  _store() {
    const s = this.adv.save;
    if (!s.moveTree || typeof s.moveTree !== "object") s.moveTree = {};
    return s.moveTree;
  }

  getUnlocked(weaponId) {
    return this._store()[weaponId] || [];
  }

  has(weaponId, nodeId) {
    return this.getUnlocked(weaponId).includes(nodeId);
  }

  canUnlock(weaponId, nodeId) {
    const tree = WEAPON_TREES[weaponId];
    const node = tree?.find(n => n.id === nodeId);
    if (!node) return false;
    const owned = this.getUnlocked(weaponId);
    if (owned.includes(nodeId)) return false;
    if (!node.req.every(r => owned.includes(r))) return false;
    return (this.game.meta?.data?.shards ?? 0) >= node.cost;
  }

  unlock(weaponId, nodeId) {
    const tree = WEAPON_TREES[weaponId];
    const node = tree?.find(n => n.id === nodeId);
    if (!node || !this.canUnlock(weaponId, nodeId)) return false;
    const owned = this.getUnlocked(weaponId);
    if (!this.adv.buy(node.cost, save => { save.moveTree = { ...save.moveTree, [weaponId]: [...owned, nodeId] }; })) return false;
    this.applyPassives();
    this.game.audio?.playSynergy?.();
    this.game.vfx?.addRing?.(this.game.player.x, this.game.player.y, 150, "#ffd166", 7, 0.42);
    const wName = WEAPONS.find(w => w.id === weaponId)?.name || weaponId;
    this.game.ui?.showToast?.(`解锁招式：${wName} · ${node.name}`, node.desc, "#ffd166");
    return true;
  }

  applyPassives() {
    const p = this.game?.player;
    if (!p) return;
    // 弓、锚、锤、锯自己的数值由兵器读取；没学招时都是原值
    const pick = (weapon, node, learned, plain) => (this.has(weapon, node) ? learned : plain);
    p.moveMods = {
      bowDraw: pick("bow", "b1", 1.18, 1), bowSpeed: pick("bow", "b1", 1.12, 1), bowWindow: pick("bow", "b5", 0.14, 0), bowGuard: pick("bow", "b5", 0.35, 0),
      chainLength: pick("anchor", "an1", 1.1, 1), chainCharge: pick("anchor", "an3", 1.3, 1), chainExtra: pick("anchor", "an3", 0.4, 0),
      whipLong: pick("whipsword", "wb1", 1.1, 1), whipScale: pick("whipsword", "wb2", 26, 0), whipHold: pick("whipsword", "wb3", 1.5, 0), whipTie: pick("whipsword", "wb3", 1.2, 1), whipRing: pick("whipsword", "wb4", 45, 0), whipLeap: pick("whipsword", "wb5", 70, 0), whipRoar: pick("whipsword", "wb6", 1, 0),
      swordMore: pick("flyswords", "fs1", 1, 0), swordBack: pick("flyswords", "fs2", 1.4, 1), swordRing: pick("flyswords", "fs3", 1.3, 1), swordWide: pick("flyswords", "fs3", 1.15, 1), swordClear: pick("flyswords", "fs3", 1, 0), swordRoot: pick("flyswords", "fs4", 18, 0), swordJoin: pick("flyswords", "fs5", 90, 0), swordLast: pick("flyswords", "fs6", 80, 0),
      gunMag: pick("pistols", "ps1", 2, 0), gunPierce: pick("pistols", "ps2", 1, 0), gunBlast: pick("pistols", "ps3", 1.15, 1), gunHurt: pick("pistols", "ps3", 1.3, 1), gunBurst: pick("pistols", "ps4", 70, 0), gunSweet: pick("pistols", "ps5", 0.2, 0), gunTwin: pick("pistols", "ps6", 0.7, 0),
      wallReach: pick("bulwark", "bw1", 1.1, 1), chargeDamage: pick("bulwark", "bw5", 1.6, 1), chargeBlast: pick("bulwark", "bw6", 130, 0),
      bashCool: pick("swordshield", "ss1", 0.7, 1), shieldStab: pick("swordshield", "ss5", 1, 0),
      heaveSpeed: pick("greatsword", "gs1", 1.18, 1), ramCool: pick("greatsword", "gs3", 0.75, 1), ramEnergy: pick("greatsword", "gs3", 6, 0),
      hammerWave: pick("hammer", "h1", 1.12, 1), hammerWhiff: pick("hammer", "h3", 0.5, 1),
      sawTank: pick("chainsaw", "w1", 1.25, 1), sawIdle: pick("chainsaw", "w1", 0.8, 1), sawKill: pick("chainsaw", "w3", 12, 0), sawParry: pick("chainsaw", "w5", 30, 0),
    };
    // Apply permanent move-tree passives without double-stacking across calls!
    if (this.has("chakram", "c1") && !p._mtChakramSpd) {
      p._mtChakramSpd = true;
      p.speedMult = (p.speedMult || 1) * 1.06;
    }
    if (this.has("daggers", "d1") && !p._mtDaggerCrit) {
      p._mtDaggerCrit = true;
      p.critChance = (p.critChance || 0.14) + 0.1;
    }
  }

  // 招式自己的冷却。重新开局时间会归零，所以「比上次还早」也算冷却好了
  _every(name, seconds) {
    const now = this.game.time, last = this._last[name];
    if (last !== undefined && now >= last && now - last < seconds) return false;
    this._last = { ...this._last, [name]: now };
    return true;
  }

  // 招式追加的伤害：走正常受伤流程，打死了会正常倒下；锁住是为了不让它再触发自己
  _extraHit(e, dmg) {
    if (this._extraLock || !e || e.hp <= 0) return;
    this._extraLock = true;
    try { this.game.damageEnemy(e, Math.max(1, Math.round(dmg)), false, 0, 0, false); } finally { this._extraLock = false; }
  }

  _fireBolt(x, y, angle, spd, dmg, color, r = 13, pierce = false, far = BOLT_REACH) {
    this.game.bullets.push({
      x, y, vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd,
      r, dmg: Math.round(dmg * this.game.player.dmgMult), color,
      friendly: true, isCounter: true, life: far / spd, ...(pierce ? { pierce: true, hitSet: new Set() } : {}),
    });
  }

  _aoeBlast(x, y, rad, dmg, color, clearBullets = false, stun = 0, knock = 320) {
    const g = this.game;
    g.vfx?.addRing?.(x, y, rad, color, 7, 0.34);
    if (clearBullets) {
      for (const b of g.bullets) if (!b.friendly && Math.hypot(b.x - x, b.y - y) <= rad) b.life = 0;
    }
    for (const e of g.enemies.slice()) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - x, e.y - y) <= rad + e.r) {
        const a = Math.atan2(e.y - y, e.x - x);
        if (stun > 0 && !e.isBoss) e.stunTimer = Math.max(e.stunTimer || 0, stun);
        g.damageEnemy(e, Math.round(dmg * g.player.dmgMult), true, Math.cos(a) * knock, Math.sin(a) * knock, false);
      }
    }
  }

  _bindCombatHooks() {
    const g = this.game;
    g.events.on("start", () => { if (g.sandbox) this.applyPassives(); }); // 靶场里练的招和城里一样

    g.events.on("before:slash", d => {
      if (!this.adv.active && !g.sandbox) return;
      const wid = d?.weapon?.id, att = d?.attack, p = d?.player;
      if (!wid || !att) return;
      // Tier 1 Range & Damage Passives
      if (wid === "katana" && this.has("katana", "k1")) { att.rangeMult *= 1.08; p.energy = Math.min(100, (p.energy || 0) + 4); }
      if (wid === "scythe" && this.has("scythe", "s1")) att.rangeMult *= 1.08;
      if (wid === "scythe" && this.has("scythe", "s3") && p.hp / p.maxHp < 0.65) att.damageMult *= 1.3;
      if (wid === "lance" && this.has("lance", "l1")) { att.rangeMult *= 1.08; p.energy = Math.min(100, (p.energy || 0) + 5); }
      if (wid === "chakram" && this.has("chakram", "c1")) att.rangeMult *= 1.08;
      if (wid === "gauntlets" && this.has("gauntlets", "g1")) { att.rangeMult *= 1.08; att.damageMult *= 1.15; }
      if (wid === "hammer" && this.has("hammer", "h1")) p.energy = Math.min(100, (p.energy || 0) + 5);
      // Branch & Finisher Bonuses
      if (wid === "katana" && this.has("katana", "k3") && this._dodgeBuff) {
        this._dodgeBuff = false; att.forceCrit = true; att.damageMult *= 1.35;
      }
      if (wid === "daggers" && this.has("daggers", "d4") && att.isHeavy) { att.forceCrit = true; att.damageMult *= 1.4; }
      if (wid === "swordshield" && this.has("swordshield", "ss2") && !att.isHeavy) this._fireBolt(p.x + Math.cos(att.aim) * 44, p.y + Math.sin(att.aim) * 44, att.aim, 820, 26, "#5fe0b4", 12, true);
      if (wid === "lance" && this.has("lance", "l4") && att.isHeavy) { att.forceCrit = true; att.damageMult *= 1.35; }
    });

    g.events.on("slash", d => {
      if (!this.adv.active && !g.sandbox) return;
      const wid = d?.weapon?.id, att = d?.attack, p = d?.player;
      if (!wid || !att?.isHeavy) return;
      const aim = att.aim || 0;
      const fx = p.x + Math.cos(aim) * 44, fy = p.y + Math.sin(aim) * 44;

      if (wid === "katana") {
        if (this.has("katana", "k2")) this._fireBolt(fx, fy, aim, 760, 52, "#38f2ff", 16);
        if (this.has("katana", "k6")) this._aoeBlast(p.x, p.y, 130, 95, "#ffd166", true, 0, 340);
      } else if (wid === "daggers") {
        if (this.has("daggers", "d2")) {
          this._fireBolt(fx, fy, aim - 0.14, 820, 36, "#c084fc", 11);
          this._fireBolt(fx, fy, aim + 0.14, 820, 36, "#c084fc", 11);
        }
        if (this.has("daggers", "d6")) {
          for (let i = 0; i < 6; i++) this._fireBolt(p.x, p.y, aim + i * (TAU / 6), 720, 42, "#ff5fa2", 11);
        }
      } else if (wid === "scythe") {
        if (this.has("scythe", "s2")) {
          for (const e of g.enemies.slice()) {
            if (e.hp > 0 && !e.isBoss && Math.hypot(e.x - p.x, e.y - p.y) < 150) {
              const a = Math.atan2(p.y - e.y, p.x - e.x);
              e.vx += Math.cos(a) * 320; e.vy += Math.sin(a) * 320;
              g.damageEnemy(e, Math.round(45 * p.dmgMult), false, 0, 0, false);
            }
          }
        }
        if (this.has("scythe", "s6")) this._aoeBlast(p.x, p.y, 130, 110, "#ff3b6b", false, 0, 460);
      } else if (wid === "lance") {
        if (this.has("lance", "l3")) {
          for (const e of g.enemies) {
            if (e.hp > 0 && !e.isBoss && Math.hypot(e.x - fx, e.y - fy) < 120) {
              e.vx += Math.cos(aim) * 480; e.vy += Math.sin(aim) * 480;
            }
          }
        }
        if (this.has("lance", "l6")) this._aoeBlast(p.x + Math.cos(aim) * 130, p.y + Math.sin(aim) * 130, 90, 125, "#38f2ff", false, 1.4, 380);
      } else if (wid === "chakram") {
        if (this.has("chakram", "c2")) {
          this._fireBolt(fx, fy, aim - 0.38, 760, 40, "#5ef2c2", 13);
          this._fireBolt(fx, fy, aim + 0.38, 760, 40, "#5ef2c2", 13);
        }
        if (this.has("chakram", "c6")) this._aoeBlast(fx, fy, 100, 105, "#5ef2c2", true, 0, 320);
      } else if (wid === "gauntlets") {
        if (this.has("gauntlets", "g2")) this._fireBolt(fx, fy, aim, 700, 62, "#ff7a2e", 18);
        if (this.has("gauntlets", "g4")) this._aoeBlast(fx, fy, 110, 58, "#ff7a2e", false, 1.2, 360);
        if (this.has("gauntlets", "g6")) this._aoeBlast(fx, fy, 115, 130, "#ffd166", false, 0, 600);
      } else if (wid === "anchor") {
        if (this.has("anchor", "an2")) this._fireBolt(fx, fy, aim, 680, 40, "#7dd3fc", 16);
        if (this.has("anchor", "an4")) this._aoeBlast(p.x + Math.cos(aim) * 100, p.y + Math.sin(aim) * 100, 90, 64, "#38f2ff", true, 0.4, 340);
        if (this.has("anchor", "an6")) this._aoeBlast(p.x, p.y, 155, 86, "#bae6fd", false, 0, 320);
      } else if (wid === "bulwark") {
        if (this.has("bulwark", "bw2")) this._aoeBlast(p.x + Math.cos(aim) * 70, p.y + Math.sin(aim) * 70, 80, 85, "#8ea6ff", false, 0.4, 460);
        if (this.has("bulwark", "bw4")) groundRift(g, aim, { from: 56, length: 150, damage: 70 * p.dmgMult });
      } else if (wid === "swordshield") {
        if (this.has("swordshield", "ss4") && att.isHeavy) this._aoeBlast(p.x + Math.cos(aim) * 70, p.y + Math.sin(aim) * 70, 80, 80, "#5fe0b4", false, 0.3, 420);
        if (this.has("swordshield", "ss6") && att.isHeavy) for (const off of [-0.32, 0, 0.32]) this._fireBolt(fx, fy, aim + off, 640, 60, "#dcfff2", 20, true);
      } else if (wid === "greatsword") {
        const level = att.heave || 0, spot = { x: p.x + Math.cos(aim) * 110, y: p.y + Math.sin(aim) * 110 };
        if (this.has("greatsword", "gs2")) this._fireBolt(fx, fy, aim, 780, 70, "#e2c275", 18, true);
        if (this.has("greatsword", "gs4") && level >= 2) this._aoeBlast(spot.x, spot.y, 90, 95, "#e2c275", false, 0.6, 400);
        if (this.has("greatsword", "gs6") && level >= 3) for (const off of [-0.55, 0.55]) { const x = p.x + Math.cos(aim + off) * 125, y = p.y + Math.sin(aim + off) * 125; this._aoeBlast(x, y, 75, 120, "#fff1c9", false, 0, 620); g.vfx?.addBeam?.(x, y - 280, x, y, "#fff1c9", 20, 0.2); }
      } else if (wid === "hammer") {
        const ahead = { x: p.x + Math.cos(aim) * 90, y: p.y + Math.sin(aim) * 90 };
        if (this.has("hammer", "h2")) this._fireBolt(fx, fy, aim, 700, 70, "#ff6b35", 18);
        if (this.has("hammer", "h4")) this._aoeBlast(p.x + Math.cos(aim) * 68, p.y + Math.sin(aim) * 68, 92, 70, "#ff6b35", false, 0.8, 420);
        if (this.has("hammer", "h6")) { this._aoeBlast(ahead.x, ahead.y, 75, 140, "#ffd166", false, 0, 720); g.vfx?.addBeam?.(ahead.x, ahead.y - 300, ahead.x, ahead.y, "#ffd166", 26, 0.22); }
      }
    });

    // 弓不走普通出刀，招式接在它自己的射箭和命中上
    g.events.on("bow:perfect", ({ player: p, shot } = {}) => {
      if ((!this.adv.active && !g.sandbox) || !p) return;
      const aim = shot?.angle ?? p.aimAngle ?? 0, x = p.x + Math.cos(aim) * 30, y = p.y + Math.sin(aim) * 30, far = sightReach(g, x, y, aim, BOW_REACH);
      if (this.has("bow", "b2")) this._fireBolt(x, y, aim + 0.09, 980, 56, "#bae6fd", 11, true, far);
      if (this.has("bow", "b6")) for (const off of [-0.26, 0, 0.26]) this._fireBolt(x, y, aim + off, 860, 44, "#38f2ff", 10, false, far);
    });
    g.events.on("bow:arrow_hit", ({ arrow, enemy: e, first } = {}) => {
      if ((!this.adv.active && !g.sandbox) || !e) return;
      if (this.has("bow", "b3")) g.player.speedBoostTimer = Math.max(g.player.speedBoostTimer || 0, 1.2);
      if (this.has("bow", "b4") && arrow?.bowPerfect && first) this._aoeBlast(e.x, e.y, 90, 48, "#7dd3fc", false, 0, 180);
    });

    // 链锯也不走普通出刀，按每次锯中来算
    g.events.on("chainsaw:tick", ({ player: p, mult = 1, hits = 0 } = {}) => {
      if ((!this.adv.active && !g.sandbox) || !p || !hits) return;
      const aim = p.aimAngle || 0, count = ++this._sawHits;
      if (this.has("chainsaw", "w2") && count % 6 === 0) for (const off of [-0.32, 0.32]) this._fireBolt(p.x + Math.cos(aim) * 60, p.y + Math.sin(aim) * 60, aim + off, 760, 38, "#ff9f1c", 10);
      if (this.has("chainsaw", "w4") && mult >= SAW_HOT && this._every("w4", 1.2)) { this._aoeBlast(p.x, p.y, 120, 55, "#ff6b35", false, 0, 160); }
      if (this.has("chainsaw", "w6") && count % SAW_STORM_HITS === 0) for (let i = 0; i < 6; i++) this._fireBolt(p.x, p.y, aim + i * (TAU / 6), 700, 48, "#ffd166", 12);
    });

    g.events.on("hit", d => {
      if ((!this.adv.active && !g.sandbox) || !d?.enemy || d.enemy.hp <= 0) return;
      if (this._extraLock || d.cause?.relic) return; // 残月刀鞘补的那刀不带招式效果
      const wid = g.weapon?.id, e = d.enemy, p = g.player;
      if (wid === "anchor" && this._anchorParryChill) {
        this._anchorParryChill = false;
        if (e.isBoss) e.chillTimer = Math.max(e.chillTimer || 0, 2.4); else { e.stunTimer = Math.max(e.stunTimer || 0, 1.4); g.events.emit("enemy:frost", { enemy: e, amount: 100 }); }
      }
      if (wid === "katana" && this.has("katana", "k4")) {
        const chilled = (e.chillTimer || 0) > 0;
        e.chillTimer = Math.max(e.chillTimer || 0, 2.2);
        if (chilled) this._extraHit(e, d.damage * 0.22);
      }
      if (wid === "scythe" && this.has("scythe", "s4") && this._every("s4", 0.25)) {
        g.vfx?.addRing?.(e.x, e.y, 60, "#ff3b6b", 5, 0.26);
        for (const o of g.enemies.slice()) if (o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) <= 60 + o.r) this._extraHit(o, 36 * p.dmgMult);
      }
      if (wid === "scythe" && this.has("scythe", "s3") && p.hp / p.maxHp < 0.65) {
        p.hp = Math.min(p.maxHp, p.hp + 3);
      }
      if (wid === "lance" && this.has("lance", "l2") && !this._arcLock) {
        this._arcLock = true;
        let jumps = 0;
        for (const o of g.enemies.slice()) {
          if (o !== e && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) < 120 && jumps < 2) {
            jumps++;
            g.vfx?.addBeam?.(e.x, e.y, o.x, o.y, "#38f2ff", 5, 0.2);
            g.damageEnemy(o, Math.round(44 * p.dmgMult), false, 0, 0, false);
          }
        }
        this._arcLock = false;
      }
      if (wid === "chakram" && this.has("chakram", "c4")) {
        e.chillTimer = Math.max(e.chillTimer || 0, 2.4);
        if (g.time - (e._prismAt ?? -9) >= 0.5) { e._prismAt = g.time; this._extraHit(e, 32 * p.dmgMult); }
      }
    });

    g.events.on("kill", d => {
      if (!this.adv.active && !g.sandbox) return;
      const wid = g.weapon?.id, p = g.player, e = d?.enemy;
      if (wid === "daggers" && this.has("daggers", "d3")) {
        p.stamina = Math.min(p.maxDashes, p.stamina + 1);
        p.hp = Math.min(p.maxHp, p.hp + 6);
      }
      if (wid === "scythe" && this.has("scythe", "s1")) {
        p.hp = Math.min(p.maxHp, p.hp + 5);
      }
      if (wid === "chainsaw" && this.has("chainsaw", "w3")) p.hp = Math.min(p.maxHp, p.hp + 4);
      if (wid === "gauntlets" && this.has("gauntlets", "g5") && e && !this._novaLock) {
        this._novaLock = true;
        this._aoeBlast(e.x, e.y, 90, 54, "#ffd166", false, 0, 260);
        this._novaLock = false;
      }
    });

    g.events.on("parry", () => {
      if (!this.adv.active && !g.sandbox) return;
      const wid = g.weapon?.id, p = g.player;
      if (wid === "bulwark" && this.has("bulwark", "bw3") && p.wall) p.wall.freeUntil = g.time + 4;
      if (wid === "swordshield" && this.has("swordshield", "ss3")) {
        p.energy = Math.min(100, p.energy + 10);
        this._aoeBlast(p.x, p.y, 115, 60, "#5fe0b4", false, 0.4, 460);
      }
      if (wid === "greatsword" && this.has("greatsword", "gs5") && p.heave) p.heave.steady = g.time + 3;
      if (wid === "katana" && this.has("katana", "k5")) {
        let n = 0;
        for (const e of g.enemies.slice()) {
          if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 240 && n < 3) {
            n++;
            g.vfx?.addBeam?.(p.x, p.y, e.x, e.y, "#ffd166", 7, 0.26);
            g.damageEnemy(e, Math.round(68 * p.dmgMult), true, 0, 0, false);
          }
        }
      }
      if (wid === "scythe" && this.has("scythe", "s5")) this._aoeBlast(p.x, p.y, 130, 95, "#ff3b6b", true, 0, 380);
      if (wid === "lance" && this.has("lance", "l5")) this._fireBolt(p.x, p.y, p.aimAngle || 0, 940, 105, "#38f2ff", 16);
      if (wid === "chakram" && this.has("chakram", "c5")) {
        for (let i = 0; i < 4; i++) this._fireBolt(p.x, p.y, i * (Math.PI * 0.5) + 0.4, 720, 52, "#5ef2c2", 13);
      }
      if (wid === "gauntlets" && this.has("gauntlets", "g3")) {
        p.hp = Math.min(p.maxHp, p.hp + 14);
        p.parryFrenzyTimer = Math.max(p.parryFrenzyTimer || 0, 3.0);
      }
      if (wid === "anchor" && this.has("anchor", "an5")) this._anchorParryChill = true;
      if (wid === "hammer" && this.has("hammer", "h5")) this._aoeBlast(p.x, p.y, 130, 90, "#ffd166", true, 0, 420);
      if (wid === "chainsaw" && this.has("chainsaw", "w5")) {
        const st = getChainsawState(p);
        st.grindTime = Math.max(st.grindTime, 2.6);
      }
    });

    g.events.on("dodge", () => {
      if (!this.adv.active && !g.sandbox) return;
      const wid = g.weapon?.id, p = g.player;
      if (wid === "katana" && this.has("katana", "k3")) this._dodgeBuff = true;
      if (wid === "daggers" && this.has("daggers", "d5")) this._aoeBlast(p.x, p.y, 100, 60, "#c084fc", false, 0, 260);
      if (wid === "chakram" && this.has("chakram", "c3")) {
        p.energy = Math.min(100, (p.energy || 0) + 14);
        p.slashCd = 0;
      }
    });
  }

  renderShopPanel(container, onRefresh) {
    const shards = this.game.meta?.data?.shards ?? 0;
    const supported = ownWeapons(this.game).filter(w => Array.isArray(WEAPON_TREES[w.id])); // 只列自己的兵器；最高难度才有两把
    if (!supported.some(w => w.id === this.selectedWeapon)) this.selectedWeapon = this.game.weapon.id;
    const wid = this.selectedWeapon;
    const tree = WEAPON_TREES[wid];
    const owned = this.getUnlocked(wid);
    const totalOwned = supported.reduce((s, w) => s + this.getUnlocked(w.id).length, 0);
    const totalNodes = supported.reduce((s, w) => s + WEAPON_TREES[w.id].length, 0);

    const pills = supported.map(w => {
      const cnt = this.getUnlocked(w.id).length;
      const active = w.id === wid;
      return `<button type="button" class="sbmt-wp${active ? " on" : ""}" data-mt-w="${w.id}" style="--wc:${w.color || "#38f2ff"}">
        <span>${w.name}</span><small>${cnt}/${WEAPON_TREES[w.id].length}</small>
      </button>`;
    }).join("");

    const card = node => {
      const has = owned.includes(node.id);
      const reqMet = node.req.every(r => owned.includes(r));
      const canBuy = !has && reqMet && shards >= node.cost;
      const cls = has ? "owned" : reqMet ? "ready" : "locked";
      const btnText = has ? "已永久解锁" : !reqMet ? "需前置招式" : `解锁 · ✦ ${node.cost}`;
      return `
        <div class="sbmt-node ${cls}" data-mt-node="${node.id}">
          <div class="sbmt-ntop">
            <span class="sbmt-nic">${iconSvg(node.icon)}</span>
            <span class="sbmt-nname">${node.name}</span>
            <span class="sbmt-tier">T${node.tier}</span>
          </div>
          <p>${node.desc}</p>
          <button type="button" class="sbmt-btn ${cls}" data-mt-unlock="${node.id}" ${canBuy ? "" : "disabled"}>${btnText}</button>
        </div>
      `;
    };

    const t1 = tree.filter(n => n.tier === 1);
    const t2 = tree.filter(n => n.tier === 2);
    const t3 = [tree.find(n => n.tier === 3 && n.col === 1), tree.find(n => n.tier === 3 && n.col === 2), tree.find(n => n.tier === 3 && n.col === 3)].filter(Boolean);

    container.innerHTML = `
      <div class="sbmt-wrap">
        <div class="sbmt-bar">
          <div class="sbmt-pills">${pills}</div>
          <span class="sbmt-total">学会 ${totalOwned} / ${totalNodes} 招</span>
        </div>
        <div class="sbmt-tree">
          <svg class="sbmt-lines" aria-hidden="true"></svg>
          <div class="sbmt-row r1">${t1.map(card).join("")}</div>
          <div class="sbmt-row r2">${t2.map(card).join("")}</div>
          <div class="sbmt-row r3">${t3.map(card).join("")}</div>
        </div>
      </div>
    `;

    const box = container.querySelector(".sbmt-tree"), links = [t1[0], ...t2].flatMap((from, row) => (row ? t3.slice(row - 1, row + 1) : t2).map(to => ({ from: from.id, to: to.id, lit: owned.includes(from.id) })));
    new ResizeObserver(() => drawLinks(box, links)).observe(box); // 卡片跟着字数和窗口变高变矮，线也跟着重画；这一页关掉，观察也就停了

    container.querySelectorAll("[data-mt-w]").forEach(b => {
      b.addEventListener("click", () => { this.selectedWeapon = b.dataset.mtW; onRefresh(); });
    });
    container.querySelectorAll("[data-mt-unlock]").forEach(b => {
      b.addEventListener("click", () => { if (this.unlock(wid, b.dataset.mtUnlock)) onRefresh(); });
    });
  }
}
