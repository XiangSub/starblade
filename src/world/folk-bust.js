// 八位住民的半身像：对话、商店、修刀铺里的大图。和主角的立绘（title-art.js）同一种画法：
// 粗黑线、硬切面、左边大块阴影、右上受光。街上的小人在 folk.js，两边的帽子、颜色、手里的东西要对得上。
// 画布 1000 × 1060，脸朝右前方，身子在下沿切掉
import { ink } from "../combat-art.js";

const INK = "#070916", WHITE = "#f7f3e8", GOLD = "#ffcc75", STEEL = "#7c8dab", RIM = "#c5d6ea", DEEP = "#1a2036";
const SKIN = { // 亮面、中间、阴影
  light: ["#f6d3b0", "#dba47c", "#a9694c"], tan: ["#dfa173", "#b87749", "#7d4a2e"], pale: ["#f4e0cb", "#d3b196", "#9b7660"], old: ["#ecc9a6", "#c4946c", "#87583d"],
};

function pen(g) {
  g.lineJoin = "round"; g.lineCap = "round";
  return {
    block: (d, color, w = 10) => ink(g, d, color, INK, w),
    fill: (d, color) => ink(g, d, color),
    edge: (d, color, w = 5) => ink(g, d, null, color, w),
    disc: (x, y, r, color, w = 9) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill(); if (w) { g.lineWidth = w; g.strokeStyle = INK; g.stroke(); } },
    // 头、头发、帽子整个往下放：头压着领口，不会像插在肩膀上
    down: () => { g.save(); g.translate(8, 64); }, up: () => g.restore(),
    at: (x, y, turn, draw, k = 1) => { g.save(); g.translate(x, y); g.rotate(turn); g.scale(k, k); draw(); g.restore(); },
  };
}

// ---------- 身子 ----------
// 宽肩的上衣：左半边整块在阴影里，右肩一道受光
function torso({ block, fill, edge }, [lit, mid, dark]) {
  block("M96 1080L124 846L206 734L420 648L540 700L642 640L800 706L896 820L934 1080Z", mid);
  fill("M96 1080L124 846L206 734L420 648L372 790L332 1080Z", dark);
  fill("M642 640L800 706L896 820L910 930L812 792L668 704Z", lit);
  fill("M206 734L420 648L400 700L240 770L150 860Z", mid);
  edge("M372 800L344 1080M700 760L726 1080", INK, 7);
  edge("M660 664L792 724L878 826L906 960", "#fff6e0b0", 6);
}
function neck({ block, fill }, skin) {
  block("M424 480L416 650L520 730L640 646L628 520Z", skin[1]);
  fill("M424 480L416 650L520 730L560 700L470 610L560 590L628 540L600 500Z", skin[2]);
}

// ---------- 脸 ----------
const HEAD = "M388 300L420 226L528 190L640 214L686 282L690 372L676 432L650 494L600 560L550 584L482 562L424 498L396 424Z";
function face(p, skin, { eye = "#2b2f45", brow = INK, eyes = "open", mouth = "smile", stern = 0, wrinkles = false } = {}) {
  const { block, fill, edge } = p;
  block(HEAD, skin[0]);
  fill("M388 300L420 226L470 208L452 300L462 390L494 470L548 540L550 584L482 562L424 498L396 424Z", skin[2]);
  fill("M470 208L500 199L486 300L496 384L530 456L580 520L600 560L550 584L548 540L494 470L462 390L452 300Z", skin[1]);
  edge("M650 232L674 288L678 368L664 430L640 488", "#fff6e0", 7);
  block("M396 344L362 326L350 368L368 428L406 446Z", skin[1], 9);
  fill("M388 356L368 346L370 388L394 418Z", skin[2]);
  if (eyes !== "none") {
    // 眉
    block(`M474 ${328 + stern}L522 ${306 + stern}L586 ${318 + stern * 1.6}L580 ${334 + stern * 1.6}L526 ${324 + stern}Z`, brow, 4);
    block(`M620 ${322 + stern * 1.6}L664 ${308 + stern}L688 ${322 + stern * 0.6}L664 ${324 + stern}L624 ${338 + stern * 1.6}Z`, brow, 4);
    if (eyes === "open") {
      fill("M492 364L520 352L570 352L586 370L568 392L512 396Z", WHITE);
      fill("M528 354L562 354L564 392L532 394Z", eye); fill("M538 360L554 360L556 386L540 388Z", INK); fill("M540 358L552 358L550 368L541 368Z", WHITE);
      fill("M626 360L650 350L682 352L686 368L674 388L636 390Z", WHITE);
      fill("M646 353L674 353L672 388L648 389Z", eye); fill("M654 359L668 359L667 383L656 384Z", INK); fill("M656 357L666 357L664 366L657 366Z", WHITE);
      fill("M480 368L508 344L570 342L594 366L564 356L514 360Z", INK); fill("M616 364L642 344L684 346L692 360L672 355L642 358Z", INK);
      edge("M516 404L564 401M640 397L670 395", skin[2], 5);
    } else { // 眯着笑
      edge("M486 380Q530 344 582 376M622 374Q654 346 688 368", INK, 11);
    }
  }
  fill("M600 366L632 446L600 462L590 448Z", skin[1]); edge("M612 384L634 446L600 460", INK, 6);
  if (mouth === "smile") { edge("M530 500Q588 526 640 490", INK, 8); edge("M560 528L604 522", skin[1], 7); }
  if (mouth === "grin") { block("M520 488L648 478Q636 528 584 532Q540 532 520 488Z", WHITE, 7); edge("M540 506L636 499", INK, 3); }
  if (mouth === "firm") { edge("M534 510L598 502L634 506", INK, 8); edge("M560 530L604 525", skin[1], 7); }
  if (wrinkles) edge("M470 420L486 446M604 480L618 500M500 470L520 494M556 284L620 280M548 262L612 260", skin[2], 5);
}

const lens = ({ block, fill }, x, y, w, h, color, frame = DEEP) => {
  block(`M${x} ${y + h * 0.2}L${x + w * 0.16} ${y}L${x + w * 0.92} ${y}L${x + w} ${y + h * 0.7}L${x + w * 0.82} ${y + h}L${x + w * 0.1} ${y + h}Z`, frame, 9);
  fill(`M${x + w * 0.1} ${y + h * 0.28}L${x + w * 0.22} ${y + h * 0.13}L${x + w * 0.85} ${y + h * 0.13}L${x + w * 0.9} ${y + h * 0.66}L${x + w * 0.76} ${y + h * 0.86}L${x + w * 0.16} ${y + h * 0.86}Z`, color);
  fill(`M${x + w * 0.24} ${y + h * 0.18}L${x + w * 0.5} ${y + h * 0.18}L${x + w * 0.3} ${y + h * 0.8}L${x + w * 0.16} ${y + h * 0.8}Z`, WHITE);
};
// 前面这只手：袖子从右下伸进来，拳头在 (x, y)
function hand({ block, fill, edge }, x, y, sleeve, skin, glove = null) {
  const [a, b, c] = glove ?? skin;
  block(`M${x - 96} 1080L${x - 70} ${y + 128}L${x - 26} ${y + 62}L${x + 66} ${y + 70}L${x + 104} ${y + 150}L${x + 120} 1080Z`, sleeve[1]);
  fill(`M${x - 96} 1080L${x - 70} ${y + 128}L${x - 26} ${y + 62}L${x - 20} ${y + 150}L${x - 30} 1080Z`, sleeve[2]);
  block(`M${x - 34} ${y + 74}L${x - 26} ${y + 46}L${x + 64} ${y + 50}L${x + 74} ${y + 80}L${x + 20} ${y + 92}Z`, sleeve[0], 8);
  block(`M${x - 52} ${y - 26}L${x - 16} ${y - 54}L${x + 44} ${y - 50}L${x + 66} ${y - 14}L${x + 58} ${y + 36}L${x + 8} ${y + 60}L${x - 38} ${y + 40}Z`, a);
  fill(`M${x - 52} ${y - 26}L${x - 24} ${y - 34}L${x - 14} ${y + 52}L${x - 38} ${y + 40}Z`, c);
  fill(`M${x + 8} ${y + 60}L${x - 14} ${y + 52}L${x - 8} ${y + 20}L${x + 60} ${y + 12}L${x + 58} ${y + 36}Z`, b);
  edge(`M${x - 10} ${y - 34}L${x + 60} ${y - 26}M${x - 10} ${y - 8}L${x + 64} ${y - 2}M${x - 8} ${y + 18}L${x + 58} ${y + 22}`, INK, 6);
}

// ---------- 八个人 ----------
const PEOPLE = {
  // 机修师阿洛：翘头发、额上护目镜、肩上大扳手
  luo(p) {
    const { block, fill, edge, at, disc } = p, coat = ["#f0a050", "#c9752e", "#7d3f1b"], hair = "#4a2d22";
    at(214, 560, -0.62, () => { block("M-40 340L-34 -120L34 -120L40 340Z", STEEL); fill("M-34 -120L-12 -120L-16 340L-40 340Z", "#4b5976"); block("M-62 -110L-104 -210L-74 -318L-40 -330L-46 -238L0 -206L46 -238L40 -330L74 -318L104 -210L62 -110L0 -78Z", RIM); fill("M-62 -110L-104 -210L-74 -318L-60 -322L-72 -220L-30 -130Z", STEEL); fill("M46 -238L40 -330L56 -324L66 -228L20 -180L0 -206Z", WHITE); });
    torso(p, coat); neck(p, SKIN.light);
    block("M330 676L426 622L520 742L632 620L716 664L640 800L520 836L392 806Z", "#e9b04c"); fill("M330 676L426 622L520 742L500 830L392 806Z", "#a36a22"); edge("M520 742L520 1080", INK, 8);
    p.down();
    block("M368 330L348 250L300 236L352 186L330 120L416 140L440 60L520 116L590 48L626 118L706 92L690 170L742 196L690 236L696 300L640 246L430 258L404 340L394 410Z", hair, 11);
    face(p, SKIN.light, { eye: "#7a4b1f", brow: hair, mouth: "grin" });
    block("M372 340L386 232L440 160L560 132L668 160L704 250L660 222L640 268L606 214L566 262L520 214L486 276L452 240L432 330L404 372Z", hair, 9); fill("M560 132L668 160L704 250L660 222L620 170Z", "#7a4c37"); fill("M440 160L500 146L450 226L432 330L404 372L386 300Z", "#2f1a15");
    block("M380 262L690 214L696 256L388 312Z", DEEP, 9); lens(p, 470, 196, 118, 92, "#38d9f5", "#46536f"); lens(p, 606, 182, 100, 84, "#38d9f5", "#46536f");
    p.up();
    at(800, 700, 0.2, () => { block("M-20 -96H20L28 -66L62 -78L88 -46L66 -20L96 0L82 40L50 38L48 74L6 88L-14 60L-48 76L-80 46L-62 16L-96 -4L-84 -44L-50 -42L-44 -76Z", GOLD); fill("M-20 -96L-44 -76L-50 -42L-84 -44L-96 -4L-62 16L-80 46L-48 76L-30 0Z", "#c5822f"); disc(0, -4, 30, "#5b3517"); });
    hand(p, 780, 812, coat, SKIN.light, ["#5b6a8c", "#3c486a", "#262f4b"]);
  },

  // 集市老陈：宽草帽、圆墨镜、八字胡、算盘
  shopkeeper(p) {
    const { block, fill, edge, at, disc } = p, coat = ["#c25680", "#8f3258", "#531a38"];
    block("M60 1080L66 560L128 470L300 440L330 1080Z", "#7c4a2a"); fill("M60 1080L66 560L128 470L180 462L150 1080Z", "#4a2917"); block("M70 560L132 462L300 432L306 520L96 580Z", "#2f93a8"); edge("M210 500V1080", INK, 8);
    torso(p, coat); neck(p, SKIN.pale);
    block("M352 672L424 636L520 760L632 632L700 668L560 900L500 900Z", "#ffb347"); fill("M352 672L424 636L520 760L500 900Z", "#b8701f");
    p.down();
    face(p, SKIN.pale, { eyes: "none", mouth: "none", wrinkles: true });
    block("M508 470L560 446L612 458L650 440L700 462L724 500L676 494L640 484L604 502L562 494L520 520L470 520Z", "#2b1b22", 8); fill("M560 446L612 458L650 440L700 462L650 458L608 474L556 462Z", "#5a3b46"); edge("M566 536L618 530", INK, 7);
    edge("M400 362L470 350", GOLD, 12); disc(536, 374, 54, "#141024", 14); disc(660, 366, 42, "#141024", 13); edge("M588 362L620 360", GOLD, 12); for (const [x, y, r] of [[536, 374, 54], [660, 366, 42]]) { p.edge(`M${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}`, GOLD, 8); fill(`M${x - r * 0.5} ${y - r * 0.6}L${x + r * 0.1} ${y - r * 0.8}L${x - r * 0.4} ${y + r * 0.2}Z`, "#9fb7ff"); }
    block("M196 300L430 222L668 200L892 236L862 278L668 262L430 296L250 344Z", "#e08a2c", 11); fill("M430 222L668 200L892 236L668 230L440 254Z", "#ffd98a");
    block("M392 256L436 74L640 48L700 214L560 236Z", "#ffb347", 11); fill("M392 256L436 74L506 66L478 246Z", "#b86a1c"); fill("M640 48L700 214L650 220L604 54Z", "#ffe0a0"); block("M404 214L692 172L700 214L560 238L392 258Z", "#8f3258", 8);
    p.up();
    at(806, 716, -0.12, () => { block("M-150 -104H150V104H-150Z", "#6b3d22"); fill("M-122 -78H122V78H-122Z", "#1c1420"); for (const [i, n] of [[-1, 3], [0, 4], [1, 2]]) { edge(`M-122 ${i * 46}H122`, "#c98d57", 6); for (let k = 0; k < n; k++) disc(-88 + k * 40 + (i + 1) * 26, i * 46, 17, GOLD, 6); } });
    hand(p, 726, 866, coat, SKIN.pale);
  },

  // 茶馆阿岚：双髻玉簪、眯眼笑、托着茶盘
  teahouse(p) {
    const { block, fill, edge, at, disc } = p, robe = ["#55a08f", "#2c6b63", "#153c3a"], hair = "#231a33", mint = "#5ef2c2";
    p.down(); block("M330 180L300 420L352 560L430 640L470 300Z", hair); disc(352, 150, 84, hair, 11); disc(652, 118, 74, hair, 11); fill("M330 90L392 78L372 130L320 150Z", "#4d3a68"); fill("M640 58L696 74L690 118L650 96Z", "#4d3a68"); p.up();
    torso(p, robe); neck(p, SKIN.pale);
    block("M326 678L420 630L516 752L636 624L712 660L560 930L476 930Z", WHITE); fill("M326 678L420 630L516 752L490 880L450 860Z", "#a8bfc0"); block("M286 700L410 640L540 860L500 960Z", mint, 8); block("M650 634L736 668L560 960L500 960Z", mint, 8); fill("M286 700L340 674L510 930L500 960Z", "#2ea58b");
    p.down();
    face(p, SKIN.pale, { eyes: "smile", brow: hair });
    fill("M486 420L530 412L526 444L490 446Z", "#f39a92"); fill("M650 408L684 404L678 432L652 436Z", "#f39a92"); fill("M552 502Q590 520 624 496L604 524L570 526Z", "#c8434f");
    block("M366 400L372 268L424 186L540 156L654 178L700 262L694 340L668 268L604 230L572 286L520 236L462 306L438 268L424 380L432 470L392 486Z", hair, 9); fill("M540 156L654 178L700 262L650 226L584 190Z", "#4d3a68"); fill("M424 186L470 174L412 280L400 400L372 420L372 268Z", "#130d20");
    edge("M230 60L470 196", GOLD, 20); edge("M230 60L470 196", "#fff0c4", 6); disc(226, 56, 34, mint, 9); edge("M222 96L214 190", mint, 10);
    p.up();
    edge("M838 470Q806 420 846 380T838 280", "#ffffff88", 14);
    block("M640 752L980 716L950 780L690 806Z", "#8a5230"); fill("M640 752L980 716L972 734L660 768Z", "#d39a5f");
    block("M716 736L728 610L800 566L892 580L926 650L904 716Z", WHITE); fill("M716 736L728 610L770 584L764 730Z", "#a9c9c4"); block("M914 640L980 582L992 604L926 690Z", WHITE, 8); edge("M724 664L920 640", mint, 14); block("M768 584L800 552L872 562L892 592Z", "#d8efe8", 8); disc(826, 540, 18, GOLD, 8);
    hand(p, 760, 846, robe, SKIN.pale);
  },

  // 烤串大虎：头带、胡茬、大白牙、一串星火肉
  skewer(p) {
    const { block, fill, edge, at } = p, vest = ["#a8452f", "#7d2f24", "#431410"], hair = "#1c1416", fire = "#ff7a2e";
    torso(p, [SKIN.tan[0], SKIN.tan[0], SKIN.tan[2]]);
    block("M196 740L330 690L300 1080H110L128 850Z", vest[2]); block("M700 664L800 706L880 800L900 1080H760Z", vest[1]); fill("M740 690L800 706L880 800L884 900L800 770Z", vest[0]); neck(p, SKIN.tan);
    block("M330 730L420 700L520 760L640 700L716 726L760 1080H300Z", WHITE); fill("M330 730L420 700L430 1080H300Z", "#b9b3a6"); block("M520 1010L470 940L500 860L516 890L540 800L600 880L612 850L640 930L600 1010L560 1030Z", fire, 9); fill("M560 1006L528 950L560 890L596 954Z", "#ffe08a");
    p.down();
    block("M372 330L360 220L408 150L470 160L500 88L560 146L620 84L640 150L700 156L700 280L430 300Z", hair, 11);
    face(p, SKIN.tan, { brow: hair, mouth: "grin", stern: 4 });
    fill("M424 470L470 452L520 512L596 536L664 470L650 494L600 560L550 584L482 562Z", "#5d3322"); block("M520 488L648 478Q636 528 584 532Q540 532 520 488Z", WHITE, 7); edge("M540 506L636 499", INK, 3);
    block("M366 246L704 196L712 262L374 322Z", fire, 10); fill("M366 246L450 234L456 308L374 322Z", "#b34a14"); fill("M560 217L704 196L707 220L562 240Z", "#ffb26b"); block("M374 262L262 190L280 262L226 330L380 310Z", fire, 10); fill("M374 290L226 330L300 268Z", "#b34a14"); block("M566 228L594 210L620 240L590 268Z", GOLD, 6);
    p.up();
    at(822, 470, 0.16, () => { edge("M0 -260V430", INK, 30); edge("M0 -260V430", "#d3a26b", 14); for (const [y, c, d] of [[-220, "#b4552d", "#7c3114"], [-70, "#ffb347", "#c1701c"], [80, "#b4552d", "#7c3114"]]) { block(`M-84 ${y + 20}L-60 ${y - 20}L56 ${y - 28}L88 ${y + 8}L84 ${y + 96}L54 ${y + 124}L-62 ${y + 120}L-90 ${y + 88}Z`, c); fill(`M-84 ${y + 20}L-60 ${y - 20}L-40 ${y - 20}L-50 ${y + 120}L-62 ${y + 120}L-90 ${y + 88}Z`, d); edge(`M-20 ${y + 6}L50 ${y}`, "#ffe0a8", 9); } });
    fill("M900 150L918 180L900 210L882 180Z", fire); fill("M690 120L702 140L690 160L678 140Z", fire);
    hand(p, 790, 850, [SKIN.tan[0], SKIN.tan[0], SKIN.tan[2]], SKIN.tan);
  },

  // 盲眼周：高帽、蒙眼布、长白胡、星盘
  fortune(p) {
    const { block, fill, edge, at, disc } = p, robe = ["#6f55b8", "#3b2c66", "#1d1438"], cloth = "#6a4ab8", lilac = "#b58cff";
    p.down(); block("M398 330L250 330L96 470L200 452L150 560L300 440L410 400Z", cloth); fill("M250 330L96 470L200 452L330 380Z", "#432d80"); p.up();
    torso(p, robe); neck(p, SKIN.old); block("M300 690L414 640L520 770L640 636L740 676L580 1000L460 1000Z", lilac, 9); fill("M300 690L414 640L520 770L500 960L460 1000Z", "#7a55c9"); block("M380 706L424 672L520 800L624 668L668 700L520 960Z", robe[2], 7);
    p.down();
    face(p, SKIN.old, { eyes: "none", mouth: "none", wrinkles: true });
    block("M392 326L694 290L700 384L400 424Z", cloth, 10); fill("M392 326L470 316L474 414L400 424Z", "#432d80"); fill("M580 304L694 290L696 316L582 332Z", "#9a79e0"); block("M584 340L612 316L640 344L614 374Z", GOLD, 6);
    block("M444 470L520 458L600 470L668 440L684 500L640 640L560 900L520 760L452 640L420 520Z", WHITE, 10); fill("M444 470L490 464L500 640L560 900L520 760L452 640L420 520Z", "#a9aec6"); edge("M560 520L556 720M610 520L590 690M520 510L526 640", "#a9aec6", 7); block("M500 470L570 450L640 446L690 470L640 486L580 480L520 500L470 510Z", WHITE, 7); fill("M390 420L430 412L440 470L410 480Z", "#d6d9e6");
    block("M384 324L404 104L656 72L700 282Z", robe[1], 11); fill("M384 324L404 104L480 94L476 314Z", robe[2]); fill("M600 80L656 72L700 282L650 288Z", robe[0]); block("M382 330L390 262L692 222L702 288Z", lilac, 9); fill("M382 330L390 262L470 252L470 318Z", "#7a55c9"); block("M524 176L556 130L590 168L558 214Z", GOLD, 7);
    p.up();
    disc(822, 640, 146, "#1a1030", 12); disc(822, 640, 118, "#2a1a4e", 0); p.edge("M690 640A132 132 0 1 1 954 640A132 132 0 1 1 690 640", lilac, 20); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; disc(822 + Math.cos(a) * 132, 640 + Math.sin(a) * 132, i % 2 ? 10 : 17, WHITE, 6); }
    at(822, 640, 0.24, () => { block("M0 -92L22 -22L92 0L22 22L0 92L-22 22L-92 0L-22 -22Z", GOLD, 9); fill("M0 -92L0 0L-22 -22ZM0 92L0 0L22 22ZM-92 0L0 0L-22 22ZM92 0L0 0L22 -22Z", "#c5822f"); });
    hand(p, 800, 850, robe, SKIN.old);
  },

  // 老铁：推上去的焊工面罩、花白短发、护甲围裙、刚打好的刀
  bladesmith(p) {
    const { block, fill, edge, at } = p, gear = ["#6b7da0", "#3e4a61", "#1d2538"], glow = "#ff8a3d";
    at(186, 520, -0.5, () => { block("M-30 460L-26 -40H26L30 460Z", "#5b3a26"); block("M-140 -190H140L160 -160V-60L136 -30H-136L-160 -60V-160Z", "#2a3246"); fill("M-140 -190H-60V-30H-136L-160 -60V-160Z", "#141a2a"); block("M-40 -150H0V-70H-40ZM30 -150H70V-70H30Z", glow, 7); });
    torso(p, gear); neck(p, SKIN.tan); block("M206 734L420 660L440 760L250 860L130 850Z", "#52617f"); edge("M190 800L400 716", glow, 12);
    block("M344 700L430 660L520 740L640 654L716 700L760 1080H300Z", "#161c2c"); fill("M344 700L430 660L450 1080H300Z", "#0b0f1c"); edge("M380 820L700 800M372 900L716 880", glow, 13); block("M452 940H640V1040H452Z", "#0b0f1c", 8); edge("M490 992H604", "#38f2ff", 13);
    p.down();
    face(p, SKIN.tan, { brow: "#c4ccda", eye: "#5a4632", mouth: "firm", stern: 10, wrinkles: true });
    fill("M424 474L470 456L520 510L596 540L668 462L650 494L600 560L550 584L482 562Z", "#7d6a5e"); edge("M640 400L660 452", "#f3cba0", 6);
    block("M374 356L366 250L420 176L540 150L660 176L700 252L692 296L640 268L440 288L412 384Z", "#aab4c6", 10); fill("M374 356L366 250L420 176L470 164L430 280L412 384Z", "#66718a");
    block("M352 300L372 150L470 70L610 60L716 130L744 250L560 230Z", "#3c4660", 11); fill("M352 300L372 150L470 70L520 66L440 180L420 280Z", "#1d2538"); fill("M610 60L716 130L744 250L690 244L650 140Z", "#7f90b2"); block("M436 160L690 122L710 200L452 240Z", "#0b0f1c", 9); fill("M470 178L676 148L686 186L482 218Z", glow); fill("M470 178L560 165L520 212L482 218Z", "#ffe0a8");
    p.up();
    at(812, 560, 0.34, () => { block("M-34 190L-30 -230L4 -330L40 -250L34 190Z", "#27c9e8"); fill("M-34 190L-30 -230L4 -330L0 190Z", "#0f7f9c"); fill("M16 -290L40 -250L34 190H18Z", WHITE); block("M-86 190H86L74 228H-74Z", GOLD, 9); block("M-24 228H24V330H-24Z", "#3a2a22", 9); });
    hand(p, 760, 830, gear, SKIN.tan, ["#5b6a8c", "#3c486a", "#262f4b"]);
  },

  // 熔炉技师苏禾：安全帽头灯、马尾、反光背心、记录板
  engineer(p) {
    const { block, fill, edge, at, disc } = p, coat = ["#dc6040", "#a83b28", "#5f1c16"], hair = "#5a2e22", lime = "#d6f24a";
    p.down(); block("M400 300L300 330L214 450L196 640L280 560L260 720L370 600L440 480Z", hair); fill("M300 330L214 450L196 640L280 560L330 420Z", "#38190f"); p.up();
    torso(p, coat); neck(p, SKIN.light);
    block("M330 690L424 640L520 760L636 636L712 672L640 780L520 830L400 800Z", "#c84a30", 9); fill("M330 690L424 640L520 760L500 826L400 800Z", coat[2]); block("M250 712L330 684L380 1080H290Z", lime, 9); block("M700 666L770 692L800 1080H716Z", lime, 9); fill("M250 712L290 698L330 1080H290Z", "#8fa81f"); edge("M300 900L370 892M720 880L786 872", INK, 8);
    p.down();
    face(p, SKIN.light, { eye: "#2f7f5a", brow: hair, mouth: "smile" });
    fill("M560 508Q596 520 632 494L612 522L578 524Z", "#c8434f"); fill("M478 366L456 352L486 350Z", INK);
    block("M380 420L384 300L430 250L520 246L470 320L452 300L440 400L456 500L410 490Z", hair, 9); fill("M430 250L520 246L480 290L440 290Z", "#8a4a34");
    block("M340 306L352 268L700 214L780 236L776 276L690 262L380 318Z", "#e07a22", 11); block("M372 276L396 140L480 70L600 56L690 116L712 220Z", "#ff9f43", 11); fill("M372 276L396 140L480 70L520 66L460 160L452 262Z", "#b85f16"); fill("M600 56L690 116L712 220L664 226L640 130Z", "#ffd08a"); edge("M540 62L566 240", "#b85f16", 9);
    disc(664, 166, 46, "#2a3246", 10); disc(664, 166, 30, "#fff6d8", 0); fill("M690 150L980 60L1000 230L694 186Z", "#fff6d838");
    p.up();
    at(806, 700, 0.16, () => { block("M-118 -170H118V170H-118Z", "#2f3b55"); fill("M-96 -146H96V148H-96Z", WHITE); fill("M-96 -146H-60V148H-96Z", "#b9c6d6"); block("M-44 -196H44V-146H-44Z", GOLD, 8); disc(4, -48, 52, "#e8eef6", 9); edge("M4 -48L4 -86", "#ef224a", 11); edge("M-60 40H70M-60 74H50M-60 108H64", STEEL, 10); });
    hand(p, 740, 858, coat, SKIN.light, ["#5b6a8c", "#3c486a", "#262f4b"]);
  },

  // 守闸林伯：深蓝兜帽雨衣、单片镜、白胡、提灯
  watcher(p) {
    const { block, fill, edge, disc } = p, coat = ["#4f86b4", "#285478", "#122c46"], ice = "#9be8ff";
    p.down();
    block("M250 740L230 420L300 190L470 70L640 78L760 200L800 420L744 700L520 780Z", coat[1], 12); fill("M250 740L230 420L300 190L470 70L520 72L390 230L350 460L400 730Z", coat[2]); fill("M640 78L760 200L800 420L780 540L716 300L650 170Z", coat[0]);
    block("M352 640L330 380L390 210L520 140L640 160L712 280L720 470L660 620L520 700Z", "#0b1626", 10);
    p.up();
    torso(p, coat); neck(p, SKIN.old);
    p.down();
    face(p, SKIN.old, { eye: "#3d6f8f", brow: "#eef2f8", mouth: "none", wrinkles: true });
    block("M420 470L470 440L560 470L660 432L692 470L650 600L560 690L470 620L420 540Z", WHITE, 10); fill("M420 470L470 440L490 560L560 690L470 620L420 540Z", "#a4afc4"); edge("M560 510L558 620M606 506L590 600", "#a4afc4", 7); block("M500 466L580 448L640 440L690 456L640 478L580 476L520 496L478 500Z", WHITE, 7);
    block("M374 330L392 212L520 160L640 178L706 280L660 240L540 218L430 256L404 360Z", "#0b1626", 6); edge("M350 640L330 380L390 210L520 140L640 160L712 280L720 470", ice, 12);
    disc(656, 370, 44, "#0b1626", 9); p.edge("M612 370A44 44 0 1 1 700 370A44 44 0 1 1 612 370", GOLD, 9); fill("M622 372L640 340L676 338L690 366L676 398L640 402Z", ice); fill("M634 352L656 340L640 392L628 384Z", WHITE); edge("M694 390L712 470", GOLD, 6);
    p.up();
    block("M300 700L420 650L520 760L640 646L760 690L640 800L520 840L400 806Z", coat[0], 9); fill("M300 700L420 650L520 760L500 836L400 806Z", coat[1]); block("M476 820L520 796L566 820L520 862Z", ice, 8);
    edge("M880 1080L872 300Q866 210 780 216", INK, 40); edge("M880 1080L872 300Q866 210 780 216", "#3c4a63", 20); edge("M778 220V300", INK, 12);
    block("M700 330L740 290H816L856 330L838 520L800 560H756L718 520Z", "#24405c", 11); fill("M724 344H832L818 508L790 536H766L738 508Z", ice); fill("M744 360L782 356L770 520L752 500Z", WHITE); block("M690 336L738 286H818L866 336Z", "#3c4a63", 9);
    hand(p, 872, 760, coat, SKIN.old, ["#5b6a8c", "#3c486a", "#262f4b"]);
  },
};

export const hasBust = id => id in PEOPLE;
/** 画在 1000 × 1060 的画布上 */
export function drawBust(g, id) { g.save(); PEOPLE[id](pen(g)); g.restore(); }
