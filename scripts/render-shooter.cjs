// Renders a high-detail metallic top-down Prism Gunner ("shooter") sprite via Electron/Chromium SVG->PNG
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const OUT_PATH = process.argv[2] || path.resolve(__dirname, "..", "assets", "sprites", "shooter_raw.png");

const SVG_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  html, body { margin: 0; padding: 0; width: 512px; height: 512px; background: transparent; overflow: hidden; }
  svg { display: block; width: 512px; height: 512px; }
</style>
</head>
<body>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="hullDark" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3c4657"/>
      <stop offset="32%" stop-color="#222936"/>
      <stop offset="72%" stop-color="#141924"/>
      <stop offset="100%" stop-color="#0b0f17"/>
    </linearGradient>
    <linearGradient id="hullTop" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#536075"/>
      <stop offset="22%" stop-color="#2b3444"/>
      <stop offset="50%" stop-color="#1d2431"/>
      <stop offset="78%" stop-color="#283140"/>
      <stop offset="100%" stop-color="#111621"/>
    </linearGradient>
    <linearGradient id="wingPlate" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#151b26"/>
      <stop offset="45%" stop-color="#343f52"/>
      <stop offset="80%" stop-color="#202836"/>
      <stop offset="100%" stop-color="#48556b"/>
    </linearGradient>
    <linearGradient id="barrelMetal" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#5a667a"/>
      <stop offset="35%" stop-color="#242c3b"/>
      <stop offset="70%" stop-color="#121722"/>
      <stop offset="100%" stop-color="#374254"/>
    </linearGradient>
    <linearGradient id="amberBeam" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#ff6a00"/>
      <stop offset="55%" stop-color="#ffaa22"/>
      <stop offset="100%" stop-color="#fff4b8"/>
    </linearGradient>
    <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="24%" stop-color="#ffe999"/>
      <stop offset="55%" stop-color="#ff9914"/>
      <stop offset="85%" stop-color="#c2410c"/>
      <stop offset="100%" stop-color="#3b1206"/>
    </radialGradient>
    <linearGradient id="goldTrim" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fcd34d"/>
      <stop offset="50%" stop-color="#b45309"/>
      <stop offset="100%" stop-color="#f59e0b"/>
    </linearGradient>
    <filter id="softGlow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="5" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
    <filter id="bevelShadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="0" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.8"/>
    </filter>
  </defs>

  <!-- Outer structural dark silhouette backing -->
  <g filter="url(#bevelShadow)">
    <!-- Rear thruster pods -->
    <polygon points="84,184 146,162 152,208 86,214" fill="url(#hullDark)" stroke="#090c12" stroke-width="4"/>
    <polygon points="84,328 146,350 152,304 86,298" fill="url(#hullDark)" stroke="#090c12" stroke-width="4"/>
    <!-- Rear thruster vents glowing amber -->
    <polygon points="74,190 92,188 92,210 74,208" fill="url(#amberBeam)" filter="url(#softGlow)"/>
    <polygon points="74,322 92,324 92,302 74,304" fill="url(#amberBeam)" filter="url(#softGlow)"/>

    <!-- Upper & lower swept hexagonal armor wings -->
    <polygon points="154,148 258,74 334,112 316,184 166,192" fill="url(#wingPlate)" stroke="#070a10" stroke-width="5" stroke-linejoin="round"/>
    <polygon points="154,364 258,438 334,400 316,328 166,320" fill="url(#wingPlate)" stroke="#070a10" stroke-width="5" stroke-linejoin="round"/>
    <!-- Wing bevel highlights & panel seams -->
    <polyline points="164,152 256,84 324,117" fill="none" stroke="#6c7b94" stroke-width="2.5" opacity="0.75"/>
    <polyline points="164,360 256,428 324,395" fill="none" stroke="#6c7b94" stroke-width="2.5" opacity="0.75"/>
    <line x1="210" y1="118" x2="228" y2="184" stroke="#0c1018" stroke-width="3.5"/>
    <line x1="210" y1="394" x2="228" y2="328" stroke="#0c1018" stroke-width="3.5"/>
    <line x1="264" y1="86" x2="274" y2="178" stroke="#0c1018" stroke-width="3"/>
    <line x1="264" y1="426" x2="274" y2="334" stroke="#0c1018" stroke-width="3"/>
    <!-- Wing amber energy strips -->
    <polygon points="246,102 292,124 286,134 240,112" fill="url(#amberBeam)" filter="url(#softGlow)"/>
    <polygon points="246,410 292,388 286,378 240,400" fill="url(#amberBeam)" filter="url(#softGlow)"/>
    <polygon points="184,148 214,132 218,140 188,156" fill="#ff9f1c"/>
    <polygon points="184,364 214,380 218,372 188,356" fill="#ff9f1c"/>

    <!-- Twin forward plasma railgun cannons pointing right (+X) -->
    <!-- Upper cannon -->
    <rect x="288" y="180" width="152" height="32" rx="6" fill="url(#barrelMetal)" stroke="#070a10" stroke-width="4.5"/>
    <rect x="308" y="185" width="114" height="6" rx="2" fill="#4f5d73" opacity="0.7"/>
    <rect x="322" y="192" width="108" height="8" rx="3" fill="url(#amberBeam)" filter="url(#softGlow)"/>
    <rect x="424" y="177" width="22" height="38" rx="4" fill="#1e2634" stroke="#070a10" stroke-width="3.5"/>
    <rect x="434" y="189" width="14" height="14" rx="2" fill="#fff2b2" filter="url(#softGlow)"/>
    <!-- Lower cannon -->
    <rect x="288" y="300" width="152" height="32" rx="6" fill="url(#barrelMetal)" stroke="#070a10" stroke-width="4.5"/>
    <rect x="308" y="305" width="114" height="6" rx="2" fill="#4f5d73" opacity="0.7"/>
    <rect x="322" y="312" width="108" height="8" rx="3" fill="url(#amberBeam)" filter="url(#softGlow)"/>
    <rect x="424" y="297" width="22" height="38" rx="4" fill="#1e2634" stroke="#070a10" stroke-width="3.5"/>
    <rect x="434" y="309" width="14" height="14" rx="2" fill="#fff2b2" filter="url(#softGlow)"/>

    <!-- Central forward prow bridge between cannons -->
    <polygon points="294,218 372,232 384,256 372,280 294,294" fill="url(#hullDark)" stroke="#070a10" stroke-width="4"/>
    <polygon points="334,245 374,250 374,262 334,267" fill="url(#amberBeam)" filter="url(#softGlow)"/>

    <!-- Main central hexagonal armored chassis -->
    <polygon points="104,256 154,162 276,162 334,256 276,350 154,350" fill="url(#hullTop)" stroke="#06090f" stroke-width="6" stroke-linejoin="round"/>
    <!-- Inner stepped armor hex bezel -->
    <polygon points="130,256 168,184 264,184 306,256 264,328 168,328" fill="url(#hullDark)" stroke="#4c5970" stroke-width="2.5" stroke-linejoin="round"/>
    <!-- Gold metallic chassis trim accents -->
    <polyline points="168,184 264,184 282,214" fill="none" stroke="url(#goldTrim)" stroke-width="3"/>
    <polyline points="168,328 264,328 282,298" fill="none" stroke="url(#goldTrim)" stroke-width="3"/>

    <!-- Armor plate division lines & rivets -->
    <line x1="108" y1="256" x2="164" y2="256" stroke="#090c12" stroke-width="4"/>
    <line x1="154" y1="165" x2="188" y2="220" stroke="#090c12" stroke-width="3"/>
    <line x1="154" y1="347" x2="188" y2="292" stroke="#090c12" stroke-width="3"/>
    <line x1="276" y1="165" x2="246" y2="216" stroke="#090c12" stroke-width="3"/>
    <line x1="276" y1="347" x2="246" y2="296" stroke="#090c12" stroke-width="3"/>

    <!-- Recessed mechanical rivets -->
    <g fill="#6b7a94" stroke="#0a0e16" stroke-width="1.5">
      <circle cx="164" cy="174" r="4"/><circle cx="268" cy="174" r="4"/>
      <circle cx="164" cy="338" r="4"/><circle cx="268" cy="338" r="4"/>
      <circle cx="122" cy="256" r="4.5"/><circle cx="316" cy="256" r="4"/>
      <circle cx="256" cy="100" r="3.5"/><circle cx="256" cy="412" r="3.5"/>
    </g>

    <!-- Central Amber Prism Optic Reactor Core -->
    <circle cx="220" cy="256" r="54" fill="#0d111a" stroke="#475569" stroke-width="4"/>
    <circle cx="220" cy="256" r="46" fill="#181210" stroke="url(#goldTrim)" stroke-width="3.5"/>
    <!-- Segmented iris fins around core -->
    <g stroke="#090c12" stroke-width="4">
      <line x1="220" y1="204" x2="220" y2="222"/>
      <line x1="220" y1="290" x2="220" y2="308"/>
      <line x1="168" y1="256" x2="186" y2="256"/>
      <line x1="254" y1="256" x2="272" y2="256"/>
    </g>
    <!-- Glowing Prism Core -->
    <circle cx="220" cy="256" r="33" fill="url(#coreGlow)" filter="url(#softGlow)"/>
    <polygon points="220,231 242,244 242,268 220,281 198,268 198,244" fill="none" stroke="#fff7d6" stroke-width="2.5" opacity="0.9"/>
    <circle cx="226" cy="256" r="11" fill="#ffffff" filter="url(#softGlow)"/>
  </g>
</svg>
</body>
</html>`;

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 512,
    height: 512,
    show: false,
    transparent: true,
    frame: false,
    webPreferences: { offscreen: true },
  });
  await win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(SVG_HTML));
  await new Promise(r => setTimeout(r, 250));
  const img = await win.webContents.capturePage();
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, img.toPNG());
  console.log("Rendered Prism Gunner sprite ->", OUT_PATH);
  app.quit();
});
