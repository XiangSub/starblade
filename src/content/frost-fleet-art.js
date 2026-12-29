// V0121–V0128 霜械舰队漫改向量精灵绘制（严格复用 field-art.js 的 paintUnit 硬朗描边+冷光折面画风）
import { paintUnit, dark, pearl, gold } from "./field-art.js";
import { walker } from "./foe-art.js";

function jellyModel(q) {
  const { plate, facet, neon, jewel, line, at, t, pulse, wind } = q;
  const bob = Math.sin(t * 3.6) * 4.2;
  at(0, -10 + bob, pulse * 0.05, () => {
    // 四条垂挂锯齿冰棱触手（蓄力垂落冰棱时转为金青警示光）
    const tentCol = wind ? gold : q.light;
    const xs = [-13, -5, 5, 13];
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i];
      const sway = Math.sin(t * 4.8 + i * 1.4) * 3.0;
      const len = (i === 1 || i === 2) ? 25 : 19;
      plate(`M${x - 3} 2L${x + 3} 2L${(x + sway).toFixed(1)} ${len}Z`, dark);
      facet(`M${x - 1.4} 3L${x + 1.4} 3L${(x + sway * 0.8).toFixed(1)} ${len - 3}Z`, pearl);
      neon(`M${x - 0.8} 6L${x + 0.8} 6L${(x + sway * 0.9).toFixed(1)} ${len}Z`, tentCol);
    }

    // 外层多面晶甲水母伞盖
    plate("M-22 3L-19 -11L-9 -21L0 -24L9 -21L19 -11L22 3L11 6L0 4L-11 6Z");
    facet("M-16 0L-13 -10L-6 -18L-1 -19L-5 -9L-10 1Z", pearl);
    facet("M3 -19L12 -13L17 -5L11 2L3 -7Z", q.mid);
    line("M-19 2L-10 -9L0 -22L10 -9L19 2", "#060819", 2.2);
    neon("M-19 2L-9 4L0 2L9 4L19 2L14 5L0 4L-14 5Z", wind ? gold : q.light);
    // 中央脉冲冰核与三枚机械感测眼
    plate("M-7 -10L0 -15L7 -10L5 -3L-5 -3Z", dark);
    jewel(0, -9, wind ? 4.2 : 3.2, wind ? gold : "#38f2ff");
    jewel(-8, -5, 1.8, q.light);
    jewel(8, -5, 1.8, q.light);
  });
}

function rhinoModel(q, e) {
  const { plate, facet, neon, jewel, line, at, t, pulse, wind } = q;
  const flipped = !!e?.bellyExposed || e?.state === "flipped";
  const charging = e?.state === "lunge";

  if (flipped) {
    // 撞墙翻倒露出腹部姿态：四脚朝天胡乱蹬踢 + 中央亮金/珊瑚红脆弱腹部反应核心暴露！
    const kick = Math.sin(t * 18) * 0.28;
    at(0, 2, Math.sin(t * 10) * 0.06, () => {
      // 翻倒的厚重冰甲背壳垫在下方
      plate("M-22 3L-16 14L0 17L16 14L22 3L15 0L-15 0Z", dark);
      facet("M-18 5L-12 12L12 12L18 5Z", q.mid);
      // 朝上暴露的柔软亮金/暖红腹部弱点（清晰可辨，绝不糊白）
      plate("M-16 2L-12 -10L0 -13L12 -10L16 2Z", "#ff7a45");
      facet("M-11 0L-7 -8L0 -10L7 -8L11 0Z", gold);
      line("M-11 -3L11 -3M-9 -7L9 -7", "#431407", 1.8);
      jewel(0, -5, 4.4 + pulse * 0.6, "#fff3b0");
      // 四条朝天胡乱挥蹬的装甲蹄腿
      for (const [lx, s] of [[-13, -1], [-5, 1], [6, -1], [14, 1]]) {
        at(lx, -9, kick * s, () => {
          plate("M-3 0L3 0L4 -10L-3 -10Z", dark);
          neon("M-2 -8L3 -8L3 -11L-2 -11Z", q.light);
        });
      }
      // 歪倒一旁的破冰犀角
      plate("M18 4L28 -2L23 9Z", pearl);
    });
    return;
  }

  // 正常/冲撞姿态：重甲低头冲锋的机械破冰犀兽，前端巨型多面冰晶破冰角 + 铲雪护肩
  const stride = charging ? Math.sin(t * 24) * 3.5 : Math.sin(t * 8) * 1.8;
  at(0, 0, charging ? 0.08 : 0, () => {
    // 粗壮机械四足（斜切装甲蹄，取代平坦白块）
    for (const [lx, off] of [[-13, 1], [6, -1]]) {
      const s = stride * off;
      plate(`M${lx - 4} 5L${lx + 4} 5L${(lx + 5 + s).toFixed(1)} 16L${(lx - 4 + s).toFixed(1)} 17Z`, "#1b2e46");
      plate(`M${(lx - 4 + s).toFixed(1)} 14L${(lx + 6 + s).toFixed(1)} 13L${(lx + 7 + s).toFixed(1)} 18L${(lx - 5 + s).toFixed(1)} 18Z`, dark);
      neon(`M${(lx - 2 + s).toFixed(1)} 12L${(lx + 4 + s).toFixed(1)} 11.5L${(lx + 4 + s).toFixed(1)} 13.5L${(lx - 2 + s).toFixed(1)} 14Z`, q.accent);
    }
    // 重型铲雪冰甲躯干与背部冻霜散热脊
    plate("M-22 7L-20 -9L-8 -16L10 -14L20 -4L18 8L-16 10Z", "#162c47");
    facet("M-17 -7L-7 -14L6 -12L2 -6L-13 -4Z", "#4c7ea3");
    facet("M-18 0L4 -3L16 2L14 7L-14 8Z", dark);
    line("M-14 -12L-10 6M0 -13L2 7M10 -10L11 6", "#060819", 2.2);
    neon("M-14 -10L-4 -13L7 -11L4 -8L-11 -7Z", wind || charging ? gold : "#38bdf8");
    // 前额双层重装破冰撞角（冲撞时泛刺眼寒青金光）
    plate("M14 -6L31 -14L25 -1L16 3Z", dark);
    facet("M16 -5L30 -13L24 -2Z", wind || charging ? gold : pearl);
    neon("M18 -4L31 -14L25 -2L17 0Z", wind || charging ? "#ffd166" : "#38f2ff");
    // 凶悍红眼目镜
    jewel(12, -5, wind || charging ? 3.2 : 2.4, "#ff4d6d");
  });
}

// 冷凝喷射兵：背上一只液氮罐，软管接到双手的喷枪；罐子打爆后只剩冒烟的底座
function sprayerModel(q, e) {
  const { plate, facet, neon, jewel, line, pulse, wind } = q, spraying = e?.state === "spray" || wind;
  if (e?.tankExploded) {
    plate("M-28 -2L-21 -9L-17 -3L-11 -8L-10 11L-27 12Z", dark); line("M-25 2L-14 8M-22 9L-13 0", "#7dd3fc", 1.6);
  } else {
    plate("M-32 -16L-25 -23L-15 -23L-9 -16V9L-15 15L-26 15L-32 9Z", "#0b2239");
    facet("M-29 -14L-24 -20L-16 -20L-12 -14V8L-17 12L-25 12L-29 8Z", "#134361");
    neon("M-27 -13L-23 -18L-21 7L-26 6Z", pulse > 0 ? "#7dd3fc" : "#38bdf8");
    line("M-32 -7H-9M-32 5H-9", dark, 3.2);
    line("M-31 -7H-10M-31 5H-10", gold, 1.6); jewel(-20, -26, 2.8, gold);
  }
  line("M-14 11Q-2 21 13 7", dark, 5.8);
  line("M-14 11Q-2 21 13 7", "#38bdf8", 2.4);
  walker(q, "visor", k => {
    k.plate("M-4 -6L8 -9L26 -10L32 -5V5L25 8L7 7L-4 4Z", "#253752"); k.facet("M3 -6L22 -8L14 -3Z", "#6899bd"); k.line("M10 -7V6M17 -8V6", dark, 2.2);
    k.neon("M26 -8L32 -4V4L26 6Z", spraying ? pearl : "#38f2ff"); if (spraying) k.jewel(34, 0, 4.6, "#38f2ff");
  });
}

// 霜镜狙击手：尖帽斗篷、一把比人还长的冰晶长枪，瞄准时枪口和镜片变红
function sniperModel(q, e) {
  const { plate, facet, at, pulse, wind } = q, aiming = e?.state === "snipe_aim" || wind, eye = aiming ? "#ff4d6d" : "#38f2ff";
  at(-7, -6, pulse * 0.08, () => { plate("M6 -8L-12 -5L-26 12L-19 12L-22 22L-9 16L-2 23L6 12Z", "#1b334d"); facet("M0 -4L-12 1L-19 10L-9 8L-3 14L2 4Z", "#396182"); });
  walker(q, "veil", k => {
    k.plate("M-16 -1L-8 -6L10 -7L36 -9L38 -4L12 -1L0 5L-14 7Z", "#1e304c");
    k.facet("M-4 -5L32 -8L34 -6L2 -2Z", "#679bbf");
    k.neon("M10 -5L34 -7.5L34 -5.5L10 -2.5Z", eye);
    k.line("M14 -7V-1M22 -7.5V-1.5M30 -8.5V-2.5", dark, 2.2);
    k.plate("M35 -10L40 -10L40 -3L35 -3Z", dark);
    k.plate("M2 -12L14 -13L14 -8L2 -7Z", dark); k.jewel(14, -10.5, aiming ? 3.4 : 2.4, eye);
    if (aiming) k.jewel(41, -6.5, 3.6 + pulse * 0.5, eye);
  });
}

function anglerModel(q, e) {
  const { plate, facet, neon, jewel, line, at, t, pulse, wind } = q;
  if (e?.disguised) {
    // 伪装态：本体藏于冰下，只露出完全像「星尘掉落」一样轻轻起伏的金青菱形星尘诱饵（影子不对劲是唯一破绽！）
    const bob = Math.sin(t * 4.5 + (e.x || 0) * 0.05) * 3.0;
    at(0, -3 + bob, 0, () => {
      plate("M0 -10L7 0L0 10L-7 0Z", "#f5c451");
      facet("M0 -7L4 0L0 6L-4 0Z", "#fff6d6");
      neon("M0 -10L7 0L0 10L-7 0Z", "#ffd166");
    });
    return;
  }

  // 现形张口伏击态：深海冰渊机械诱灯鱼——巨口利齿怒张 + 额前晃动的金光诱饵钓竿 + 锯齿背鳍摆尾！
  const chomp = e?.state === "lunge" || e?.state === "windup" || wind;
  const jaw = chomp ? 1.0 : 0.45 + Math.sin(t * 9) * 0.2;
  const wag = Math.sin(t * 11) * 0.22;

  at(0, 0, 0, () => {
    // 摆动尾鳍
    at(-16, 0, wag, () => {
      plate("M0 0L-15 -11L-11 0L-15 11Z", dark);
      neon("M-4 -3L-13 -9L-10 0L-13 9L-4 3Z", q.light);
    });
    // 冰甲鱼身与锯齿背鳍
    plate("M-18 -2L-10 -15L6 -16L18 -9L15 10L4 16L-12 13Z");
    facet("M-12 -10L4 -13L13 -7L4 -2L-10 -4Z", pearl);
    line("M-6 -14L-3 -20L1 -15M2 -15L6 -21L9 -13", "#38f2ff", 1.8);

    // 上下怒张利齿巨口（靠近现形张口时露出森白锯齿与猩红喉芯！）
    const jOff = jaw * 8;
    plate(`M4 -12L24 ${(-6 - jOff * 0.6).toFixed(1)}L20 -2L4 -4Z`, dark);
    plate(`M4 12L23 ${(6 + jOff * 0.6).toFixed(1)}L19 2L4 4Z`, dark);
    // 猩红巨口内腔
    plate(`M6 -4L21 ${(-3 - jOff * 0.4).toFixed(1)}L16 0L21 ${(3 + jOff * 0.4).toFixed(1)}L6 4Z`, "#b91c1c");
    // 两排尖锐森白冰牙
    facet(`M10 -5L13 -1L16 -5L19 -1L22 ${(-4 - jOff * 0.3).toFixed(1)}L19 -6L13 -6Z`, "#ffffff");
    facet(`M10 5L13 1L16 5L19 1L22 ${(4 + jOff * 0.3).toFixed(1)}L19 6L13 6Z`, "#ffffff");

    // 额头悬吊的星尘诱饵钓竿（硬朗黑墨套管 + 亮青内芯）
    line("M4 -14L14 -24L26 -17", dark, 4.2);
    line("M4 -14L14 -24L26 -17", "#7dd3fc", 1.8);
    jewel(27, -16, 4.2 + pulse * 0.7, "#ffd166");
    // 幽冷深海巨眼
    jewel(7, -8, 2.8, chomp ? "#ff4d6d" : "#38f2ff");
  });
}

function hermitModel(q, e) {
  const { plate, facet, neon, jewel, line, at, t, pulse, wind } = q;
  const hasShell = e?.hasShell !== false;
  const scuttle = Math.sin(t * (hasShell ? 10 : 22)) * 3.0;

  at(0, 0, 0, () => {
    // 六条横行机械蟹足（中灰蓝甲面+粗墨外框，告别暗地板隐身！）
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const lx = -6 + i * 6;
        const kick = Math.sin(t * (hasShell ? 10 : 22) + i * 1.3 + side) * 2.5;
        line(`M${lx} ${side * 8}L${lx + 3} ${side * 16}L${(lx - 2 + kick).toFixed(1)} ${side * 20}`, dark, 5.2);
        line(`M${lx} ${side * 8}L${lx + 3} ${side * 16}L${(lx - 2 + kick).toFixed(1)} ${side * 20}`, hasShell ? "#4a7396" : "#ff9b71", 2.2);
      }
    }

    if (hasShell) {
      // 有壳态：厚重多面螺旋冰晶巨壳 + 前方高耸防弹冰盾棱面（正面免疫！）
      plate("M-24 2L-20 -13L-5 -20L12 -15L20 -2L14 14L-8 17L-21 11Z", "#1b3652");
      facet("M-18 -10L-5 -18L9 -13L2 -5L-14 -4Z", "#4c80a8");
      facet("M-16 4L-6 -1L10 2L5 13L-10 14Z", "#112438");
      line("M-19 -4L6 -13M-15 5L12 -2M-8 14L9 8", dark, 2.6);
      // 前方加厚亮青冰盾弧（清晰传达「正面免疫」！）
      plate("M11 -16L24 -10L26 0L24 10L11 16L16 0Z", "#223c59");
      neon("M15 -14L24 -9L25 0L24 9L15 14L19 0Z", wind ? gold : "#38f2ff");
    } else {
      // 无壳态：柔软裸露的珊瑚粉橘色卷曲腹部（惊慌奔跑去抢别人的壳！）
      plate("M-22 1L-16 -9L-4 -11L10 -8L13 0L10 8L-4 11L-16 9Z", "#ff7a59");
      facet("M-14 -6L-3 -8L7 -5L5 2L-10 4Z", "#ffd1b3");
      line("M-12 -8L-12 8M-4 -9L-4 9M4 -7L4 7", "#7c2d12", 1.8);
    }

    // 双蟹钳与两颗高耸眼柄
    const pinch = (wind ? 5 : 2) + scuttle * 0.4;
    plate(`M10 -12L24 ${(-15 - pinch * 0.4).toFixed(1)}L28 -8L17 -5Z`, hasShell ? "#305170" : "#d94e34");
    plate(`M10 12L24 ${(15 + pinch * 0.4).toFixed(1)}L28 8L17 5Z`, hasShell ? "#305170" : "#d94e34");
    jewel(14, -5, 2.3, hasShell ? "#ffd166" : "#ffffff");
    jewel(14, 5, 2.3, hasShell ? "#ffd166" : "#ffffff");
  });
}

// 雪暴幽灵：没有腿，一件破斗篷拖着雪尾；平时只有眼睛发蓝，出手时伸出两把冰爪
function wraithModel(q, e) {
  const { plate, facet, neon, jewel, line, at, t, wind } = q, striking = !!e?.materialized || e?.state === "lunge" || wind, sway = Math.sin(t * 9 + (e?.x || 0) * 0.04) * 3;
  at(0, -2, 0, () => {
    plate(`M-3 -14L-17 -5L-31 ${(4 + sway).toFixed(1)}L-22 6L-36 ${(17 - sway).toFixed(1)}L-17 14L-20 ${(25 + sway).toFixed(1)}L-5 15L4 22L8 9L13 -5L7 -13Z`, "#1a2d47");
    facet(`M-5 -9L-16 -1L-24 ${(5 + sway * 0.6).toFixed(1)}L-14 6L-16 ${(16 + sway * 0.6).toFixed(1)}L-5 8L3 13L6 0Z`, "#0c182c");
    line("M-15 -3L-28 5M-12 6L-29 15M-6 11L-15 21", "#7dd3fc", 1.6);
    if (striking) for (const s of [-1, 1]) at(8, s * 5, s * 0.35, () => { plate("M-2 -3L12 -7L30 -4L17 0L30 5L12 5L-2 3Z", dark); neon("M8 -3L29 -4L15 -1ZM8 2L29 4L14 4Z", s < 0 ? "#38f2ff" : gold); });
    plate("M-13 -8L-14 -21L-21 -29L2 -28L14 -17L13 -6L4 -3L-7 -4Z", "#1e3756"); facet("M-13 -23L0 -25L8 -18L-6 -18Z", "#6da6cc");
    plate("M-5 -17L9 -18L11 -8L3 -5L-5 -8Z", dark); jewel(1, -12, striking ? 3 : 2, striking ? "#ff4d6d" : "#38f2ff"); jewel(8, -12, striking ? 2.6 : 1.7, striking ? "#ff4d6d" : "#38f2ff");
  });
}

function podModel(q, e) {
  const { plate, facet, neon, jewel, line, at, t, pulse } = q;
  const dur = e?.thawDuration || 6.0;
  const rem = e?.thawTimer ?? dur;
  const urgent = rem <= 2.0;
  const critical = rem <= 1.0;
  const hpRatio = (e?.hp ?? 96) / Math.max(1, e?.maxHp || 96);
  const shakeX = critical ? Math.sin(t * 48) * 2.0 : urgent ? Math.sin(t * 24) * 0.9 : 0;

  at(shakeX, -2, 0, () => {
    // 底座重型液氮固定钳与散热管
    plate("M-20 12L20 12L24 22L-24 22Z", "#1b3149");
    facet("M-16 14L16 14L19 19L-19 19Z", "#395e7d");
    line("M-20 13H20M-23 21H23", "#5b84a6", 1.4);
    // 两侧加压冷却管
    plate("M-23 -12L-16 -12L-16 12L-23 12Z", "#1b3149");
    plate("M16 -12L23 -12L23 12L16 12Z", "#1b3149");
    line("M-22 -11V11M22 -11V11", "#5b84a6", 1.3);
    neon("M-21 -9L-18 -9L-18 9L-21 9Z", urgent ? gold : "#38f2ff");
    neon("M18 -9L21 -9L21 9L18 9Z", urgent ? gold : "#38f2ff");

    // 透明晶格主冬眠舱体（硬朗深蓝描边 + 内部休眠敌人剪影！）
    plate("M-16 -22L0 -27L16 -22L18 14L-18 14Z", "#0b2239");
    facet("M-13 -19L0 -23L13 -19L14 11L-14 11Z", "#164e63");
    // 舱内封冻的霜械士兵暗影轮廓（清晰可见舱里冻着援军！）
    plate("M-6 -12L6 -12L8 0L5 9L-5 9L-8 0Z", "#061524");
    jewel(-3, -7, 1.5, urgent ? "#ff4d6d" : "#7dd3fc");
    jewel(3, -7, 1.5, urgent ? "#ff4d6d" : "#7dd3fc");

    // 玻璃舱面冷光折面高光与受击冰裂纹
    facet("M-12 -18L-4 -20L-6 8L-12 8Z", "rgba(224,248,255,0.48)");
    line("M-14 -14L14 -14M-14 6L14 6", "#082f49", 2.0);
    if (hpRatio < 0.72) {
      line("M-10 -12L-2 -4L6 -9M-2 -4L4 6", "#e0f7ff", 1.8);
    }
    if (hpRatio < 0.38) {
      line("M8 -14L1 0L-9 7M1 0L11 8", "#ffd166", 2.0);
    }

    // 顶部解冻警示压力阀与指示灯（临近解冻转为赤金急闪！）
    plate("M-11 -28L11 -28L14 -21L-14 -21Z", dark);
    jewel(0, -25, urgent ? 4.0 + pulse * 0.8 : 3.0, critical ? "#ff3b5c" : urgent ? gold : "#38f2ff");
  });
}

const fleetSpecs = {
  icicle_jelly: { model: jellyModel, trim: "#7dd3fc", body: "#1d3550", glow: pearl },
  frost_rhino:  { model: rhinoModel, trim: "#60a5fa", body: "#1b2e4b", glow: pearl },
  cryo_sprayer: { model: sprayerModel, trim: "#38bdf8", body: "#1d314a", glow: pearl },
  frost_sniper: { model: sniperModel, trim: "#7dd3fc", body: "#1a2e47", glow: pearl },
  frost_angler: { model: anglerModel, trim: "#38f2ff", body: "#102338", glow: pearl },
  frost_hermit: { model: hermitModel, trim: "#7fd8ff", body: "#1a334e", glow: pearl },
  snow_wraith:  { model: wraithModel, trim: "#9fd8ff", body: "#1a2d47", glow: pearl },
  cryo_pod:     { model: podModel,    trim: "#38f2ff", body: "#0d2740", glow: pearl },
};

export const FROST_FLEET_ART = Object.fromEntries(
  Object.entries(fleetSpecs).map(([id, spec]) => [
    id,
    (g, e, time, bloom) => paintUnit(g, e, time, bloom, q => spec.model(q, e), spec),
  ])
);
