// A rainlit city, seen through the cut in the red signal. One cached poster, drifting sparks.
import { drawPilot } from "./title-art.js";
import { heroIdentity } from "./portraits.js";

const noise = i => {
  const v = Math.sin((i + 1) * 403.7) * 43871.39;
  return v - Math.floor(v);
};

function polygon(c, points, color) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i+1]);
  c.closePath(); c.fillStyle = color; c.fill();
}

function skyline(c, w, h, seed, y, color, windows) {
  let x = -1;
  for (let i = seed; x < w; i++) {
    const width = (0.028 + noise(i) * 0.052) * w;
    const top = h * (y - noise(i + 71) * 0.24);
    c.fillStyle = color;
    c.fillRect(x, top, width + 1, h);
    c.fillRect(x + width * 0.2, top - h * 0.014, width * 0.64, h * 0.03);
    if (noise(i + 11) > 0.5) {
      const mast = h * (0.026 + noise(i + 9) * 0.096);
      c.fillRect(x + width * 0.6, top - mast, 2, mast);
      c.fillStyle = "#fd375a"; c.fillRect(x + width * 0.6 - 1, top - mast, 3, 3);
    }
    c.fillStyle = windows;
    for (let j = 0; j < 16; j++) {
      if (noise(i * 50 + j) < 0.52) continue;
      c.fillRect(x + width * (j % 2 ? 0.11 : 0.56), top + h * (0.018 + j * 0.012), width * 0.26, h * 0.004);
    }
    x += width;
  }
}

function backdrop(c, w, h) {
  const wash = c.createLinearGradient(0, 0, w, h * 0.6);
  wash.addColorStop(0, "#11172b"); wash.addColorStop(0.38, "#151b30");
  wash.addColorStop(0.67, "#51233c"); wash.addColorStop(1, "#10152c");
  c.fillStyle = wash; c.fillRect(0, 0, w, h);
  skyline(c, w, h, 57, 0.8, "#141b30", "#343959");
  skyline(c, w, h, 131, 0.97, "#080d1d", "#283451");
  const dim = c.createLinearGradient(0,0,0,h);
  dim.addColorStop(0,"#06081722"); dim.addColorStop(0.65,"#070b1c7d"); dim.addColorStop(1,"#040712");
  c.fillStyle = dim; c.fillRect(0,0,w,h);

  c.save();
  c.scale(w, h);
  polygon(c, [0.55,0, 0.57,0, 0.315,1, 0.30,1], "#4c2035");
  polygon(c, [0.66,0, 0.98,0, 0.68,1, 0.34,1], "#710e30");
  polygon(c, [0.609,0, 0.94,0, 0.67,1, 0.345,1], "#df1239");
  polygon(c, [0.603,0, 0.596,0, 0.34,0.975], "#ff4762");
  polygon(c, [0.969,0, 0.977,0, 0.76,0.88], "#ff2954");
  polygon(c, [0.549,0.61, 0.799,0, 0.908,0, 0.412,0.87], "#ff3752");
  polygon(c, [0.53,0.49, 0.75,0.168, 0.836,0.21, 0.428,0.71], "#ff6171");
  polygon(c, [0.364,1, 1,0.35, 1,1], "#250e2a7a");
  c.restore();

  // Broken moon and screen-printed half-tones, shared with character art.
  c.save();
  c.translate(w * 0.706, h * 0.393);
  c.rotate(0.26);
  const r = h * 0.327;
  c.fillStyle = "#ffd5b6"; c.beginPath(); c.arc(0,0,r,0,Math.PI * 2); c.fill();
  c.clip();
  const red = c.createLinearGradient(0,-r,0,r);
  red.addColorStop(0,"#fff5db"); red.addColorStop(0.72,"#ffa181"); red.addColorStop(1,"#e82e45");
  c.fillStyle = red; c.fillRect(-r,-r,2*r,2*r);
  for (let i=0;i<24;i++) {
    const y = (i / 12 - 1) * r;
    const end = (noise(i + 620) - 0.62) * r;
    polygon(c, [-r,y, end,y+r*0.02, -r,y+r*0.032], "#e42242");
  }
  c.restore();
  c.save();
  c.translate(0.58*w,0);
  c.transform(1,0,-0.46,1,0,0);
  const pitch = h / 47;
  for (let i=-7;i<30;i++) for (let j=0;j<48;j++) {
    const x = i * pitch, y = j * pitch;
    c.fillStyle = i < 0 ? "#ff365532" : "#63032c48";
    c.beginPath(); c.arc(x + (j%2)*pitch/2, y, pitch*0.31*(1-j/55)*(1-Math.abs(i)/33), 0, Math.PI*2); c.fill();
  }
  c.restore();
  // Fractures pick up the same angle as the blade.
  for (let i = 0; i < 96; i++) {
    const x = w * (0.39 + noise(i+120) * 0.68), y = h * noise(i+80);
    const d = h * (0.005 + 0.046 * noise(i+31) ** 5);
    polygon(c, [x,y, x+0.6*d,y-0.8*d, x+0.9*d,y+0.26*d], ["#111128","#ff5275","#ffb097","#481631"][i%4]);
  }
  // Edge strips fade to the live skyline on the left.
  const veil = c.createLinearGradient(0,0,w*0.49,0);
  veil.addColorStop(0,"#070b17ba"); veil.addColorStop(0.6,"#070b175c"); veil.addColorStop(1,"#070b1700");
  c.fillStyle = veil; c.fillRect(0,0,w,h);
}

let poster;
function paintPoster(w, h, hero, density) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * density); canvas.height = Math.round(h * density);
  const c = canvas.getContext("2d");
  c.scale(density,density);
  backdrop(c,w,h);
  const zoom = Math.min(h / 803, w / 1340);
  c.save();
  c.translate(w * 0.699 - zoom * 405, h * 0.105);
  c.scale(zoom,zoom);
  drawPilot(c, hero);
  c.restore();

  const ink = c.createLinearGradient(0,h*0.63,0,h);
  ink.addColorStop(0,"#06081700"); ink.addColorStop(0.7,"#06081975"); ink.addColorStop(1,"#050814ef");
  c.fillStyle = ink; c.fillRect(0,0,w,h);
  c.save(); c.scale(w, h);
  polygon(c, [0.35,1,1,0.785,1,0.833], "#e7163c");
  polygon(c, [0.55,1,1,0.89,1,0.904], "#ff3850");
  polygon(c, [0.52,1,1,0.82,1,0.85], "#0c1221");
  c.restore();
  return { canvas, w, h, density, key: hero.portraitId + hero.skin.accentHex };
}

export function drawTitleScene(ctx, w, h, t, game = window.__STARBLADE__) {
  const hero = heroIdentity(game);
  const density = Math.min(2, ctx.getTransform().a || 1);
  if (!poster || poster.w !== w || poster.h !== h || poster.density !== density ||
      poster.key !== hero.portraitId + hero.skin.accentHex) {
    poster = paintPoster(w, h, hero, density);
  }
  ctx.drawImage(poster.canvas, 0, 0, w, h);
  if (game?.vfx?.soft) return;
  ctx.save();
  for (let i = 0; i < 65; i++) {
    const y = ((noise(33+i) + t * (0.03 + noise(i+4)*0.08)) % 1);
    const x = (0.33 + noise(i)*0.94 - y * 0.26) * w;
    const s = h * (0.002 + noise(i+73)*0.005);
    ctx.globalAlpha = Math.sin(y*Math.PI) * (0.25 + 0.55 * noise(i+20));
    polygon(ctx, [x,h*y, x+s*0.7,h*y-1.7*s, x+s,h*y-0.7*s], i%3 ? "#ff4167" : "#fff4de");
  }
  ctx.restore();
}
