import { BUCKLER, raised } from "../content/off-shield.js";
import { nockAt } from "./bow-art.js";
import { cracks, drawCracks } from "../low-health.js";
import { characterStore } from "../characters.js";
import { ink } from "../combat-art.js";
import { computeHeroAnim, mixHex, FIGURE_SCALE } from "./hero-anim.js";
import { WEAPON_ART } from "./hero-weapons.js";
import { drawArm, drawFist, drawLeg, solveArm, UPPER_ARM, FOREARM } from "./hero-limbs.js";
import { metalGradient } from "./art-style.js";
import { ultNeed } from "../content/relics.js";
import { drawSpirit } from "./spirit-art.js";
import { drawHovering } from "./sword-array.js";
import { readyCount } from "../content/flyswords.js";
import { isWhipOut } from "../content/whipsword.js";

const BLACK = "#050817", ICE = "#dcf9ff", GOLD = "#ffcc75";
const SWATH = "#9fb0d0", SWATH_EDGE = "#dfe7f6"; // 巨剑抡过来那道弧
const ARM_MAX = UPPER_ARM + FOREARM - 0.5;
const READY_STAR = "M-6 0L-1.2 -1.2L0 -6L1.2 -1.2L6 0L1.2 1.2L0 6L-1.2 1.2Z";

function head(g, character, hat, light, bloom, flash) {
  const hood = character.look.hat === "hood", oni = character.look.hat === "horns";
  const trim = hat?.style && hat.style !== "straw" ? hat.accent : light;
  const lacquer = flash ? ICE : hat?.style && hat.style !== "straw" ? hat.color : character.hat;
  const visor = hood ? "M-2 -1L4 0L3 2L0 2ZM7 0L11 -2L9 1L7 2Z" : "M-4 -1L11 -2L7 1L2 2Z";
  if (bloom) {
    ink(g, visor, light, light, 1.8);
    if (!hood && !oni) ink(g, "M-18 -3Q-4 -6 18 -4", null, trim, 1.2);
    window.__STARBLADE_MASK_EXPR__?.drawOnMask?.(g, true);
    return;
  }
  ink(g, "M-10 -6L7 -8L11 -2L10 5L6 10L-6 7L-12 2Z", BLACK, BLACK, 2);
  ink(g, "M-5 1L5 4L10 2L7 9L3 10L-4 6Z", "#46546d");
  ink(g, "M1 4L5 6L8 4L6 9L4 9Z", "#101625");
  ink(g, visor, light);
  ink(g, hood ? "M1 0L3 1M8 1L9 0" : "M0 0L8 -1", null, ICE, 0.95);
  if (hood) {
    ink(g, "M-15 7Q-10 0 -14 -7L-19 -16Q5 -22 14 -5L11 6L9 -3L3 -5L-3 -3L-6 6L-2 12Z", lacquer, BLACK, 2);
    ink(g, "M-19 -16Q5 -22 14 -5Q3 -14 -7 -11L-3 -9L-11 -8Z", "#d5d9ff");
    ink(g, "M-14 -7L-7 -11L4 -10L-7 -3L-10 5L-10 -3Z", "#7666b2");
    ink(g, "M-11 10L-6 -2L3 -6L10 -4L12 1", null, trim, 1.6);
    ink(g, "M2 -14Q-1 -7 7 -8Q0 -3 0 -11Z", GOLD);
    ink(g, "M-6 -4L-2 -5L-4 9L-8 14L-6 4L-10 8Z", ICE);
  } else if (oni) {
    ink(g, "M-17 9L-13 0L-11 -12L-4 -16L6 -15L13 -6L12 -2L5 -3L-3 -4L-7 10Z", lacquer, BLACK, 2);
    ink(g, "M-17 7L-13 -6L-6 -4L-9 7ZM-11 -11L-4 -16L5 -15L-2 -12L-4 -6Z", "#9c2841");
    ink(g, "M-14 0L-8 2M-16 4L-9 6M-10 -10L-4 -15L6 -14", null, trim, 1.3);
    ink(g, "M4 -3Q-9 -6 -12 -22Q-4 -10 4 -10Q12 -13 15 -22Q16 -10 4 -3Z", GOLD, BLACK, 1.5);
    ink(g, "M-12 -22Q-4 -10 4 -10L4 -8Q-5 -10 -12 -22M4 -3L8 -8L4 -13L0 -8Z", trim);
    ink(g, "M-4 1L1 5L3 8L-1 7ZM10 2L11 7L7 8Z", ICE);
  } else {
    ink(g, "M-22 -2L-3 -15L2 -15L21 -4Q5 -1 -22 -2Z", lacquer, BLACK, 2.2);
    ink(g, "M-22 -2L-3 -15L2 -15L-9 -6L1 -9L-2 -5Z", "#516582");
    ink(g, "M-22 -2L-3 -15H2L14 -8L1 -13L-3 -13Z", ICE);
    ink(g, "M-10 -6L-2 -13L-5 -6M4 -6L1 -13L11 -6", null, "#879cb9", 0.7);
    ink(g, "M-22 -2Q-5 -7 21 -4L7 -3L-13 -2Z", trim);
    ink(g, "M-3 -14L0 -17L3 -14L0 -11Z", GOLD, BLACK, 0.7);
    ink(g, "M-12 -2L-9 -1L-11 6L-15 10L-13 2Z", light);
  }
  window.__STARBLADE_MASK_EXPR__?.drawOnMask?.(g, false);
}

function mantle(g, pose, pal, character, ribbon, light, player, face) {
  g.save();
  g.translate(-3, -13);
  g.scale(1 + pose.capeFlow * 0.023, 1);
  g.rotate(-pose.sway * 0.033 + pose.capeFlow * 0.015);
  const cloth = metalGradient(g, -32, 20, 2, 1, pal.cloak.color,
    mixHex(pal.cloak.color, character.coat, 0.42), character.coat);
  ink(g, "M4 0Q-10 -4 -18 6T-38 17L-25 18L-31 25L-18 22L-21 30Q-8 24 5 10Z", pal.cloak.edge, BLACK, 2);
  ink(g, "M4 0Q-10 -4 -18 6T-38 17Q-21 19 -11 9L-17 17L-5 9Z", cloth);
  ink(g, "M-32 16L-21 11L-12 2L-17 10ZM-28 23L-15 17L-21 22Z", light);
  ink(g, "M-20 28L-7 14L-11 21Z", pal.cloak.color);
  const tip = player.scarf?.at(-1);
  if (tip) {
    const drag = Math.max(-1, Math.min(1, (player.x - tip.x) * face / 48));
    g.rotate(Math.max(-0.6, Math.min(0.6, (player.y - tip.y) / 72)));
    g.scale(1 + drag * 0.17, 1);
  }
  g.rotate(-pose.sway * 0.04);
  ink(g, "M-2 -2Q-13 1 -21 -6Q-31 -15 -49 -5L-38 -6L-44 -1Q-33 -5 -25 -1Q-13 8 -2 3Z", ribbon, BLACK, 1.4);
  ink(g, "M-46 -6Q-32 -14 -21 -6L-14 -1Q-28 -9 -33 -6L-30 -8Z", "#fff2de");
  ink(g, "M-4 0Q-17 0 -24 6L-37 8L-24 9Q-13 4 -4 5Z", ribbon);
  g.restore();
}

// 腰鞘与 STOW_SOCKET.mouth 精确对齐（鞘口在 (0, 1) / (-2, 1.5)，保证真·入鞘出鞘严丝合缝）
function sheath(g, kind, sc) {
  if (kind === "katana") {
    ink(g, "M-1 -0.6L-38 11.4L-37 14.5L1.2 2.4Z", sc.color, BLACK, 1.6);
    ink(g, "M-36.5 11.6L-14 4.5", null, sc.stripe, 1.15);
    ink(g, "M-36 10.6L-35 14.4M-2.2 -0.6L-1 2.8", null, GOLD, 1.6);
  } else if (kind === "twin") for (const [dx, dy] of [[-2, 0.5], [-5, 5.2]]) {
    g.save(); g.translate(dx, dy);
    ink(g, "M0 -0.8L-20 5.8L-19 8.6L1.4 2Z", sc.color, BLACK, 1.5);
    ink(g, "M-18.5 5.4L-17.5 8.2M-1 -0.6L0 2.2", null, GOLD, 1.4);
    g.restore();
  }
}

function torso(g, pal, character, ribbon, light, core, lit) {
  ink(g, "M-10 -13L6 -16L12 -8L6 2L10 10L-3 7L-12 15L-9 6L-20 11L-10 -2Z", character.coat, BLACK, 2);
  ink(g, "M-5 -10L6 -14L11 -9L2 0L-4 0L4 -9Z", pal.armor.light);
  ink(g, "M-9 -4L6 0L7 3L-10 1Z", ribbon, BLACK, 1);
  if (core) { // 逆流星核嵌在胸口，能放的时候中间亮起来
    ink(g, "M-3 0.5L1.5 -4.5L6 0.5L1.5 5.5Z", core, BLACK, 1.2);
    ink(g, "M-0.7 0.5L1.5 -1.9L3.7 0.5L1.5 2.9Z", lit ? "#ffffff" : BLACK);
  } else ink(g, "M-1 0L2 -2L4 1L1 3Z", GOLD);
  ink(g, "M-12 10L-6 2L-3 3ZM6 -12L7 -9L3 -5Z", light);
  ink(g, "M-14 -18L-2 -17L11 -14L6 -10L-8 -12Z", ribbon, BLACK, 1.3);
  ink(g, "M-10 -17L8 -14L-1 -14Z", ICE);
}

function shoulderGuard(g, pal, light, worn) {
  const armor = metalGradient(g, -12, -14, 1, 0, pal.armor.light, pal.armor.mid, pal.armor.dark);
  ink(g, "M-18 -5L-13 -14L-5 -14L-1 -9L-6 -4Z", armor, BLACK, 1.7);
  ink(g, "M-18 -5L-13 -14L-5 -14L-2 -10L-11 -11Z", pal.armor.light);
  ink(g, "M-15 -9L-12 -13H-6M-12 -6L-5 -6", null, light, 1.4);
  if (worn) drawCracks(g, ink, worn);
}

const MAIN_SHOULDER = [5, -10];
const NEAR_SHOULDER = [-10, -9];
const lerpTo = (a, b, k) => a + (b - a) * k;

function computeOffTarget(rig, mainWrist, angle) {
  const { hold, draw, relaxed, run, phase, punchActive, punch, sheathe } = rig;
  if (!hold.wrist && sheathe?.offOverride) return sheathe.offOverride;

  const c = Math.cos(angle), s = Math.sin(angle);
  const along = d => [mainWrist[0] + c * d, mainWrist[1] + s * d];

  if (hold.off === "string") {
    if (draw > 0.04) {
      const nockOffset = nockAt(draw) - hold.grip;
      return along(nockOffset);
    }
    return [-6 + Math.cos(phase + Math.PI) * 5.5 * run, 5 + relaxed * 1.5];
  }
  if (hold.off === "top") {
    return [mainWrist[0] + c * 19.5 + s * 12.5, mainWrist[1] + s * 19.5 - c * 12.5];
  }
  if (typeof hold.off === "number") {
    const ideal = along(hold.off);
    const dist = Math.hypot(ideal[0] - NEAR_SHOULDER[0], ideal[1] - NEAR_SHOULDER[1]);
    if (dist <= ARM_MAX) return ideal;
    const vx = mainWrist[0] - NEAR_SHOULDER[0], vy = mainWrist[1] - NEAR_SHOULDER[1];
    const b = 2 * (vx * c + vy * s);
    const cc = vx * vx + vy * vy - ARM_MAX * ARM_MAX;
    const disc = b * b - 4 * cc;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      const t1 = (-b - sq) / 2, t2 = (-b + sq) / 2;
      const lo = Math.min(0, hold.off), hi = Math.max(0, hold.off);
      const cand = [t1, t2].filter(v => v >= lo && v <= hi);
      if (cand.length) {
        const best = cand.reduce((a, b2) => Math.abs(b2 - hold.off) < Math.abs(a - hold.off) ? b2 : a);
        return along(best);
      }
    }
    return ideal;
  }
  if (rig.guns) { // 左手的枪也指着准星，比右手靠后一点
    const aim = rig.aim, out = 15 - rig.guns[1] * 7;
    return [lerpTo(-1 + Math.cos(aim) * out, -8, relaxed), lerpTo(-3 + Math.sin(aim) * out * 0.84 - rig.guns[1] * 2, 5, relaxed) + Math.sin(phase + Math.PI) * 1.8 * run];
  }
  if (hold.shield) { // 盾：平时挂在身前，举起来就顶出去
    const out = 5 + rig.shieldOut * 11, aim = rig.aim, down = relaxed * 3.5 * (1 - Math.min(1, rig.shieldOut));
    return [2 + Math.cos(aim) * out, -4 + Math.sin(aim) * out * 0.8 + down + Math.sin(phase + Math.PI) * 1.6 * run];
  }
  if (hold.off === "own") {
    if (punchActive) return [punch ? 7 : 4, -5];
    const strideX = Math.cos(phase + Math.PI) * 5.5 * run;
    const strideY = Math.sin(phase + Math.PI) * 1.8 * run;
    return [lerpTo(4, -3, relaxed) + strideX, 1.5 + relaxed * 2.5 + strideY];
  }
  return [-7.5 + Math.cos(phase + Math.PI) * 6 * run, 5.5];
}

function paintWeaponOnce(g, anim, light, bloom, t, [x, y], angle, hand, alphaScale = 1, optsOverride = null) {
  const { pose, weaponId, rig } = anim;
  const sh = rig.sheathe;
  const stowed = optsOverride?.stowed ?? !!sh?.stowedLook;
  const extract = optsOverride?.extract ?? (sh ? sh.extract : 1);
  const clipLen = optsOverride?.clipLen ?? (sh ? sh.clipLen ?? null : null);
  const collapse = optsOverride?.collapse ?? (sh ? sh.collapse : 1);
  const scaleMul = optsOverride?.scaleMul ?? 1;
  const flipY = optsOverride?.noFlip ? 1 : rig.flip;

  g.save();
  g.translate(x, y);
  g.rotate(angle);
  const size = pose.weaponScale * scaleMul * (rig.hold.size || 1) * (rig.grow || 1);
  g.scale(size * (rig.stretch || 1), size * flipY);
  g.translate(-rig.hold.grip, 0);
  if (alphaScale < 1) g.globalAlpha *= alphaScale;
  if (bloom) g.globalAlpha *= stowed ? 0.16 : (0.42 + pose.glow * 0.23);
  (WEAPON_ART[weaponId] || WEAPON_ART.katana)(g, t, light, {
    draw: stowed ? 0 : rig.draw,
    spin: rig.spin,
    rev: stowed ? 0 : rig.rev,
    hand,
    stowed,
    extract,
    clipLen,
    collapse,
    out: weaponId === "anchor" || weaponId === "lance" ? rig.chainOut : weaponId === "whipsword" && isWhipOut(anim.player),
  });
  g.restore();
}

// 巨剑抡过来的那段路：behind 是从身后绕过去的那几道，先画，不盖在人身上
function drawGhosts(g, anim, light, t, hand, behind) {
  const { rig } = anim;
  for (const o of rig.ghosts || []) if (!!o.behind === behind) paintWeaponOnce(g, { ...anim, rig: { ...rig, stretch: o.stretch } }, light, false, t, o.hand, o.angle, hand, o.alpha);
}

// 剑带起来的一道弧，贴着剑，平涂两层。只是划过去的影子，要看得穿，画实了就像剑上长了个镰刀头
function drawSwath(g, { outer, inner }) {
  const shown = g.globalAlpha;
  const layer = (depth, color, alpha) => {
    g.beginPath();
    for (const [i, [x, y]] of outer.entries()) g[i ? "lineTo" : "moveTo"](x, y);
    for (let i = outer.length - 1; i >= 0; i--) g.lineTo(lerpTo(outer[i][0], inner[i][0], depth), lerpTo(outer[i][1], inner[i][1], depth));
    g.closePath(); g.globalAlpha = shown * alpha; g.fillStyle = color; g.fill();
  };
  g.save(); layer(1, SWATH, 0.3); layer(0.3, SWATH_EDGE, 0.55); g.restore();
}

function drawWeapon(g, anim, light, bloom, t, pos, angle, hand = 0, optsOverride = null) {
  const { rig } = anim;
  if (!bloom && !optsOverride && rig.smear) { // 整面盾扫过来的路
    const { hand: from, angle: start, power } = rig.smear;
    for (const [k, alpha] of [[0.25, 0.14], [0.6, 0.3]]) paintWeaponOnce(g, anim, light, false, t, [lerpTo(from[0], pos[0], k), lerpTo(from[1], pos[1], k)], start + Math.atan2(Math.sin(angle - start), Math.cos(angle - start)) * k, hand, alpha * power);
  }
  if (!bloom && !optsOverride) drawGhosts(g, anim, light, t, hand, false);
  if (!bloom && !hand && !optsOverride && !rig.ghosts && Math.abs(rig.angVel) > 8.5 && rig.swingPeak > 0.15) {
    const lag = Math.max(-0.34, Math.min(0.34, -rig.angVel * 0.011));
    paintWeaponOnce(g, anim, light, false, t, pos, angle + lag * 1.45, hand, 0.14 * rig.swingPeak);
    paintWeaponOnce(g, anim, light, false, t, pos, angle + lag * 0.72, hand, 0.28 * rig.swingPeak);
  }
  paintWeaponOnce(g, anim, light, bloom, t, pos, angle, hand, 1, optsOverride);
}

// 鞘口 / 挂扣 / 拳套对撞处的微妙初拔就绪星芒（无多余大卡片，克制高级）
function drawSocketGlint(g, pos, scale, color, t) {
  const pulse = 0.72 + Math.sin(t * 7.5) * 0.28;
  g.save();
  g.translate(pos[0], pos[1]);
  g.scale(scale * pulse, scale * pulse);
  ink(g, READY_STAR, color);
  g.scale(0.52, 0.52);
  ink(g, READY_STAR, "#ffffff");
  g.restore();
}

function drawBody(g, game, anim, bloom) {
  const { pose, pal, rig, aim, weaponId } = anim, p = anim.player = game.player;
  const character = characterStore.getActive(), eq = game.world?.gear?.getEquipped?.();
  const accent = pal.skinId === "kage_cyan" ? character.accent : pal.skin.accentHex;
  const flash = p.hitFlash > 0 || (p.invuln > 0 && Math.floor(game.time * 24) % 2 === 0);
  const light = flash ? "#ffffff" : p.energy >= 100 ? GOLD : accent;
  const ribbon = eq?.cloak && eq.cloak.id !== "cloak_indigo" ? eq.cloak.ribbon :
    character.id === "yuki" ? "#cab6ff" : character.id === "shura" ? "#ef1c41" : "#ff3656";
  const t = game.time;
  const sh = rig.sheathe;
  const socket = rig.socket;

  const armed = !p.chainsawThrown
    && !(weaponId === "lance" && p.lanceThrow && p.lanceThrow.state !== "held")
    && !(weaponId === "hammer" && p.hammerState?.thrownHammer)
    && !(weaponId === "anchor" && (p.anchorState?.plant || p.anchorState?.hook));

  const scale = FIGURE_SCALE * pose.scale;
  const own = rig.hold.off === "own";
  const swapPunch = own && rig.punch && !sh?.inSocket && sh?.phase !== "stowed";

  const mainGoal = swapPunch ? [lerpTo(3, -1, rig.relaxed) + 4, -2] : rig.hand;
  const mainAngle = swapPunch ? aim + 0.25 : rig.angle;
  const mainIK = solveArm(MAIN_SHOULDER, mainGoal, 1);
  const mainWrist = mainIK.end;

  const offGoal = swapPunch ? rig.hand : computeOffTarget(rig, mainWrist, mainAngle);
  const offAngle = rig.guns && sh?.phase !== "stowed" ? lerpTo(aim - rig.guns[1] * 0.42, rig.hold.rest, rig.relaxed) : rig.hold.shield && (rig.hold.wrist || sh?.phase !== "stowed") ? (swapPunch ? rig.angle : lerpTo(aim, 0.2, rig.relaxed * (1 - Math.min(1, rig.shieldOut)))) : own
    ? (swapPunch ? rig.angle : sh?.phase === "stowed" ? mainAngle : lerpTo(aim + rig.hold.guard + 0.42, (rig.hold.runAngle ?? rig.hold.rest) + 0.52, rig.relaxed))
    : mainAngle;
  const offIK = solveArm(NEAR_SHOULDER, offGoal, 1);
  const offWrist = offIK.end;

  const inSocket = !!(armed && sh?.inSocket);
  const inBackSocket = inSocket && socket.kind === "back";
  const inScabbard = inSocket && (socket.kind === "scabbard" || socket.kind === "twin_scabbard");

  const behindHead = !inSocket && (rig.shouldered || Math.sin(mainAngle) < (rig.hold.shoulderCarry ? -0.35 : -0.62));

  const weapon = () => {
    if (!armed || inSocket) return;
    drawWeapon(g, anim, light, bloom, t, mainWrist, mainAngle, 0);
  };
  const second = () => {
    if (rig.hold.wrist) {
      if (!bloom) {
        g.save();
        g.translate(...offWrist); g.rotate(offAngle); g.scale(0.62, 0.58);
        WEAPON_ART.swordshield(g, t, light, { hand: 1 });
        g.restore();
      }
      return;
    }
    if (!armed || !own || inSocket) return;
    drawWeapon(g, anim, light, bloom, t, offWrist, offAngle, 1);
  };
  const skull = () => {
    g.save();
    g.translate(3, -22 + pose.hatLift);
    g.rotate(pose.hatTilt + aim * 0.16);
    g.scale(0.93, 0.93);
    head(g, character, eq?.hat, light, bloom, flash);
    g.restore();
  };

  g.save();
  g.lineJoin = "round";
  g.globalAlpha *= pose.alpha;
  g.scale(scale * pose.turn * pose.scaleX, scale);
  g.rotate(pose.downRot);

  const hipY = -1 + pose.bobY * 0.7;
  if (!bloom) {
    drawLeg(g, [4, hipY], rig.feet[1], light, true, eq?.relic?.boot);
    drawLeg(g, [-4, hipY + 0.5], rig.feet[0], light, false, eq?.relic?.boot);
  }
  g.translate(0, pose.bobY - 5);
  g.rotate(pose.bodyRot);

  if (!bloom) { drawSpirit(g, p, character.id, t); mantle(g, pose, pal, character, ribbon, light, p, anim.face); }

  if (!bloom && armed && weaponId === "flyswords") drawHovering(g, readyCount(p), { aim, relaxed: sh?.phase === "stowed" ? 1 : rig.relaxed, t, light, spin: p.swordArray?.spin || 0 });

  // 背挂兵器（位于披风之上、躯干之后，走路时斜背在背后气势十足！）
  if (inBackSocket) {
    drawWeapon(g, anim, light, bloom, t, sh.socketBlendPos || socket.pos, sh.socketBlendAngle ?? socket.angle, 0, {
      stowed: sh.stowedLook,
      extract: 1,
      collapse: sh.collapse,
      scaleMul: 1,
      noFlip: true,
    });
  }

  if (!bloom && armed) { if (rig.swath) drawSwath(g, rig.swath); drawGhosts(g, anim, light, t, 0, true); }
  if (rig.underBody) weapon(); // 剑躺在身后更远的地方，先画
  if (!bloom) {
    if (armed) sheath(g, rig.hold.sheath || (eq?.relic?.sheath && "katana"), pal.scabbard);
    torso(g, pal, character, ribbon, light, eq?.relic?.core, eq?.relic?.core && p.energy >= ultNeed(game));
  }

  // 入鞘/出鞘中的太刀或双刃（紧贴腰鞘口，刃身随 clipLen 严格只在鞘口前方显露！）
  if (inScabbard) {
    if (socket.kind === "scabbard") {
      drawWeapon(g, anim, light, bloom, t, sh.socketBlendPos || socket.gripPos, socket.inAngle, 0, {
        stowed: sh.stowedLook,
        extract: sh.extract,
        clipLen: sh.clipLen ?? 0,
        noFlip: true,
      });
    } else {
      const slide = sh.clipLen ?? (sh.extract * 16);
      const p0 = [socket.gripPos[0] + Math.cos(socket.outAngle) * slide, socket.gripPos[1] + Math.sin(socket.outAngle) * slide];
      const p1 = [socket.offPos[0] + Math.cos(socket.outAngle) * slide, socket.offPos[1] + Math.sin(socket.outAngle) * slide];
      drawWeapon(g, anim, light, bloom, t, p1, socket.inAngle, 1, { stowed: sh.stowedLook, extract: sh.extract, clipLen: slide, noFlip: true });
      drawWeapon(g, anim, light, bloom, t, p0, socket.inAngle, 0, { stowed: sh.stowedLook, extract: sh.extract, clipLen: slide, noFlip: true });
    }
  }

  // 副手与第二件兵器
  if (!bloom) drawArm(g, NEAR_SHOULDER, offWrist, pal, 1, false, offIK);
  const shieldFirst = rig.hold.shield && rig.shieldOut > 0.4; // 举着的盾在最外面，最后画
  if ((own || rig.hold.wrist) && !shieldFirst) second();
  if (!bloom) shoulderGuard(g, pal, light, cracks(p));

  if (behindHead && !rig.underBody) weapon();
  if (!bloom) drawArm(g, MAIN_SHOULDER, mainWrist, pal, 1, false, mainIK);
  skull();
  if (!behindHead && !rig.underBody) weapon();
  if (shieldFirst) second();

  // 拳头（重拳自带机械拳套不叠拳头；其余兵器拳头严密锁死在 IK 手腕）
  if (!bloom && rig.hold.move !== "punch") {
    drawFist(g, mainWrist, inSocket ? 0.4 : mainAngle);
    if (!rig.hold.wrist) drawFist(g, offWrist, own && !inSocket ? offAngle : (inSocket ? 0.5 : mainAngle));
  }

  // 初拔就绪微光 & 出鞘/对撞/锁扣高光星芒
  if (armed && sh) {
    const sparkAmt = sh.clashSpark || 0;
    if (sparkAmt > 0.08) {
      const sparkPos = socket.kind === "scabbard" ? socket.mouth
        : socket.kind === "twin_scabbard" ? socket.mouth0
        : socket.kind === "sleeve" ? socket.clashMain
        : socket.reachHand || mainWrist;
      drawSocketGlint(g, sparkPos, (bloom ? 1.8 : 1.35) * sparkAmt, GOLD, t);
    } else if (sh.phase === "stowed" && sh.firstDrawReady) {
      const readyPos = socket.kind === "scabbard" ? socket.mouth
        : socket.kind === "twin_scabbard" ? socket.mouth0
        : socket.kind === "sleeve" || socket.kind === "drag" ? mainWrist
        : socket.pos || [-4, -6];
      drawSocketGlint(g, readyPos, bloom ? 0.95 : 0.62, light, t);
    }
  }
  g.restore();
}

// ground：连脚下的影子和体力格一起画。剪影里不要
export function drawRonin(g, game, bloom, ground = !bloom) {
  const p = game.player, anim = computeHeroAnim(game, p, game.time);
  const { pose } = anim;
  g.save();
  g.translate(p.x + pose.offsetX, p.y + pose.offsetY);
  if (ground) {
    const y = 25;
    g.save();
    g.translate(0, y);
    g.scale(1, 0.3);
    const shade = g.createRadialGradient(0, 0, 2, 0, 0, 51);
    shade.addColorStop(0, "#010412ed");
    shade.addColorStop(0.6, "#0104129a");
    shade.addColorStop(1, "#01041200");
    g.fillStyle = shade;
    g.fillRect(-51, -51, 102, 102);
    g.restore();
    const grow = p.stamina < p.maxDashes ? 1.45 : 1; // 体力没满时放大一点，用掉多少看得清
    if (pose.state !== "down") for (let i = 0; i < p.maxDashes; i++) {
      g.save();
      g.translate((i - (p.maxDashes - 1) / 2) * 17 * grow, y + 13);
      g.scale(grow, grow);
      ink(g, "M-6 -1L8 -1L5 2H-9Z", p.winded ? "#8d3244" : "#52617d", BLACK, 1.3);
      const left = Math.max(0, Math.min(1, (p.stamina ?? p.dashes) - i)); // 一格是一段体力，跑步时慢慢缩短
      if (left > 0) { g.beginPath(); g.rect(-9, -2, 17 * left, 5); g.clip(); ink(g, "M-6 -1L8 -1L5 2H-9Z", left < 1 ? "#2fb4c8" : "#53faff"); }
      g.restore();
    }
  }
  if (p.parryActive > 0) {
    g.save();
    g.rotate(p.aimAngle);
    const radius = 42;
    g.beginPath(); g.arc(0, 0, radius, -1.35, 1.35);
    g.strokeStyle = GOLD; g.lineWidth = bloom ? 9 : 5; g.stroke();
    g.strokeStyle = ICE; g.lineWidth = 1.6; g.stroke();
    g.translate(radius, 0);
    ink(g, "M-6 0L0 -11L7 0L0 11Z", ICE, GOLD, 2);
    g.restore();
  }
  if (!bloom && !(p.parryActive > 0) && (raised(p) || game.weapon.isGuarding?.(game))) {
    const strong = p.guard.value / 100, tremble = strong < 0.4 ? Math.sin(game.time * 60) * 1.6 : 0; // 快撑不住时刀在抖
    g.save();
    g.rotate(p.aimAngle);
    const half = raised(p) ? BUCKLER.arc : game.weapon.guardArc || 1.05; // 盾画多宽就挡多宽
    g.beginPath(); g.arc(tremble, 0, 40, -half, half);
    g.strokeStyle = strong < 0.4 ? "#ff4d67" : ICE; g.lineWidth = 1.6 + strong * 3; g.globalAlpha *= 0.45 + strong * 0.4; g.stroke();
    g.restore();
  }
  if (p.plungeZ > 0) g.translate(0, -p.plungeZ);
  if (p.lowSliding) {
    const slideFace = (p.lowSlideDirX ?? Math.cos(p.aimAngle || 0)) >= 0 ? 1 : -1;
    g.translate(0, 7);
    g.rotate(slideFace * -0.26);
    g.scale(1.16, 0.70);
  }
  drawBody(g, game, anim, bloom);
  g.restore();
}

// 单独画主角（标题页用）：脚底在原点，面朝左，慢慢呼吸。用替身，不碰正在玩的主角
const figures = new WeakMap();
export function drawHeroFigure(g, game, time) {
  if (!figures.has(game)) {
    figures.set(game, { ...game._makePlayer(), x: 0, y: 0, vx: 0, vy: 0, scarf: [], maxDashes: 0, aimAngle: Math.PI + 0.62, bladeSide: 1 });
  }
  const player = figures.get(game);
  const stage = Object.create(game, { player: { value: player }, world: { value: null }, time: { value: time } });
  g.save();
  g.translate(0, -29);
  drawBody(g, stage, computeHeroAnim(stage, player, time), false);
  g.restore();
}

// 冲刺单帧剪影残影
const dashFrames = new WeakMap();
export function dashSilhouette(game, color) {
  const p = game.player, last = dashFrames.get(game), same = last && last.player === p && last.color === color;
  if (same && last.at === game.time) return last.canvas; // 同一刻要好几个残影（幻影一次追上一群人），姿势都一样，画一遍就够
  if (same && p.dashTimer > 0 && p.dashTimer <= last.remaining) {
    last.remaining = p.dashTimer;
    return last.canvas;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 240;
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.translate(120, 120);
  ctx.scale(0.625, 0.625);
  const anim = computeHeroAnim(game, p, game.time);
  if (game.weapon.id === "daggers" && !p.dashTimer) anim.pose.turn = anim.face;
  drawBody(ctx, game, anim, false);
  ctx.restore();
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 240, 240);
  dashFrames.set(game, { player: p, remaining: p.dashTimer, at: game.time, canvas, color });
  return canvas;
}
