// Poster art in local, unscaled coordinates. The weapon's grip is always (0, 0).
// Shared by the rooftop, the roster and the weapon inspection view.
import { ink } from "./combat-art.js";

const INK = "#070916", STEEL = "#52607e", BLUE = "#29324e";
const RIM = "#a9c1d7", WHITE = "#f2feff", GOLD = "#efbb6e";
const RED = "#ef224a", SHADE = "#871338";

function brush(c) {
  return {
    block: (path, color, weight = 6) => ink(c, path, color, INK, weight),
    fill: (path, color) => ink(c, path, color),
    edge: (path, color, weight = 2) => ink(c, path, null, color, weight),
  };
}

// The armory displays the same forged surfaces, runes and grip as the main illustration.
export const mounts = {
  katana:    { angle: -1.99, scale: 1, center: 185, length: 715 },
  daggers:   { angle: -2.06, scale: 1, center: 94, length: 462 },
  lance:     { angle: -1.88, scale: 0.82, center: 139, length: 1000 },
  scythe:    { angle: -2.10, scale: 0.83, center: 130, length: 905 },
  gauntlets: { angle: -2.52, scale: 1, center: 0, length: 360 },
  chakram:   { angle: -2.08, scale: 0.88, center: 161, length: 558 },
  anchor:    { angle: -2.06, scale: 0.80, center: 165, length: 910 },
  bow:       { angle: -2.85, scale: 0.83, center: 0, length: 900 },
  hammer:    { angle: -2.04, scale: 0.77, center: 130, length: 880 },
  whipsword: { angle: -2.06, scale: 0.74, center: 236, length: 930 },
  flyswords: { angle: -2.3, scale: 0.9, center: 0, length: 620 },
  pistols:   { angle: -2.6, scale: 0.92, center: 70, length: 640 },
  bulwark:   { angle: -1.9, scale: 0.9, center: 0, length: 620 },
  swordshield: { angle: -2.3, scale: 0.92, center: 150, length: 760 },
  greatsword: { angle: -2.02, scale: 0.76, center: 214, length: 1010 },
  chainsaw:  { angle: -1.99, scale: 0.9, center: 170, length: 766 },
};

// part：剑盾的左右手各拿一样，"sword"、"shield" 只画其中一件；不写就一起画
export function drawRelic(c, id, light, part = "") {
  c.save();
  c.lineJoin = "round";
  const { block, fill, edge } = brush(c);
  const haft = (x, length, width = 28) => {
    c.fillStyle = BLUE; c.strokeStyle = INK; c.lineWidth = 6;
    c.fillRect(x, -width / 2, length, width); c.strokeRect(x, -width / 2, length, width);
    c.fillStyle = RIM; c.fillRect(x, -width / 2, length, 4);
    c.fillStyle = INK; c.fillRect(x, 4, length, 6);
    c.fillStyle = GOLD; c.fillRect(x, -width / 2 - 3, 11, width + 6);
    for (let i = -72; i < 62; i += 19) {
      c.save(); c.translate(i, 0);
      fill("M-6 -13L11 0L-6 13L0 0Z", STEEL);
      edge("M-6 -13L11 0L-6 13", INK, 4);
      c.restore();
    }
  };
  const crest = (x, y, size) => {
    c.save(); c.translate(x, y); c.scale(size, size);
    block("M-24 0L0 -19L24 0L0 19Z", GOLD, 4);
    fill("M-15 0L0 -13L15 0L0 13Z", INK);
    fill("M-9 0L0 -8L9 0L0 8Z", light);
    fill("M-9 0L0 -8V0Z", WHITE);
    c.restore();
  };
  const mirror = draw => {
    c.save(); draw(); c.scale(1,-1); draw(); c.restore();
  };
  if (id === "katana" || id === "daggers") {
    const short = id === "daggers";
    haft(short ? -104 : -131, short ? 198 : 229, 29);
    c.save(); c.translate(83, 0);
    block("M-9 -55L8 -61L17 -34L12 11L18 41L0 54L-13 24Z", GOLD, 7);
    fill("M-7 -55L8 -60L4 -13L-8 -8Z", "#fff4bf");
    if (short) {
      block("M12 -19L123 -33L150 -21L227 -37L294 -11L173 23L63 27L11 17Z", STEEL);
      fill("M24 1L130 -15L166 -5L294 -11L174 21L58 23Z", light);
      fill("M21 13L175 14L294 -11L168 25L53 26Z", WHITE);
      fill("M23 -14L116 -28L101 -16Z", RIM);
    } else {
      block("M12 -17Q249 -21 486 -83L446 -36Q249 11 12 18Z", "#626e88");
      fill("M17 -13Q301 -35 486 -83L445 -55Q250 -9 17 1Z", "#a5bfd0");
      fill("M16 0Q240 -7 486 -83L446 -36Q231 13 14 18Z", light);
      fill("M16 13Q258 1 448 -46L486 -83L446 -36Q235 16 15 19Z", WHITE);
      edge("M52 -11Q209 -18 391 -59", WHITE, 2.7);
      fill("M200 -8L248 -22L215 5L177 7Z", "#ffffff80");
      fill("M337 -35L352 -41L323 -16L313 -15Z", WHITE);
    }
    block("M14 -19H50L45 19H14Z", GOLD, 3.5);
    fill("M20 -14H46L30 -5H20Z", WHITE);
    edge("M-5 -37V-19M4 26L6 38", INK, 4);
    c.restore();
  } else if (id === "lance") {
    haft(-323, 754);
    block("M290 -19L379 -26L341 -74L492 -41L631 0L452 46L354 74L388 25L290 19Z", BLUE);
    mirror(() => {
      fill("M345 -71L464 -43L399 -44L381 -30Z", RIM);
      fill("M365 -62L414 -49L386 -46Z", light);
      edge("M-285 -5L-90 -5M79 -5L304 -5", light, 5);
      block("M299 -22H323L337 -12H293Z", GOLD, 3);
    });
    block("M349 0L438 -34L631 0L438 34Z", light);
    fill("M358 0L444 -28L631 0Z", WHITE);
    fill("M443 5L600 0L450 21Z", STEEL);
    crest(406,0,1);
  } else if (id === "scythe") {
    haft(-259, 755, 31);
    block("M391 -4L446 -25L481 -128L508 -54L522 -97L504 4Q471 132 213 230Q391 100 389 33L345 12Z", "#391b3d");
    fill("M402 6L477 -80L465 -20L487 -33L438 55L411 48L329 139L397 42Z", "#b73661");
    fill("M481 -126L508 -54L501 -23L474 -9L495 -56Z", RIM);
    fill("M404 31Q400 105 213 230Q380 151 438 70L416 84L441 42Z", light);
    edge("M402 21Q385 110 213 230", WHITE, 6);
    edge("M-221 0H-90M74 0H381", light, 4);
    crest(432,0,1.8);
  } else if (id === "bow") {
    mirror(() => {
      block("M-19 0L-14 -66L-100 -191L-82 -220L-145 -349L-53 -259L-58 -292L14 -123L27 -21L17 0Z", STEEL);
      fill("M-95 -193L-82 -220L-141 -344L-46 -209L-54 -186L2 -66Z", light);
      fill("M-15 -43L-8 -78L-70 -207L-53 -187L20 -65L13 -29Z", WHITE);
      edge("M-136 -337L-194 0", light, 4);
      crest(-55,-177,0.75);
    });
    c.save(); c.rotate(Math.PI / 2); haft(-75, 150); c.restore();
    edge("M-194 0H225", WHITE, 5);
    fill("M255 0L184 -22L200 0L184 22Z", light);
  } else if (id === "anchor") {
    haft(-177, 581);
    for (let i = 100; i < 353; i += 45) {
      c.save(); c.translate(i, 0);
      edge("M-24 -11H19L27 0L19 11H-24L-31 0Z", RIM, 7);
      c.restore();
    }
    mirror(() => {
      block("M280 1L359 -31L425 -110L372 -138L515 -153L510 -48L481 -76L433 -31L408 2Z", "#375276");
      fill("M375 -137L515 -153L466 -120L427 -110Z", WHITE);
      fill("M311 0L439 -53L482 -100L514 -149L490 -73L480 -80L417 0Z", light);
    });
    crest(376,0,2.45);
  } else if (id === "whipsword") {
    haft(-160, 236, 30);
    block("M-192 0L-160 -30L-132 0L-160 30Z", GOLD, 7);
    fill("M-182 -2L-160 -22L-140 -2Z", "#fff4bf");
    edge("M92 0Q210 -34 330 -14T560 -70", GOLD, 9); // 串着刀片的索
    for (const [x, y, r, k] of [[132, -8, -0.12, 1.1], [204, -20, -0.16, 1.06], [276, -22, 0.02, 1.02], [346, -20, -0.08, 0.98], [414, -36, -0.3, 0.94]]) {
      c.save(); c.translate(x, y); c.rotate(r); c.scale(k, k);
      block("M-42 -26L18 -42L52 0L18 42L-42 26L-22 0Z", STEEL, 7);
      fill("M-32 -20L16 -33L40 -2H-14Z", RIM);
      fill("M-10 -5H26L36 0L26 5H-10Z", light);
      c.restore();
    }
    c.save(); c.translate(510, -72); c.rotate(-0.42); // 龙首
    block("M-46 -26L22 -48L142 0L22 48L-46 26L-20 0Z", STEEL, 8);
    fill("M-34 -20L20 -37L114 -3L-12 -2Z", RIM);
    fill("M-6 -6L34 -14L92 0L34 14L-6 6Z", light);
    fill("M-6 -6L34 -14L92 0L20 -3Z", WHITE);
    block("M-46 -26L-88 -62L-20 -42ZM-46 26L-88 62L-20 42Z", GOLD, 6);
    edge("M-38 -26L22 -44L132 -3", WHITE, 4);
    c.restore();
    block("M62 -58L100 -38L90 0L100 38L62 58L74 0Z", GOLD, 7);
    fill("M68 -46L90 -34L82 -4L76 -10Z", "#fff4bf");
    crest(80, 0, 1.2);
  } else if (id === "flyswords") {
    const sword = glow => {
      haft(-196, 96, 20);
      block("M-222 0L-196 -24L-172 0L-196 24Z", GOLD, 6);
      block("M-88 -28L120 -34L232 0L120 34L-88 28Z", STEEL, 8);
      fill("M-78 -20L118 -26L204 -2H-78Z", RIM);
      fill("M-70 -6H120L160 0L120 6H-70Z", glow);
      block("M-112 -66L-70 -44L-80 0L-70 44L-112 66L-98 0Z", GOLD, 7);
      fill("M-104 -54L-80 -42L-88 -6L-96 -14Z", "#fff4bf");
      edge("M-76 -24L119 -30L214 -3", WHITE, 4);
    };
    if (part === "token") { // 手里的剑令
      block("M-40 -58L118 -74L190 0L118 74L-40 58L-78 0Z", BLUE, 8);
      fill("M-26 -40L108 -54L156 0L108 54L-26 40L-50 0Z", GOLD);
      fill("M-26 -40L108 -54L116 -44L-14 -28L-38 0L-50 0Z", "#fff4bf");
      block("M4 -22H98L124 0L98 22H4Z", light, 5);
      fill("M4 -22H98L104 -16H10Z", WHITE);
    } else if (part === "fan") { // 悬在身后的几把，朝同一个方向
      for (const [x, y, k] of [[-40, -196, 0.9], [44, -66, 1], [-20, 74, 1.02], [-250, -300, 0.86]]) { c.save(); c.translate(x, y); c.scale(k, k); sword(light); c.restore(); }
    } else for (const [x, y, r, k] of [[-60, 150, 0.42, 0.86], [0, 0, 0, 1.12], [-60, -150, -0.42, 0.86]]) { c.save(); c.translate(x, y); c.rotate(r); c.scale(k, k); sword(light); c.restore(); }
  } else if (id === "pistols") {
    const gun = glow => { // 枪管朝 +x，握把朝 +y
      block("M-44 14L42 14L26 128L-66 114Z", BLUE, 7);
      edge("M-34 40L32 44M-40 68L26 74M-46 96L20 104", GOLD, 7);
      block("M-86 -78L252 -86L312 -62V6L248 24H78L48 50H-54L-98 0Z", STEEL, 9);
      fill("M-76 -68L250 -76L298 -58L240 -48H-70Z", RIM);
      fill("M-70 -48L240 -48L298 -58L300 -40L236 -30H-74Z", "#7f90b4");
      block("M92 -34H284V0H92Z", INK, 4);
      fill("M100 -27H278V-7H100Z", glow);
      fill("M100 -27H278V-20H100Z", WHITE);
      block("M290 -70L344 -56V2L290 16Z", GOLD, 7);
      fill("M298 -60L336 -50V-34L298 -36Z", "#fff4bf");
      block("M-112 -86L-66 -112L-40 -80L-82 -44Z", GOLD, 6);
      c.save(); c.translate(14, -22); c.scale(1.5, 1.5); block("M-24 0L0 -19L24 0L0 19Z", GOLD, 4); fill("M-15 0L0 -13L15 0L0 13Z", INK); fill("M-9 0L0 -8L9 0L0 8Z", glow); fill("M-9 0L0 -8V0Z", WHITE); c.restore();
      edge("M-72 -74L248 -82L306 -60", WHITE, 4);
    };
    if (!part) { // 工坊大图：两把交叉
      c.save(); c.translate(56, -96); c.rotate(0.62); c.scale(0.8, 0.8); gun("#8fdcff"); c.restore();
      c.save(); c.translate(-40, 66); c.rotate(-0.14); c.scale(0.92, 0.92); gun(light); c.restore();
    } else { c.save(); c.scale(1, -1); c.translate(4, -62); gun(part === "off" ? "#ff8fb0" : light); c.restore(); }
  } else if (id === "bulwark") {
    c.save(); if (!part) c.rotate(0.95);
    block("M-120 -262L20 -300L150 -262L196 -90L200 74L150 222L24 300L-112 236L-164 72L-168 -92Z", BLUE, 13);
    block("M-104 -234L20 -268L132 -234L170 -84L174 68L130 202L22 268L-96 212L-138 66L-142 -86Z", STEEL, 7);
    fill("M-104 -234L20 -268L132 -234L120 -222L20 -246L-88 -216L-122 -80L-142 -86Z", RIM);
    fill("M-142 -86L-122 -80L-118 62L-82 196L-96 212L-138 66Z", "#7f90b4");
    block("M-78 -190L20 -214L108 -188L140 -76L142 60L106 176L20 230L-74 184L-106 58L-110 -76Z", "#34426e", 5);
    fill("M-106 58L-46 -58L-18 -16L34 -120L78 -30L98 -58L141 40L142 60L106 176L20 230L-74 184Z", "#7f97ee"); // 山
    fill("M34 -120L78 -30L60 -8L38 -46L22 -20L8 -60ZM-46 -58L-18 -16L-34 6L-50 -18L-66 -8Z", WHITE);
    fill("M34 -120L78 -30L98 -58L141 40L142 60L106 176L40 60Z", "#5f76cf");
    edge("M-150 -132L176 -142M-146 126L172 118", GOLD, 15);
    edge("M-150 -137L176 -147", "#fff4bf", 4);
    for (const [x, y] of [[-126, -134], [-40, -137], [90, -140], [156, -142], [-122, 125], [-30, 122], [90, 120], [152, 118]]) { c.save(); c.translate(x, y); block("M-9 0L0 -9L9 0L0 9Z", "#fff0c4", 4); c.restore(); }
    c.save(); c.translate(18, -176); c.scale(1.7, 1.7); block("M-24 0L0 -19L24 0L0 19Z", GOLD, 4); fill("M-15 0L0 -13L15 0L0 13Z", INK); fill("M-9 0L0 -8L9 0L0 8Z", light); fill("M-9 0L0 -8V0Z", WHITE); c.restore();
    edge("M-100 -238L20 -271L128 -238", WHITE, 5);
    c.restore();
  } else if (id === "swordshield") {
    if (part !== "shield") {
      c.save(); if (!part) { c.translate(-40, -30); c.rotate(-0.1); }
      haft(-150, 236, 28);
      block("M-172 0L-148 -26L-122 -18V18L-148 26Z", GOLD, 6);
      block("M92 -42L430 -46L556 0L430 46L92 42Z", STEEL, 8);
      fill("M100 -32L424 -36L520 -4L100 -2Z", RIM);
      fill("M118 -9L420 -10L466 0L420 9L118 10Z", light);
      fill("M118 -9L420 -10L440 -5L122 -2Z", WHITE);
      edge("M104 -37L426 -41L540 -3", WHITE, 4);
      block("M52 -96L98 -72L84 0L98 72L52 96L64 0Z", GOLD, 7);
      fill("M60 -80L86 -62L74 -8L66 -18Z", "#fff4bf");
      c.restore();
    }
    if (part !== "sword") {
      c.save(); if (!part) { c.translate(196, 34); c.rotate(1.16); c.scale(0.94, 0.94); }
      block("M-20 -236L92 -262L188 -190L214 -36L186 134L78 282L-42 208L-98 24L-84 -128Z", "#25304d", 12);
      block("M-12 -206L86 -228L160 -168L184 -34L158 118L74 236L-28 176L-70 20L-58 -114Z", GOLD, 6);
      fill("M-12 -206L86 -228L160 -168L148 -160L84 -208L-4 -188L-44 -108L-58 -114Z", "#fff4bf");
      block("M0 -172L82 -190L138 -144L156 -32L134 106L70 194L-12 146L-46 18L-36 -100Z", "#2f8f77", 5);
      fill("M0 -172L82 -190L76 0L-46 18L-36 -100Z", "#74e6c1");
      fill("M82 -190L138 -144L156 -32L76 0Z", "#48b998");
      fill("M76 0L156 -32L134 106L70 194Z", "#1f6b59");
      fill("M-20 -132L48 -158L20 -70L-34 -40Z", "#ffffff70");
      edge("M80 -186L70 190M-44 16L154 -30", GOLD, 9);
      edge("M80 -186L74 60", "#fff4bf", 3);
      crest(76, 0, 2.9);
      c.restore();
    }
  } else if (id === "greatsword") {
    haft(-236, 300, 32);
    block("M-262 0L-232 -34L-200 -26V26L-232 34Z", GOLD, 7);
    fill("M-254 -4L-230 -28L-204 -22L-212 -4Z", "#fff4bf");
    block("M74 -84L520 -104L640 -76L742 4L632 58L524 82L74 80L104 0Z", STEEL, 9);
    fill("M86 -72L520 -92L634 -66L724 0L520 -34L112 -24Z", RIM);
    fill("M86 68L522 70L626 48L724 6L524 32L112 28Z", "#6d7b9b");
    fill("M330 -84L418 -88L372 -30L300 -28Z", "#ffffff66");
    block("M168 -20L528 -26L604 0L528 24L168 20L140 0Z", BLUE, 6);
    fill("M184 -10L524 -14L576 0L524 12L184 10L168 0Z", light);
    fill("M184 -10L524 -14L548 -7L190 -3Z", WHITE);
    edge("M88 -74L520 -95L636 -69L732 2", WHITE, 5);
    edge("M250 46L300 44M352 48L430 46", INK, 6);
    block("M30 -132L88 -108L112 -44L96 0L112 44L88 108L30 132L14 58L36 0L14 -58Z", GOLD, 8);
    fill("M38 -114L80 -96L96 -48L54 -14L34 -58Z", "#fff4bf");
    fill("M38 114L80 96L96 48L58 22L36 62Z", "#c5822f");
    crest(64, 0, 1.9);
  } else if (id === "hammer") {
    haft(-221, 720, 36);
    block("M309 -106L353 -148L509 -136L535 -74L517 27L558 93L510 159L335 149L287 83L330 8Z", STEEL, 9);
    mirror(() => {
      block("M295 -116L326 -157L519 -152L547 -113L523 -75L312 -77Z", BLUE);
      fill("M299 -116L323 -151L519 -150L452 -133L333 -133L320 -99Z", RIM);
      fill("M321 -103L491 -100L512 -118L525 -110L506 -87L335 -90Z", light);
      edge("M355 -68L387 -22M476 -67L449 -19", INK, 14);
    });
    crest(418,0,2.9);
  } else if (id === "chainsaw") {
    haft(-134, 410, 32);
    block("M182 -42L465 -53Q554 -43 517 31L487 46L182 43Z", "#56657c", 12);
    for (let i = 230; i < 494; i += 25) {
      c.save(); c.translate(i, 0);
      mirror(() => block("M0 -45L8 -66L23 -53L21 -43Z", GOLD, 3));
      c.restore();
    }
    fill("M232 -24L465 -32L496 -8L473 23L249 25Z", INK);
    fill("M266 -10L472 -14L483 0L459 9H250Z", light);
    block("M-12 -17L23 -114H147L152 -56H118L115 -84H47L22 6Z", STEEL);
    block("M44 -45L93 -76L213 -61L248 -18L202 51H77Z", "#c14634");
    edge("M100 -55L73 1M126 -49L97 9M150 -47L123 16", INK, 11);
    crest(188,-5,1.25);
  } else if (id === "chakram") {
    c.translate(161, 0);
    c.beginPath(); c.arc(0,0,153,0,Math.PI*2);
    c.strokeStyle = INK; c.lineWidth = 48; c.stroke();
    c.strokeStyle = STEEL; c.lineWidth = 29; c.stroke();
    c.strokeStyle = light; c.lineWidth = 9; c.stroke();
    for (let i=0;i<4;i++) {
      block("M-20 -126L63 -160L129 -144L173 -159L114 -180L29 -206L-74 -193L-139 -121Z", BLUE);
      fill("M-136 -125L-75 -192L28 -202L152 -164L10 -185L-74 -174Z", light);
      edge("M-134 -126L-74 -191L29 -204", WHITE, 4);
      crest(0,-160,1.15); c.rotate(Math.PI/2);
    }
  } else {
    block("M-118 -78L-51 -72L-8 -115L81 -102L112 -64L94 80L28 99L-43 64L-123 58Z", STEEL, 10);
    fill("M-116 -73L-43 -60L4 -108L68 -96L35 -59L-25 -30L-84 -40Z", RIM);
    block("M-101 -35H1L29 14L-33 56L-96 44Z", BLUE);
    for (let i = 0; i < 4; i++) {
      c.save(); c.translate(47, -80 + 42*i);
      block("M0 -18L58 -14L63 9L0 18L-18 5Z", "#cf6033");
      fill("M50 -13L61 -10L63 9L40 12Z", light); c.restore();
    }
    crest(-40,2,1.7);
  }
  c.restore();
}

function helmet(c, kind, light, alloy) {
  const { block, fill, edge } = brush(c);
  // Recess the mask underneath the brim. The light follows the two cheek planes.
  block("M283 182L316 112L464 116L521 212L472 319L404 384L335 375L285 308L273 239Z", "#101424", 10);
  fill("M282 257L324 285L436 229L393 310L341 367L291 308Z", "#28324b");
  block("M286 270L315 279L391 245L434 235L374 334L335 367L291 309Z", BLUE, 5);
  fill("M290 279L319 292L380 260L342 308L310 302Z", "#8494af");
  fill("M293 286L313 294L337 289L321 299L310 297Z", WHITE);
  fill("M295 302L331 316L388 272L344 324L336 356Z", "#10172e");
  fill("M340 354L400 262L371 326Z", STEEL);
  edge("M301 315L328 333M308 326L327 340M316 338L326 346", STEEL, 3);
  fill("M284 260L286 296L277 272L281 249L320 246Z", light);
  block("M389 269L425 172L497 161L491 260L427 314L412 290L379 327Z", alloy, 6);
  fill("M407 253L428 191L470 179L443 243L414 273Z", STEEL);
  fill("M424 193L462 183L432 199L415 239Z", RIM);
  fill("M420 268L446 251L461 194L472 192L452 256L426 283Z", light);
  edge("M459 268L436 289M463 248L453 260", INK, 6);
  if (kind === "yuki") {
    block("M283 207L241 214L287 128Q361 45 517 95L594 67L550 186L545 263L496 338L431 349L477 254L423 197L359 175L307 190Z", "#594785", 9);
    fill("M244 213Q310 29 520 92L585 77L518 127L426 116L334 148Z", "#e3eaff");
    fill("M282 158Q347 68 502 92L393 98Z", WHITE);
    fill("M450 133L582 80L520 188L498 228L502 168Z", "#8679c5");
    fill("M247 212L319 165L369 162L448 203L478 260L425 215L359 188L306 200Z", light);
    fill("M408 214L444 220L407 390L381 426L391 304L368 352Z", "#c1c7ff");
    fill("M411 225L423 226L395 344L400 273Z", WHITE);
    fill("M368 114Q355 183 427 167Q353 205 356 142Z", GOLD);
    fill("M270 225L289 232L288 249L272 243ZM315 223L380 204L348 246L318 243Z", light);
    fill("M326 226L365 213L337 237Z", WHITE);
  } else if (kind === "shura") {
    block("M258 213L269 150L320 108L424 79L515 137L554 261L576 316L471 327L426 247L452 161L325 199Z", "#451329", 10);
    fill("M264 195L328 120L415 92L497 128L371 118Z", "#af2446");
    fill("M389 107L465 106L524 184L470 155Z", RED);
    fill("M473 181L515 160L555 296L487 275Z", "#771633");
    edge("M483 209L522 207M490 240L534 238M501 270L545 267", "#fa3b60", 8);
    block("M340 193Q236 165 209 41Q284 139 365 125Q464 82 512 11Q504 139 340 193Z", "#cc733a", 8);
    fill("M220 69Q291 141 364 125Q448 97 506 29L465 94L348 174Z", "#ffe2a2");
    edge("M226 72Q292 143 357 130", WHITE, 4);
    block("M288 174L333 98L389 149L343 214Z", RED);
    fill("M332 108L343 205L304 172Z", "#ff7891");
    fill("M311 168L333 142L358 160L333 183Z", light);
    fill("M265 221L403 194L328 246L279 241Z", light);
    fill("M276 224L374 205L299 231Z", WHITE);
  } else {
    // Lacquered kasa. Individual ribs end on the lower chamfer.
    block("M101 260L313 103L415 73L671 183L524 224L341 220Z", "#12182d", 10);
    fill("M112 252L324 102L410 77L353 132L274 172Z", "#61738c");
    fill("M121 247L319 102L411 77L351 106Z", WHITE);
    fill("M231 203L381 96L332 177L254 210L293 177Z", "#263753");
    fill("M389 88L362 175L326 200L376 103ZM415 84L569 164L506 157Z", STEEL);
    fill("M415 80L660 182L585 161L513 126Z", RIM);
    fill("M392 94L423 169L381 182Z", "#455370");
    edge("M174 224L372 100M389 95L323 183M408 101L476 164M423 92L541 150", RIM, 3);
    edge("M192 215L331 125M387 115L344 175M491 141L506 152", WHITE, 3.2);
    block("M106 258Q350 152 668 181L543 209L344 216Z", "#15253b", 7);
    fill("M107 258Q329 163 662 181L564 193L392 202Z", light);
    fill("M124 251Q329 174 593 179L474 184L269 221Z", WHITE);
    block("M354 95L393 51L440 77L404 117Z", GOLD, 7);
    fill("M393 57L399 99L363 95Z", "#fff5cf");
    fill("M394 60L431 78L404 111Z", "#ce7842");
    fill("M278 233L416 207L363 247L315 257Z", light);
    fill("M295 234L400 215L350 236Z", WHITE);
    fill("M476 199L499 194L481 305L445 354L459 288Z", light);
    edge("M482 208L468 283", WHITE, 4);
  }
  // Specular glint on the visor.
  c.save(); c.translate(308,232); c.rotate(-0.22);
  fill("M-86 0L-5 -2L0 -16L3 -2L73 0L4 2L0 15L-4 2Z", WHITE);
  c.restore();
}

function streamers(c, ribbon, shine) {
  const { block, fill, edge } = brush(c);
  block("M423 351C633 354 693 125 925 163L858 191Q972 179 1096 293C854 191 807 319 671 369Q508 440 413 386Z", SHADE, 8);
  fill("M483 352C633 319 708 121 920 165L833 196Q980 195 1075 282Q900 198 745 300Q669 355 568 365Z", ribbon);
  fill("M524 340C657 276 733 141 916 165L821 190L862 174Q769 179 705 233L738 214Z", shine);
  fill("M664 317Q747 257 798 216L705 309L756 290L626 353Z", SHADE);
  edge("M754 218Q829 184 925 209", shine, 3);
  block("M469 374Q623 290 790 355Q951 405 1056 344Q945 448 820 409L893 451Q655 360 484 428Z", ribbon, 6);
  fill("M560 352Q681 321 781 355Q914 407 1043 354Q931 414 763 365L802 382Z", shine);
  fill("M578 388Q689 337 777 381L686 367L613 408Z", SHADE);
}

// The silhouette extends beyond the frame on purpose. Large dark folds separate
// the luminous cutting edge from the face, hands and the trailing fabric.
export function drawPilot(c, hero) {
  const { character, skin, weapon } = hero;
  const light = skin.id === "kage_cyan" ? character.accent : skin.accentHex || character.accent;
  const alloy = skin.armorTint ? `rgb(${skin.armorTint.join(",")})` : "#25304d";
  const ribbon = character.id === "yuki" ? "#9678ff" : RED;
  const shine = character.id === "yuki" ? "#e6dcff" : "#ff9d91";
  const { block, fill, edge } = brush(c);
  c.save();
  c.lineJoin = "round";
  streamers(c, ribbon, shine);
  if (weapon.id === "flyswords") { c.save(); c.translate(150, 250); c.rotate(-2.7); c.scale(0.84, -0.84); drawRelic(c, weapon.id, light, "fan"); c.restore(); }
  // Back coat and two split tails.
  block("M395 357L562 335L854 519L1061 524L890 595L1117 718L795 681L1036 933L435 796L347 634Z", "#10172c", 10);
  fill("M544 352L836 512L1016 531L807 553L927 598L646 543Z", alloy);
  fill("M594 390L851 517L989 529L805 531Z", STEEL);
  fill("M702 486L838 538L767 527L902 580L694 553Z", "#0a1023");
  fill("M652 575L900 638L851 602L1064 700L830 651L897 712L647 625Z", BLUE);
  edge("M616 409L843 521L1010 532M653 570L853 630", light, 4);
  block("M277 674L477 620L680 701L878 954L543 1054L339 878L119 992L131 817Z", alloy, 10);
  fill("M149 819L327 708L458 745L258 828L164 933Z", STEEL);
  fill("M211 785L436 735L380 812L320 781L230 894L119 992L139 906Z", INK);
  fill("M511 731L564 696L797 883L695 843L807 960L653 927Z", STEEL);
  // Far elbow and breastplate.
  block("M347 338L284 369L159 495L175 589L253 631L356 549L431 394Z", BLUE, 9);
  fill("M166 491L278 385L221 476L188 538Z", RIM);
  fill("M184 553L271 424L302 465L204 589Z", STEEL);
  block("M309 356L429 312L553 340L678 533L569 707L326 690L245 534Z", alloy, 9);
  fill("M276 474L326 364L452 345L420 392L334 419Z", RIM);
  fill("M247 529L320 449L507 344L373 514L313 565Z", "#414d70");
  fill("M242 536L381 433L445 401L368 492L271 560Z", INK);
  fill("M308 504L370 466L346 508L311 525Z", light);
  fill("M389 572L500 412L496 510L582 522L492 666L346 656Z", "#10182d");
  edge("M309 470L382 427L408 405", WHITE, 3);
  edge("M267 572L351 599L402 521M275 598L337 620L352 615", STEEL, 6);
  block("M211 690L307 644L555 678L741 785L567 753L625 838L392 751L144 793Z", INK);
  fill("M187 765L339 690L580 725L623 773L411 733Z", BLUE);
  fill("M196 753L287 699L356 699L286 712Z", light);
  block("M269 645L469 664L592 710L570 751L400 709L247 680Z", ribbon, 7);
  fill("M249 672L445 687L567 741L349 694Z", SHADE);
  block("M338 677L380 646L436 693L382 724Z", GOLD, 6);
  fill("M381 654L423 691L372 694Z", "#fff2c4");
  // Collar and mask.
  block("M273 275L365 323L578 261L534 338L588 322L464 407L327 394Z", ribbon, 9);
  fill("M283 284L361 343L560 275L532 312L369 366Z", shine);
  fill("M295 333L402 353L546 309L464 399L324 389Z", SHADE);
  helmet(c, character.id, light, alloy);
  block("M279 329L337 367L481 319L533 299L474 383L353 412L311 401Z", ribbon, 6);
  fill("M325 396L456 366L422 389L350 408Z", SHADE);
  edge("M290 342L340 373L418 346", shine, 4);
  // Pauldron, hinged plates and side vents.
  block("M467 376L547 310L686 353L767 473L680 457L706 511L583 511L473 447Z", alloy, 10);
  fill("M473 375L552 315L683 359L742 448L622 378L553 358Z", STEEL);
  fill("M474 372L550 312L691 357L632 350L553 332L494 365Z", RIM);
  fill("M472 380L555 360L632 396L650 430L536 417L481 432Z", "#384466");
  fill("M485 397L557 380L631 407L557 391L496 411Z", WHITE);
  fill("M473 427L556 408L726 459L626 449L572 471L483 447Z", INK);
  fill("M496 426L555 418L613 435L549 432L507 440Z", light);
  block("M524 449L581 460L680 482L720 551L580 526L511 488Z", BLUE);
  fill("M542 461L680 481L693 507L628 486L542 471Z", STEEL);
  edge("M561 478L594 493M571 468L606 482M655 504L690 520", light, 4);
  // Catchlight on the far forearm. A wide blade has to cover it.
  edge("M181 517L160 492L268 381", "#fbe1ce", 3);
  // Fist at the front of the wrist; the weapon rotates around its grip only.
  const mount = mounts[weapon.id] || mounts.katana;
  const twin = weapon.id === "daggers" || weapon.id === "gauntlets" || weapon.id === "pistols", shielded = weapon.id === "swordshield";
  if (twin) {
    c.save(); c.translate(166, 532); c.rotate(-1.68); c.scale(0.8, 0.8);
    block("M-47 -37L23 -38L43 33L-30 63L-143 182L-152 93Z", alloy);
    drawRelic(c, weapon.id, light, weapon.id === "pistols" ? "off" : "");
    if (weapon.id === "daggers") {
      for (let i = -42; i < 48; i += 23) {
        c.fillStyle = STEEL; c.fillRect(i, -32, 20, 50);
        c.fillStyle = RIM; c.fillRect(i, -32, 20, 11);
      }
    }
    c.restore();
  }
  block("M589 496L659 515L610 629L431 696L317 647L348 554L500 540Z", "#11172d", 9);
  block("M339 548L474 527L608 484L617 530L560 604L411 661L322 636Z", alloy, 8);
  fill("M351 554L463 534L579 501L511 550L415 569L331 614Z", STEEL);
  fill("M355 551L453 534L516 522L451 550L363 576Z", RIM);
  fill("M364 607L437 567L587 510L560 555L485 595L408 605L385 625Z", INK);
  fill("M403 592L549 541L512 566L400 605Z", light);
  edge("M421 634L528 598L574 566M342 573L394 557", RIM, 4);
  // Steel fingers wrap across the handle, except when already inside a gauntlet.
  c.save(); c.translate(289, 601); c.rotate(mount.angle); c.scale(mount.scale, mount.scale);
  c.save();
  if (weapon.id === "scythe") c.scale(1, -1); // keep the cutting edge outside the face
  const tower = weapon.id === "bulwark"; // 双手在盾后面顶着，盾最后画
  if (!tower) drawRelic(c, weapon.id, light, shielded ? "sword" : weapon.id === "pistols" ? "main" : weapon.id === "flyswords" ? "token" : "");
  c.restore();
  if (weapon.id === "bow") c.rotate(Math.PI / 2);
  if (weapon.id !== "gauntlets" && !tower) {
    block("M-64 -39L-30 -60L44 -45L62 -11L49 45L13 74L-48 55Z", INK, 7);
    fill("M-46 18L27 11L52 -4L41 39L9 59L-42 45Z", STEEL);
    for (let i = 0; i < 4; i++) {
      c.save(); c.translate(-44 + i * 25, i === 3 ? 7 : 0);
      block("M-10 -41L1 -49L14 -39L10 4L-1 15L-11 6Z", BLUE, 3);
      fill("M-9 -37L0 -46L11 -37L10 -14L-7 -25Z", RIM);
      edge("M-8 -14L8 -9", light, 2.5); c.restore();
    }
    block("M-36 39L-6 3L34 -5L27 17L10 21L-4 51Z", STEEL, 5);
    fill("M-22 34L-6 9L26 0L13 10L-2 14Z", WHITE);
  }
  c.restore();
  if (tower) { // 盾顶在胸口以下，露出整张脸
    c.save(); c.translate(206, 700); c.rotate(0.1); c.scale(-1.02, 1.02);
    drawRelic(c, weapon.id, light, "shield"); c.restore();
  }
  if (shielded) { // 盾举在最前面，压低一点，不挡脸
    c.save(); c.translate(150, 640); c.rotate(0.16); c.scale(-0.92, 0.92); c.translate(-60, 0);
    drawRelic(c, weapon.id, light, "shield"); c.restore();
  }
  // Narrow outline and cold catchlights on the exposed edge.
  edge("M484 359L548 308L687 352L760 464M714 549L837 583", light, 3.2);
  c.restore();
}

// Square crop shared by the portrait build and player-designed armor.
// Mirror the title pose so the hero looks toward the opponent on the right.
export function pilotPortrait(hero, size = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  const light = hero.skin.id === "kage_cyan" ? hero.character.accent : hero.skin.accentHex;
  c.scale(size / 860, size / 860);
  c.fillStyle = "#11162c";
  c.fillRect(0, 0, 860, 860);
  c.fillStyle = light;
  c.globalAlpha = 0.72;
  c.save();
  c.translate(0, 400);
  c.rotate(-0.31);
  c.fillRect(-140, -55, 1200, 300);
  c.fillRect(-140, -92, 1200, 13);
  c.fillRect(-140, 280, 1200, 34);
  c.restore();
  c.globalAlpha = 0.32;
  c.fillStyle = INK;
  c.beginPath();
  for (let y = 0; y < 860; y += 26) for (let x = y % 52 ? 13 : 0; x < 860; x += 26) {
    c.moveTo(x + 4, y);
    c.arc(x, y, 4, 0, Math.PI * 2);
  }
  c.fill();
  c.globalAlpha = 1;
  c.translate(816, 28);
  c.scale(-1, 1);
  drawPilot(c, hero);
  return canvas;
}
