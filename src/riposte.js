// One charged attack per graze. Weapon traits stay independent of the combo index.
const traits = {
  chakram: { name: "回旋刃风", range: 1.4, color: "#71fdff" },
  gauntlets: { name: "裂地冲拳", range: 1.55, color: "#ff985e" },
  arc:    { name: "月弧一闪", range: 1.12, color: "#5efbff" },
  twin:   { name: "双影追猎", range: 1.25, color: "#c6a2ff" },
  scythe: { name: "引力回旋", range: 1.42, color: "#ff7289" },
  lance:  { name: "贯星脉冲", range: 2.35, color: "#86ffbf" },
};

export function releaseRiposte(game, aim) {
  const { player: p, weapon, vfx } = game;
  const trait = weapon.riposte ?? traits[weapon.style] ?? traits.arc;
  p.riposte = 0;
  game.stats.ripostes++;
  game.audio.playRiposte(weapon.style);
  vfx.addText(p.x, p.y - 52, trait.name, trait.color, 18, -66, 0.65);
  vfx.addRing(p.x, p.y, 94, trait.color, 4, 0.23);
  if (weapon.style === "arc" || weapon.style === "twin") {
    const twin = weapon.style === "twin";
    for (const angle of twin ? [aim - 0.52, aim + 0.52] : [aim]) {
      game.bullets.push({
        x: p.x, y: p.y, angle, vx: Math.cos(angle) * 870, vy: Math.sin(angle) * 870,
        r: twin ? 10 : 28, life: twin ? 0.86 : 0.68, color: trait.color,
        dmg: Math.round((twin ? 38 : 58) * p.dmgMult), friendly: true,
        homing: twin, isWave: !twin, pierce: !twin, hitSet: new Set(),
      });
    }
  }
  return trait;
}

export function drawCharge(ctx, p, weapon, time) {
  const trait = weapon.riposte ?? traits[weapon.style] ?? traits.arc;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.strokeStyle = trait.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 44, -Math.PI / 2, Math.PI * 2 * p.riposte / 1.5 - Math.PI / 2);
  ctx.stroke();
  ctx.rotate(time * 5);
  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI * 2 / 3);
    ctx.fillStyle = "#fff";
    ctx.fillRect(-2, -49, 4, 10);
  }
  ctx.restore();
}
