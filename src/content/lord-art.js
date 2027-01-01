import { paintUnit, dark, gold, pearl } from "./field-art.js";
import { PART_MOVES } from "./lord-parts.js";

// 被打坏的部位（content/lord-parts.js）：gone.blade 是真的，就画断掉的刀
const goneOf = q => Object.fromEntries(q.broken.map(id => [id, true]));

function mantle({ plate, facet, neon, line, mid, edge, pair, at, pulse, attack }, wide = 1, torn = false) {
  pair(() => {
    if (torn) { // 斗篷撕掉了：肩上剩几条破布，两条腿露在外面
      plate("M4 -20L25 -13L31 4L25 0L24 13L18 5L14 15L9 4L2 8Z");
      facet("M9 -14L22 -10L26 0L20 -3L16 6L12 -2Z");
      plate("M2 6L13 8L16 24L12 25L15 36H3L1 22Z", "#32486b");
      facet("M4 10L11 11L12 21L5 21Z", "#7fa3cc");
      line("M3 23L13 23", edge, 1.8);
      return;
    }
    at(0, 0, attack * 0.09 + pulse * 0.026, () => {
      plate(wide > 1 ? "M0 -20L27 -12L43 27L26 21L32 36L0 24Z" :
        "M0 -21L15 -13L27 32L15 26L10 41L0 28Z");
      facet("M9 -13L22 24L11 16L9 32L1 13Z");
      line("M7 5L11 29L16 18L23 25", edge);
      plate("M2 6L13 8L17 32L8 36L3 27Z", dark);
      neon("M6 21L14 17L14 21L8 24ZM8 31L16 29L18 33Z");
      plate("M0 -14L21 -18L28 -1L17 -5L13 6L0 12Z", mid);
      facet("M3 -11L21 -18L26 -5L18 -12Z", edge);
      facet("M2 -7L15 -9L6 8L1 11Z", dark);
      neon("M3 -5L12 -10L6 -2L1 0Z");
    });
  });
}

function mask({ plate, facet, neon, jewel, mid, light, line }, crown) {
  plate("M-14 -23L-6 -34H8L15 -23L11 -9L2 -3L-9 -9Z", dark, 2.6);
  facet("M-14 -23L-5 -30L12 -26L3 -22L-5 -21L-9 -10Z", mid);
  plate(crown, mid, 2.1);
  facet("M-10 -15L1 -10L11 -16L5 -6L1 -4Z");
  line("M-9 -14L1 -10L10 -15", pearl);
  neon("M-9 -21L1 -18L-3 -15L-6 -16ZM5 -18L12 -22L10 -17L6 -15Z", light);
  jewel(2, -25, 2.7, gold);
}

function sword({ plate, facet, neon, line, jewel, edge, light }) {
  plate("M-10 -2H5L12 -6L15 -3L47 -6L40 0L10 3L7 6L3 2H-10Z", dark);
  facet("M9 0L47 -6L40 0L12 2Z", edge);
  neon("M11 1L40 -2L47 -6L40 0L11 3Z", light);
  line("M5 -6L7 6", gold, 2);
  jewel(0, 0, 2);
}

function gear({ wheel, plate, facet, jewel, t, line, edge }, n, speed) {
  wheel(n, t * speed, () => {
    plate("M-6 -25L-5 -34H5L6 -25L9 -21L2 -16L-7 -19Z");
    facet("M-5 -33H5L3 -29L-5 -27Z", edge);
    line("M0 -26V-20", gold, 1.5);
  });
  jewel(0, 0, 8);
}

function gun({ plate, facet, neon, edge, light, line }) {
  plate("M-7 -7L12 -9L20 -5H37V5L17 6L12 10L-7 7Z", dark, 2);
  facet("M-6 -6L13 -8L21 -4L5 -2Z", edge);
  line("M22 -5V5M32 -5V5", gold, 2);
  neon("M4 0L14 -2H38V2H14Z", light);
  facet("M-5 1L13 4L9 8L-6 6Z");
}

// 千面商人腰上挂的红灯笼。好的时候是一盏纸灯；破了就歪着，纸烧没了半边，火从里面往外窜
function marketLantern({ plate, facet, neon, line, at, t, pulse }, torn) {
  at(0, 15, torn ? 0.32 + pulse * 0.05 : pulse * 0.05, () => {
    line("M0 -3V4", gold, 2);
    if (torn) {
      const lick = n => Math.sin(t * n) * 2;
      neon(`M-9 17L${-17 + lick(13)} 5L-9 8L${-11 + lick(17)} -6L-3 3L${3 + lick(23)} ${-12 + lick(11)}L6 3L${16 + lick(19)} -5L12 10L8 18Z`, "#ff6a2e");
      neon(`M-5 17L-7 10L-2 11L${1 + lick(21)} 1L4 11L8 9L5 17Z`, "#ffe08a");
      line("M-6 5L-11 12L-6 20M0 5V20M6 5L11 12L6 20", dark, 2.4);
      plate("M-6 20L-11 12L-7 13L-5 10L-2 15L1 14L2 20Z", "#b3262e", 2);
    } else {
      plate("M-6 5H6L12 12L6 20H-6L-12 12Z", "#b3262e");
      facet("M-4 7H1L-1 18H-4L-9 12Z", "#e8574a");
      neon("M0 8L4 12L0 17L-4 12Z", "#ffe08a");
      line("M6 7L9 12L6 18", "#7d1620", 1.6);
    }
    plate("M-6 2H6V6H-6Z", gold, 2);
    plate("M-5 19H5V22H-5Z", gold, 2);
    if (!torn) line("M-2 23V28M2 23V28", "#e8574a", 1.8);
  });
}

// 千面商人的面具全碎了：底下是一张吓了一跳的光脸，头上只剩半边冠
function bareFace({ plate, facet, line, neon }) {
  plate("M-15 -21L-12 -34L-3 -39L7 -37L14 -30L15 -20L8 -7L0 -3L-8 -7Z", "#26162e");
  plate("M-12 -21L-9 -30L1 -33L10 -30L12 -21L7 -10L0 -6L-7 -10Z", "#e9c9a4");
  facet("M1 -33L10 -30L12 -21L7 -10L0 -6L5 -18Z", "#c99a78");
  facet("M-10 -21L-6 -26L-1 -21L-6 -16ZM2 -21L6 -26L11 -21L6 -16Z", pearl);
  line("M-6 -21.5V-20.5M6 -21.5V-20.5", dark, 3);
  line("M-10 -29L-4 -30M4 -30L9 -29", dark, 1.8);
  plate("M-2 -11L0 -14L3 -11L1 -8Z", "#7d1f2a", 1.4);
  plate("M-21 -20L-15 -39L-9 -35L-12 -30L-7 -28L-10 -23Z", "#5a4630", 2.1);
  neon("M-15 -33L-12 -31L-15 -26L-17 -25Z", "#ff5fa2");
}

const models = {
  lord_harbor(q) {
    const { plate, facet, neon, line, at, jewel, attack, pulse, light } = q, gone = goneOf(q);
    mantle(q, 2, gone.cloak);
    // 高反差冷钢雨披 + 绯红内衬肩甲与护颈，在暗钢蓝雨港街面上清晰压住主角并拉开剪影层次
    if (gone.hood) { // 兜帽掉了：露出湿头发和扎着的布条，领口剩一圈毛边
      plate("M-25 -6L-22 -16L-17 -11L-13 -18L-9 -9L9 -9L13 -19L17 -11L21 -15L22 -5Z", "#263b57");
      plate("M12 -27L25 -32L20 -26L27 -23L13 -21Z", "#8c1d38", 2);
      plate("M-13 -15L-17 -26L-11 -25L-12 -35L-4 -31L1 -39L6 -31L14 -34L12 -26L17 -24L13 -14Z", "#1d2740");
      facet("M-10 -26L-9 -31L-3 -28L1 -34L4 -28L9 -30L8 -25Z", "#54709c");
      line("M-13 -25L14 -26", "#cf2a4d", 3);
    } else {
      plate("M-26 -7L-17 -37L-4 -47L14 -41L23 -20L19 -7L12 -22L1 -26L-10 -20L-14 -6Z", "#263b57");
      facet("M-24 -10L-15 -35L-4 -45L11 -39L-3 -35L-9 -24Z", "#9fc4e8");
    }
    plate("M-18 -6L-12 10L0 14L13 10L18 -6L9 -2L0 2L-9 -2Z", "#8c1d38");
    if (!gone.hood) neon("M-18 -13L-11 -28L3 -33L16 -26L1 -27L-9 -22Z");
    // 猩红高反差战地半面甲与双道炽亮激光眼缝
    plate("M-11 -20L2 -26L14 -20L9 -6L2 -2L-8 -7Z", dark);
    facet("M-8 -13L2 -10L10 -14L6 -5L2 -3Z", "#cf2a4d");
    if (gone.hood) { neon("M-9 -19L-1 -19.5L-3 -15L-6 -15Z", light); line("M4 -20L11 -15M11 -20L4 -15", "#ff4d6d", 2); } // 雨打进眼睛，睁不开一只
    else neon("M-9 -19L12 -20L7 -15L-4 -14Z", light);
    line("M-6 -12L1 -8M2 -13L6 -10M-16 8L-7 22M14 8L8 22", "#ff4d6d", 2.1);
    at(-20, -3, pulse * 0.12, () => {
      line("M0 0Q-26 18 -14 31", gold, 2.2);
      jewel(-14, 31, 4.4);
    });
    at(14, 5, -0.9 + attack * 0.76, () => {
      plate("M-16 -3H28V3H-16Z", dark);
      if (gone.blade) { // 刀断了：柄上只剩一截带豁口的刀根
        plate("M18 -13L25 -15L23 -8L29 -6L25 0L31 5L25 8L27 15L16 13L22 5L22 -6Z", "#284366");
        facet("M20 -11L23 -13L21 -7L27 -5L23 0Z", "#c8ebff");
        line("M25 -15L23 -8L29 -6L25 0L31 5L25 8L27 15", pearl, 1.8);
        return;
      }
      plate("M18 -18L42 -13L49 12L33 24L16 14L24 5L24 -6Z", "#284366");
      facet("M23 -15L40 -11L45 10L35 4Z", "#c8ebff");
      neon("M40 -13L49 12L33 24L16 14L33 17L44 10Z");
      jewel(31, 1, 4.4);
    });
  },
  lord_market(q) {
    // 千面商人：多层赛博黑市戏法大衣 + 宽肩锦甲 + 悬浮光丝金面具阵 + 双折扇光刃
    const { wheel, pair, at, t, plate, neon, facet, line, jewel, edge, attack, pulse } = q, gone = goneOf(q);
    mantle(q, 1.68);
    if (!gone.masks) wheel(6, t * 0.44, () => at(0, -36 + attack * 4, Math.PI, () => {
      line("M0 10L0 16", gold, 1.4); // 再长的话，转到正上正下时总高会超过 170
      plate("M-9 -10L0 -5L9 -10L8 4L0 11L-8 4Z", "#26162e");
      facet("M-7 -8L0 -3L7 -8L5 2L0 8L-5 2Z", "#f5d79c");
      facet("M0 -3L7 -8L5 2L0 8Z", "#c93c69");
      line("M-5 -2L-2 1M2 1L5 -2M-3 4H3", dark, 2.0);
      jewel(0, -4, 1.6, "#ff5fa2");
    }));
    pair(() => {
      // 宽大华丽戏袍肩甲与垂摆
      plate("M0 -20L21 -16L29 4L19 16L28 38L10 30L0 42Z", "#311a3b");
      facet("M3 -17L19 -13L25 2L14 11Z", "#6c2f5c");
      neon("M17 -13L27 4L18 13L24 34L12 27Z");
      line("M7 10L16 28M5 -8L19 -4", gold, 1.6);
      // 两侧手持鎏金霓虹折扇刃
      at(26, 2, -0.35 + pulse * 0.08 + attack * 0.42, () => {
        if (gone.fans) { // 扇子从中间撕开：里半边还立着，外半边折下来耷拉着
          line("M5 7L14 13L12 24M6 7L10 -7", dark, 4.4);
          line("M5 7L14 13L12 24M6 7L10 -7", gold, 1.7);
          plate("M9 12L16 12L17 20L13 18L12 25L8 20Z", "#1e122c", 2);
          facet("M11 13.5L14.5 13.5L15 17.5L12 16.5L11.5 21L10 19Z", "#c97a22");
          plate("M-5 8L0 -16L6 -13L3 -8L8 -5L4 0L8 4L6 9Z", "#1e122c");
          facet("M0 -13L3 -12L0 -8L4 -4L1 0L3 5L-2 5Z", edge);
          return;
        }
        plate("M-4 8L2 -16L18 -8L14 10Z", "#1e122c");
        facet("M2 -16L18 -8L11 4Z", edge);
        neon("M3 -14L17 -7L13 8L7 4Z");
        line("M-1 6L9 -10M0 6L13 -2", gold, 1.5);
      });
    });
    // 中央黑金马甲胸甲与霓虹系带
    plate("M-15 -14L0 -22L15 -14L13 14L0 26L-13 14Z", dark);
    facet("M-12 -11L0 -18L12 -11L9 9L0 18L-9 9Z", "#4c2246");
    neon("M-11 2L0 12L11 2L0 20Z");
    line("M0 -16V20M-9 -4H9", gold, 1.5);
    marketLantern(q, gone.lantern);
    jewel(0, 4, 5.2, "#ffb347");
    if (gone.masks) { bareFace(q); return; }
    // 尖角戏法金冠与霓虹双瞳面具
    mask(q, "M-21 -20L-15 -39L-3 -31L0 -45L3 -31L15 -39L21 -20L7 -24L0 -19L-7 -24Z");
    line("M-15 -24L0 -38L15 -24", gold, 1.6);
    jewel(0, -33, 2.8, "#ff5fa2");
  },
  lord_forge(q) {
    // 熔心监工：厚重铆接高炉胸甲 + 炽焰炉膛肋格 + 双重蒸汽锻锤 + 工业重盔
    const { pair, plate, facet, line, neon, at, attack, edge, jewel, t } = q, gone = goneOf(q);
    mantle(q, 2.1);
    pair(() => {
      // 液压腿：好的时候两截套筒撑着，坏了护板掉光，只剩歪着的骨架
      if (gone.legs) {
        line("M5 22L12 30L7 39", dark, 5.4);
        line("M5 22L12 30L7 39", "#8a5a44", 2.6);
        neon("M9 27L15 29L11 33Z");
      } else {
        plate("M3 20L14 18L16 31L19 41H4L6 32Z", "#3e2218");
        facet("M5 22L12 21L13 30L6 31Z", "#7c422a");
        line("M10 31V37M5 39H17", gold, 1.8);
      }
      // 背上的冷却管：蓝色冷表；裂了就剩半截，往外喷火
      if (gone.cooler) {
        plate("M13 -10L17 -29L21 -26L24 -32L28 -27L27 -8Z", dark);
        neon(`M17 -29L${20 + Math.sin(t * 17) * 2} ${-41 - Math.sin(t * 23) * 6}L23 -35L${27 + Math.sin(t * 13) * 2} ${-43 + Math.sin(t * 19) * 5}L28 -27Z`, "#ff9a3c");
      } else {
        plate("M13 -10L18 -47L24 -50L30 -44L27 -8Z", dark);
        line("M17 -38L29 -36M16 -30L28 -28", gold, 1.8);
        neon("M20 -46L26 -47L27 -40L20 -41Z", "#8fdcff");
      }
      // 厚重钢肩甲
      plate("M6 -20L24 -16L31 2L20 14L8 8Z", "#3e2218");
      facet("M9 -17L22 -14L27 0L16 6Z", "#7c422a");
      line("M12 -10L23 -6M13 -2L22 2", gold, 1.7);
      at(27, 2, -0.3 + attack * 0.49, () => {
        if (gone.hammer) { plate("M-3 -14H4V8L1 2L-1 7L-3 1Z", gold); neon("M-3 1L-1 7L1 2L4 8V3L0 -2L-3 -3Z"); return; } // 只剩半截锤柄
        plate("M-3 -14H4V14H-3Z", gold);
        plate("M-13 9L-9 6H13L18 9V26L13 30H-9L-13 26Z", dark);
        facet("M-11 10L-8 8H12L16 10V14H-11Z", edge);
        facet("M-11 16H-4V28H-8L-11 25Z", "#7c422a");
        neon("M10 15H16V25L12 28H10Z");
        line("M-1 16V28M5 16V28", gold, 2.2);
      });
    });
    // 宽厚铆接炉膛胸甲
    plate("M-18 -14L0 -22L18 -14L16 18L0 28L-16 18Z", "#2b1610");
    facet("M-14 -10L0 -17L14 -10L12 13L0 21L-12 13Z", "#5c2f1e");
    line("M-12 -2H12M-11 6H11M-9 13H9", dark, 2.4);
    neon("M-10 9L-6 -1L0 7L5 -4L10 9L0 20Z");
    mask(q, "M-19 -20L-16 -36L-5 -32L0 -42L5 -32L16 -36L19 -20L4 -24L0 -19L-4 -24Z");
    line("M-14 -27H14", gold, 1.8);
    jewel(0, 9, 5.2, "#ffd166");
  },
  lord_ice(q) {
    // 冻湖女王：高完成度赛博霜晶女皇——多层黑曜晶甲披风、悬浮冰刃羽翼、多棱冰冠与高能寒核（彻底替换简陋几何雪花！）
    const { pair, plate, facet, neon, line, jewel, at, edge, pulse, attack } = q;
    mantle(q, 1.8);
    pair(() => {
      // 后背悬浮双层棱面冰剑羽翼
      for (let i = 0; i < 3; i++) {
        at(12 + i * 3, -6 + i * 6, 0.36 + i * 0.38 + pulse * 0.04 + attack * 0.14, () => {
          plate("M0 5L-6 -18L0 -48L7 -18Z", "#1e3a5f");
          facet("M0 -48L7 -18L0 -5Z", edge);
          neon("M0 -46L-2 -15L-5 -18Z");
          line("M0 -42V-6", pearl, 1.3);
        });
      }
      // 高耸皇家冰晶护肩与寒霜长摆
      plate("M0 -18L19 -14L26 4L14 14L22 36L6 30L0 44Z", "#193556");
      facet("M2 -15L17 -12L23 2L11 10Z", edge);
      neon("M16 -12L25 3L16 11L21 33L11 26Z");
      line("M7 14L14 29M4 -8L18 -4", pearl, 1.5);
    });
    // 深蓝黑曜皇室胸甲 + 中央高能寒霜反应核
    plate("M-14 -12L0 -20L14 -12L12 14L0 26L-12 14Z", dark);
    facet("M-11 -9L0 -16L11 -9L8 8L0 18L-8 8Z", "#25507a");
    neon("M-9 2L0 14L9 2L0 21Z");
    mask(q, "M-17 -18L-22 -40L-8 -30L0 -52L8 -30L22 -40L17 -18L4 -24L0 -20L-4 -24Z");
    line("M-15 -22L0 -46L15 -22", pearl, 1.6);
    jewel(0, 3, 6.2, "#38f2ff");
    jewel(0, -34, 3.2, gold);
  },
  lord_metro(q) {
    // 末班车长：铁轨大衣披风 + 车厢重装护肩 + 手持轨道信号重锤
    const { plate, facet, neon, pair, line, jewel, edge, at, attack } = q;
    mantle(q, 1.7);
    pair(() => {
      at(21, -2, 0.16 - attack * 0.18, () => {
        plate("M-6 -19L12 -16L19 20L14 33L-7 27Z");
        facet("M-2 -15L10 -12L13 4L1 2Z", dark);
        line("M0 -11L9 -9M1 -6L10 -4M2 -1L11 1");
        neon("M0 11L15 14L16 20L0 17Z");
        jewel(7, 24, 3, gold);
      });
    });
    plate("M-19 -20L19 -20L24 18L11 37H-11L-24 18Z");
    facet("M-16 -14L0 -18L16 -14L18 14L0 20L-18 14Z", dark);
    neon("M-18 14L0 21L18 14L11 26L0 28L-11 26Z");
    line("M-10 -6H10M-10 29H10M-7 33H7", edge, 2);
    // 右手轨道信号重锤
    at(28, 6, 0.25 + attack * 0.55, () => {
      plate("M-3 -30H3V26H-3Z", gold);
      plate("M-11 -32H11V-16H-11Z", "#1f3246");
      neon("M-9 -28H9V-20H-9Z");
      jewel(0, -24, 3.5, "#ffd166");
    });
    mask(q, "M-20 -25L-24 -36L-6 -44H12L23 -36L15 -27L24 -23L-4 -22Z");
    line("M-17 -31L16 -32", gold, 2);
    jewel(0, 7, 6);
  },
  lord_wreck(q) {
    // 锈锚船长：厚重铆接海盗铁甲大衣 + 左侧锁链铁爪 + 右侧巨型霓虹船锚
    const { plate, line, neon, at, attack, jewel, facet, edge } = q;
    mantle(q, 1.9);
    plate("M-18 -14L0 -22L18 -14L22 22L0 30L-22 22Z", "#3e271e");
    facet("M-14 -11L0 -17L14 -11L16 14L0 22L-16 14Z", "#7d4b32");
    line("M-12 -4L12 -4M-10 6L10 6M0 -16V22", gold, 1.8);
    neon("M-14 14L0 22L14 14L9 25H-9Z");
    // 左侧铁甲义肢与锁链
    at(-24, 4, -0.25 - attack * 0.3, () => {
      plate("M-8 -12L6 -10L10 12L-6 16Z", "#263646");
      facet("M-5 -8L4 -7L6 8L-3 10Z", edge);
      neon("M-5 8L7 6L5 15Z");
    });
    line("M-24 14Q-42 26 -18 32Q-6 34 6 22", gold, 2.6);
    mask(q, "M-26 -34L-12 -31L-3 -43L9 -42L13 -33L25 -36L16 -21L-16 -22Z");
    line("M-20 -30L-14 -25H15L21 -31", gold, 2);
    at(25, 0, 0.36 + attack * 0.65, () => {
      plate("M-3 -31H3V16L14 10L21 2L20 20L16 17L0 29L-18 17L-23 21L-21 2L-12 12L-3 15Z");
      facet("M0 17L19 8L0 26L-18 10Z");
      neon("M-23 21L-20 5L-17 15L0 26L18 13L21 2L20 20L16 17L0 29L-18 17Z");
      line("M-11 -15H11", gold, 4); jewel(0, -26, 5);
    });
  },
  lord_garden(q) {
    // 百花司：暗夜赛博荆棘女皇（深青黑曜锯齿花铠 + 发光兰蕊核心 + 粗墨花冠面甲，告别粉白纸莲）
    const { wheel, at, plate, facet, neon, jewel, line, edge, t, pulse, wind } = q;
    wheel(8, t * 0.18, i => at(0, -7, 0.16 + pulse * 0.06, () => {
      plate("M0 5L-11 -12L-10 -27L0 -37L10 -27L11 -12Z", i % 2 ? "#162d36" : "#2d1832");
      facet("M0 -34L7 -25L8 -12L0 -4Z", i % 2 ? "#28585c" : "#5e2554");
      neon("M0 -30L3 -22L0 -13L-3 -22Z", i % 2 ? "#5ef2c2" : "#ff6cb4");
    }));
    // 暗甲裙摆与荆棘护肩
    plate("M-18 -8L-24 22L-8 34L0 26L8 34L24 22L18 -8Z", "#11222c");
    facet("M-15 -5L0 -10L15 -5L18 18L0 24L-18 18Z", "#1e3d42");
    line("M-14 4L0 12L14 4M-12 16L0 22L12 16", gold, 1.8);
    // 荆棘冠状面甲与内层浮瓣
    wheel(4, -t * 0.42, () => at(0, wind ? -26 : -20, 0, () => {
      plate("M0 4L-9 -6L0 -16L9 -6Z", "#261630");
      facet("M0 -14L5 -6L0 0Z", edge);
    }));
    mask(q, "M-17 -19L-22 -35L-7 -28L0 -42L7 -28L22 -35L17 -19L0 -14Z");
    neon("M-11 -16L-2 -11L-7 -8ZM2 -11L11 -16L7 -8Z", "#5ef2c2");
    jewel(0, 6, 6.2, "#ff6cb4");
  },
  lord_park(q) {
    // 提线小丑：暗夜赛博傀儡小丑（完整粗墨燕尾戏服 + 棱纹锯齿领 + 交叉提线木架 + 裂纹瓷面）
    const { pair, plate, facet, jewel, at, line, pulse, attack, neon, edge } = q;
    // 背后十字提线横架与双悬刃傀儡
    pair(() => {
      at(18, -14, pulse * 0.1, () => {
        plate("M-3 -3L28 -19L31 -13L1 3Z", "#3e271e");
        line("M12 -9V22M24 -15V22", "#e2e8f0", 1.1);
        at(18, 22 + attack * 10, -0.14, () => {
          plate("M-10 -9L0 -15L10 -9L7 4L11 19L0 11L-11 19L-7 4Z", "#5a1b3a");
          facet("M0 -13L8 -8L5 4L0 9Z", "#9a2e5c");
          neon("M-6 -6L0 -3L6 -6L2 1H-2Z", gold);
        });
      });
    });
    // 宽摆丑角长外套与护肩
    plate("M-24 -12L-12 -18H12L24 -12L28 16L18 36L4 24L0 34L-4 24L-18 36L-28 16Z", "#1e1633");
    facet("M-18 -12L0 -16L0 26L-16 32L-22 14Z", "#4b1f48");
    facet("M0 -16L18 -12L22 14L16 32L0 26Z", "#18364a");
    // 锯齿折领与钮扣
    plate("M-22 -14L-12 -6L-4 -14L4 -6L12 -14L22 -14L14 -2L0 4L-14 -2Z", "#3b234e");
    line("M-16 -9L-8 -3L0 -9L8 -3L16 -9", gold, 1.8);
    // 丑角双弯帽与裂纹瓷面具
    pair(() => {
      plate("M2 -22Q28 -58 42 -30L29 -32L11 -16Z", "#2b1c46");
      facet("M8 -24Q24 -48 36 -32L24 -30Z", edge);
      jewel(40, -29, 4.2, gold);
    });
    plate("M-14 -26L0 -32L14 -26L15 -8L0 1L-15 -8Z", "#e8edf6");
    facet("M0 -32L14 -26L15 -8L0 1Z", "#b83668");
    line("M-10 -19L-3 -15M3 -15L10 -19M-7 -9Q0 -2 7 -9", dark, 2.2);
    neon("M-8 -18L-4 -16L-7 -14ZM8 -18L4 -16L7 -14Z", "#ff4d88");
    jewel(0, 12, 5.2, gold);
  },
  lord_temple(q) {
    // 山门剑圣：重墨浪人剑铠 + 猩红围巾 + 竹笠金纹 + 胸甲高光强化
    const { plate, facet, line, at, attack, neon, pulse, edge } = q;
    at(-9, -12, pulse * 0.07, () => {
      plate("M6 1Q-14 4 -28 -9L-46 -6L-34 -3L-39 1Q-18 -3 -14 8L5 4Z", "#d93545");
      facet("M-42 -6L-27 -9L-18 -4Z", "#ff8a96");
    });
    mantle(q);
    facet("M-12 -14L0 -18L12 -14L10 8L0 14L-10 8Z", "#243448");
    line("M-10 -8L0 -12L10 -8M-9 2L0 6L9 2M-14 24L0 20L14 24", edge, 1.8);
    mask(q, "M-34 -21L-4 -40H5L32 -23L7 -21L1 -20Z");
    line("M-30 -22L-4 -38L-14 -24M0 -37L12 -24", gold, 1.8);
    neon("M-34 -21L-4 -25L32 -23L9 -20Z");
    at(12, 4, -0.32 + attack * 0.81, () => sword(q));
    at(-12, 5, 2.8, () => {
      plate("M-4 -3L39 -2V2L-4 3Z", dark); line("M3 1L35 0", gold, 1.6);
    });
  },
  lord_prison(q) {
    // 独眼典狱长：铆接黑曜重钢堡垒 + 铁链盾肩 + 装甲快门独眼探照灯
    const { plate, pair, neon, line, jewel, at, attack, facet, edge } = q;
    pair(() => at(28, -2, attack * 0.22, () => {
      plate("M-11 -25L8 -33L20 -15L16 26L4 37L-10 29Z", "#1c2233");
      facet("M-8 -22L7 -30L16 -14L3 -8Z", "#35415c");
      line("M-1 -7V23M6 -10V22M12 -13V17", gold, 2.2);
      neon("M-7 13L15 5L15 11L-7 19Z", "#ff5a5a");
      jewel(9, -20, 2.6, gold);
    }));
    plate("M-24 -27L0 -44L24 -27L28 20L0 41L-28 20Z", "#161b29");
    facet("M-20 -24L0 -39L20 -24L14 -12H-14Z", "#2f3952");
    line("M-20 14L0 28L20 14M-18 -24L-18 18M18 -24L18 18", edge, 1.8);
    // 装甲探照灯眼眶与快门叶片
    plate("M-21 -11L-10 -27H10L21 -11L14 7L0 13L-14 7Z", "#0b0e18");
    neon("M-17 -9Q0 -31 17 -9Q0 13 -17 -9Z", "#ff5a6a");
    facet("M-10 -9Q0 -20 10 -9Q0 2 -10 -9Z", "#1a0c18");
    jewel(0, -9, 4.5, "#ffd166");
    // 底部铁闸护裙
    plate("M-15 12H15L13 31H-13Z", "#1f2638");
    line("M-10 14V29M-3 14V30M3 14V30M10 14V29", gold, 2.6);
  },
  lord_clock(q) {
    // 停摆钟匠：齿轮黑曜重甲机偶 + 罗马表盘胸核 + 双层发条齿轮背环 + 重摆大剑
    const { at, line, t, plate, facet, jewel, neon, pair, edge } = q;
    at(0, -4, 0, () => { q.g.scale(1.26, 1.26); gear(q, 12, 0.22); });
    // 厚重钟楼护肩与大衣下摆
    pair(() => {
      plate("M12 -20L28 -14L31 12L18 24L12 12Z", "#291e1a");
      facet("M14 -17L26 -12L27 6L16 8Z", "#5c4228");
      jewel(22, -4, 3, gold);
    });
    plate("M-22 -22L0 -30L22 -22L24 16L0 34L-24 16Z", "#1d161c");
    facet("M-17 -18L0 -25L17 -18L18 12L0 26L-18 12Z", "#3e2e20");
    // 胸口机械表盘 + 刻度 + 转动指针
    plate("M-14 -12L0 -18L14 -12L14 6L0 14L-14 6Z", "#100c14");
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      line(`M${(Math.cos(a) * 9).toFixed(1)} ${(Math.sin(a) * 9 - 2).toFixed(1)}L${(Math.cos(a) * 12).toFixed(1)} ${(Math.sin(a) * 12 - 2).toFixed(1)}`, gold, 1.6);
    }
    at(0, -2, t * 1.4, () => { line("M0 0V-13", pearl, 2.2); neon("M-3 -10L0 -18L3 -10Z", gold); });
    jewel(0, -2, 3.6, gold);
    // 钟匠面甲与摆锤
    mask(q, "M-16 -24L-12 -39L0 -45L12 -39L16 -24L0 -20Z");
    line("M-11 -34L0 -40L11 -34", gold, 1.8);
    at(18, 4, -t * 0.55, () => sword(q));
    at(-20, 14, Math.sin(t * 2.8) * 0.45, () => { line("M0 0V26", gold, 2.6); plate("M-7 21L0 15L7 21L0 30Z", "#5c4228"); jewel(0, 22, 3.4, edge); });
  },
  lord_mirror(q) {
    // 倒影自我：破碎黑曜棱镜刺客（非对称碎镜披风 + 悬浮镜盾 + 交叉双棱刃，独立体态不复用模板）
    const { pair, at, facet, plate, neon, line, attack, edge, pulse, jewel } = q;
    // 悬浮碎镜飞片环绕
    pair(() => {
      at(21, -8, 0.24 + pulse * 0.08, () => {
        plate("M-6 18L5 -36L20 -10L12 10Z", "#1b2442");
        facet("M4 -33L17 -10L6 6L-2 8Z", "#4c639e");
        neon("M3 -16L17 -10L8 2Z", "#c0d4ff");
        line("M4 -28L10 4", pearl, 1.4);
      });
    });
    // 凌厉斜摆刺客长袍（非对称高领剪影）
    plate("M-20 -16L-8 -22L10 -20L22 -10L16 14L24 35L4 22L-14 38L-22 14Z", "#121830");
    facet("M-16 -14L4 -18L15 -8L8 16L-12 24L-18 10Z", "#263460");
    line("M-14 -6L14 6M-12 8L10 18", edge, 1.8);
    neon("M-8 -12L8 -6L2 14L-10 8Z", "#ff8ae2");
    // 破碎棱镜双面具
    mask(q, "M-20 -22L-12 -39L2 -44L18 -34L22 -20L4 -17Z");
    facet("M2 -42L16 -33L18 -21L2 -19Z", "#8ba6ff");
    neon("M-10 -25L12 -27L6 -21L-8 -22Z", "#ff9ae0");
    // 左右不对称反握棱镜双刃
    at(16, 8, 0.55 + attack * 0.58, () => sword(q));
    at(-18, 4, -2.5 - attack * 0.45, () => sword(q));
    jewel(0, 2, 4.5, "#a9b8ff");
  },
  lord_power(q) {
    // 雷塔之心：彻底重构为粗墨线黑曜高压电塔巨像（三翼铁塔定子 + 陶瓷绝缘线圈 + 雷核炉芯）
    const { wheel, plate, jewel, line, neon, t, pulse, facet, at, edge } = q;
    wheel(3, t * 0.46, () => {
      // 厚重暗钢电磁定子翼 + 绝缘环
      plate("M-11 -12L-18 -34L0 -50L18 -34L11 -12Z", "#151832");
      facet("M-13 -32L0 -46L13 -32L7 -16H-7Z", "#2c3468");
      plate("M-15 -26H15V-20H-15Z", "#4c5694");
      plate("M-12 -36H12V-31H-12Z", "#6878c4");
      neon("M-5 -43L0 -49L5 -43L0 -36Z", "#f7f38a");
      at(0, -34, pulse * 0.14, () => line("M8 -4L20 2L16 10L29 14", "#fffb84", 2));
    });
    // 八角重甲高压核心外壳
    plate("M-23 -12L-12 -24H12L23 -12V12L12 24H-12L-23 12Z", "#101228");
    facet("M-17 -9L-9 -18H9L17 -9V9L9 18H-9L-17 9Z", "#222952");
    line("M-18 -10L18 10M-18 10L18 -10", edge, 1.6);
    plate("M-13 -7L0 -15L13 -7V7L0 15L-13 7Z", "#080916");
    jewel(0, 0, 9.5 + pulse, "#8ea2ff");
    neon("M4 -10L-6 1H0L-3 10L7 -1H1Z", "#fffb84");
  },
  lord_beast(q) {
    // 背脊萨满：巨兽骨铠图腾大萨满（巨角骨冠 + 肋骨胸甲 + 部落兽皮重披风 + 燃烧图腾核）
    const { pair, plate, facet, line, at, attack, jewel, neon, edge } = q;
    // 厚重兽皮长袍与骨刺肩甲
    plate("M-24 -12L0 -20L24 -12L30 22L14 38L0 30L-14 38L-30 22Z", "#261a18");
    facet("M-18 -10L0 -16L18 -10L22 18L0 26L-22 18Z", "#4a3026");
    pair(() => {
      // 巨型弯曲兽角
      plate("M4 -20Q36 -25 32 -50Q48 -22 12 -10Z", "#c8ab82");
      facet("M10 -18L27 -33L24 -20Z", "#7d5438");
      line("M22 -24L29 -20M26 -30L33 -27", dark, 2.2);
      // 骨爪重腕
      at(25, 4, attack * 0.42, () => {
        plate("M-9 -10L18 -16L14 6L21 12L-4 20Z", "#382420");
        facet("M-5 -6L14 -12L10 4L-2 12Z", "#6b4332");
        neon("M2 -4L16 -12L7 -2L13 5L2 9Z", "#5ef2c2");
      });
    });
    // 肋骨胸甲条纹与中心图腾晶核
    line("M-16 -2L16 -2M-18 7L18 7M-14 16L14 16", "#d8be98", 2.8);
    plate("M-10 -6L0 -12L10 -6V10L0 16L-10 10Z", "#161014");
    jewel(0, 2, 6, "#5ef2c2");
    // 巨兽颅骨面具
    mask(q, "M-15 -31L-9 -42L0 -35L9 -42L15 -31L10 -16L0 -10L-10 -16Z");
    plate("M-11 -27L0 -33L11 -27L9 -14L0 -7L-9 -14Z", "#dfd0b4");
    facet("M-8 -24L-2 -19L-7 -17ZM8 -24L2 -19L7 -17Z", dark);
    neon("M-7 -22L-3 -20L-6 -18ZM7 -22L3 -20L6 -18Z", "#ffc98a");
    line("M0 -18V-10M-4 -11H4", edge, 1.4);
  },
  lord_library(q) {
    // 禁书管理员：暗夜哥特兜帽档案官（重墨长袍 + 铁链悬浮暗革禁书 + 猩红封印符，告别白纸剪贴画）
    const { pair, plate, line, facet, at, pulse, jewel, neon } = q;
    pair(() => {
      for (let i = 0; i < 2; i++) at(24 + i * 7, -12 + i * 16, 0.35 + i * 0.38 + pulse * 0.08, () => {
        plate("M-5 2L-11 -24L7 -30L12 -4Z", "#381c22");
        facet("M-7 -21L5 -26L8 -8L-4 -3Z", "#5e4a38");
        line("M-5 -18L4 -22M-4 -12L5 -16", "#1a1014", 1.8);
        neon("M-2 -26L2 -28L1 -16Z", "#ff5a78");
      });
    });
    // 深紫黑曜长袍与兜帽立领（独立剪影）
    plate("M-22 -14L-14 -24H14L22 -14L26 24L12 40L0 32L-12 40L-26 24Z", "#1b1420");
    facet("M-16 -12L0 -18L16 -12L18 20L0 28L-18 20Z", "#32222c");
    line("M-18 -10L0 6L18 -10M-14 24H14", gold, 1.8);
    // 尖顶兜帽面甲
    mask(q, "M-19 -24L-12 -39L0 -45L12 -39L19 -24L10 -16H-10Z");
    neon("M-8 -25L-2 -23L-7 -21ZM8 -25L2 -23L7 -21Z", "#ffcf8a");
    // 胸前铁扣黑革禁典与朱红封条
    pair(() => {
      plate("M0 2Q13 -5 25 -1L21 23Q11 21 0 29Z", "#422524");
      facet("M2 4Q12 -1 21 2L18 19Q10 18 2 24Z", "#8f7a60");
      line("M6 9L17 6M6 14L16 12M6 19L14 17", "#1e1214", 1.6);
    });
    plate("M-3 1H3L5 36L0 32L-5 36Z", "#c93552");
    jewel(0, 10, 4.5, gold);
  },
  lord_airship(q) {
    // 风暴提督：暗钢双排扣舰长大衣 + 铆接双翼涡轮推进器 + 金穗军帽（独立剪影不复用模板）
    const { pair, at, plate, facet, neon, line, edge, attack, jewel, t } = q;
    // 铆接钢铁喷气涡轮双翼
    pair(() => at(15, -6, attack * 0.12, () => {
      plate("M0 -12L36 -30L42 -10L34 10L16 20L0 14Z", "#1b2840");
      facet("M4 -10L34 -26L37 -10L16 -2Z", "#354b6e");
      plate("M14 -4L34 -12L32 4L14 10Z", "#121a2c");
      neon("M16 -2L31 -8L29 1L16 6Z", "#ff5a6a");
      line("M14 10L32 16M18 4L38 8", gold, 2);
      // 翼尖微型涡轮核
      jewel(33, -12, 3.6, "#7dd3fc");
    }));
    // 双排扣海军大衣与金肩章
    plate("M-20 -18L20 -18L25 18L16 38L4 28H-4L-16 38L-25 18Z", "#141f34");
    facet("M-16 -14L0 -16L16 -14L19 16L0 24L-19 16Z", "#263a5c");
    pair(() => {
      plate("M12 -20L24 -17L22 -9L11 -11Z", "#8a6828");
      line("M15 -16L22 -14", gold, 2);
    });
    line("M-7 -10H-3M3 -10H7M-7 -2H-3M3 -2H7M-7 6H-3M3 6H7", gold, 2.2);
    neon("M-14 14L0 21L14 14L10 23H-10Z", edge);
    // 提督军帽与冷光目镜
    mask(q, "M-23 -36L0 -45L23 -36L16 -25L22 -21H-22L-16 -25Z");
    line("M-16 -28H16", gold, 2.4);
    jewel(0, -37, 3.4, gold);
    at(9, 7, 0.12 + attack * 0.53 + Math.sin(t * 2) * 0.04, () => { q.g.scale(0.86, 0.86); sword(q); });
  },
  twin_a(q) {
    const { pair, plate, at, neon, attack, pulse } = q;
    pair(() => at(17, -5, attack * 0.46, () => {
      plate("M0 12L6 -17L31 -38Q20 -13 31 16L11 36L15 10Z");
      neon("M31 -38Q20 -13 31 16L11 36L23 12L20 -13Z");
      neon("M3 7L9 -16L17 -21L11 2Z", "#6efaff");
    }));
    mantle(q);
    mask(q, "M-13 -17L-24 -41L0 -29L23 -41L12 -20L1 -16Z");
    at(8, 8, 0.54 + pulse * 0.15, () => sword(q));
  },
  twin_b(q) {
    const { plate, at, neon, attack, line, pair } = q;
    pair(() => {
      plate("M-1 -11L21 -34L36 -41L27 -18L41 -21L18 0L9 22Z");
      line("M12 -10L33 -37M16 -8L31 -17", "#ff8092", 2);
    });
    mantle(q);
    mask(q, "M-18 -21L-16 -34L0 -39L14 -29L29 -28L11 -21Z");
    neon("M-9 -21H19L9 -14H-5Z", gold);
    at(7, 7, -0.24 + attack * 0.2, () => { q.g.scale(1.36, 1); gun(q); });
  },
  boss(q) {
    // 星渊巨像：王座级重甲巨像（皇冠角饰 + 双重飞刃光环 + 锐利星渊眼核）
    const { wheel, t, pair, plate, facet, line, jewel, neon, attack, edge, phase } = q;
    wheel(8, t * 0.25, () => {
      plate("M-7 -30L-9 -43L0 -58L9 -43L7 -30L0 -22Z");
      facet("M0 -56L7 -43L0 -29Z", edge);
      neon("M0 -51L4 -42L0 -37L-4 -42Z");
    });
    pair(() => {
      plate("M0 -25L21 -35L36 -23L46 6L32 23L34 40L7 27L0 40Z");
      facet("M5 -22L22 -33L30 -21L19 -26L10 -9ZM13 21L37 10L27 27Z");
      line("M14 -17L32 -11L42 4M10 28L29 34", gold, 2);
    });
    q.at(0, 0, attack * 0.29, () => gear(q, 9, -0.65));
    // 顶部星渊王冠与重墨面罩
    plate("M-22 -24L-28 -44L-10 -34L0 -52L10 -34L28 -44L22 -24L0 -18Z", "#1e1638");
    facet("M-16 -24L0 -47L16 -24L0 -20Z", edge);
    line("M-20 -28L0 -46L20 -28", gold, 1.8);
    plate("M-24 0L0 -25L24 0L0 26Z", dark);
    neon("M-21 0Q0 -29 21 0Q0 30 -21 0Z");
    facet("M-18 0Q0 -20 18 0Q0 20 -18 0Z", dark);
    jewel(0, 0, 5 + phase * 2, gold);
    jewel(0, -34, 3.2, "#38f2ff");
  },
  carrier(q) {
    const { pair, at, plate, facet, neon, jewel, line, attack, edge } = q;
    pair(() => at(12, 0, attack * 0.13, () => {
      plate("M0 -29L35 -43L48 -14L40 21L29 12L28 31L8 16L0 20Z");
      facet("M2 -26L34 -41L44 -17L22 -28L9 -13Z", edge);
      facet("M14 -4L40 -13L34 15L26 5L19 17Z", dark);
      neon("M4 -17L16 -30L36 -28L19 -24ZM17 -1L35 -10L32 -4L20 4Z");
      line("M9 8L19 22M13 6L23 20", gold, 1.8);
      at(29, -6, 1.52, () => gun(q));
    }));
    plate("M-12 -37L0 -48L13 -37L20 1L0 48L-20 2Z");
    facet("M0 -44L12 -31L17 2L0 44Z");
    neon("M-15 2L0 12L15 2L0 32Z");
    plate("M-15 -17L0 -29L15 -17L12 3L0 10L-13 2Z", dark);
    jewel(0, -10, 9);
  },
};

const trialColors = { twin_a: "#79fcff", twin_b: gold, boss: gold, carrier: "#effaff" };
function drawBoss(q, id) {
  // Second and third phase: unfold orbiting armor, then ignite its tips.
  if (q.phase > 1) {
    q.wheel(q.phase === 3 ? 8 : 4, -q.t * 0.72, () => {
      q.plate("M-5 -42L0 -60L6 -48L2 -38Z");
      q.neon("M0 -60L4 -48L0 -43Z", q.phase === 3 ? gold : q.light);
    });
  }
  if (q.stoop) { q.g.translate(q.stoop * 7, q.stoop * 15); q.g.rotate(q.stoop * 0.95); q.g.scale(1, 1 - q.stoop * 0.12); } // 绊倒了趴着、弯腰捡东西
  models[id](q);
}

// 趴下是一下子，快结束时才慢慢直起身
const RISE = 0.25;
const stoopOf = e => (e.state === "act" && e.slump ? (PART_MOVES[e.move]?.stoop || 0) * Math.min(1, Math.max(0, e.stateTimer) / RISE) : 0);

export function drawLordArt(g, e, time, bloom, def) {
  const trim = e.color, glow = def?.look?.accent || trialColors[e.type];
  const body = def?.look?.mid || "#1a213b";
  paintUnit(g, e, time, bloom, q => drawBoss({ ...q, broken: e.brokenParts || [], stoop: stoopOf(e) }, e.type), { body, trim, glow }, true);
}
