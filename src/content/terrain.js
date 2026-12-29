export const layouts = [
  { id: "open_barrels", build({ cx, cy, addPillar, addBarrel }) {
    addBarrel(cx - 280, cy - 110);
    addBarrel(cx + 280, cy - 110);
    addBarrel(cx, cy - 200);
  } },
  { id: "twin_pillars", build({ cx, cy, addPillar, addBarrel }) {
    addPillar(cx - 280, cy - 30, 36);
    addPillar(cx + 280, cy - 30, 36);
    addBarrel(cx - 280, cy - 190);
    addBarrel(cx + 280, cy + 160);
    addBarrel(cx, cy - 170);
  } },
  { id: "quad_cover", build({ cx, cy, addPillar, addBarrel }) {
    addPillar(cx - 310, cy - 155, 34);
    addPillar(cx + 310, cy - 155, 34);
    addPillar(cx - 310, cy + 155, 34);
    addPillar(cx + 310, cy + 155, 34);
    addBarrel(cx, cy - 165);
    addBarrel(cx, cy + 165);
  } },
  { id: "furnace", build({ cx, cy, addPillar, addBarrel }) {
    addPillar(cx - 330, cy, 34);
    addPillar(cx + 330, cy, 34);
    addBarrel(cx - 170, cy - 140);
    addBarrel(cx + 170, cy - 140);
    addBarrel(cx - 170, cy + 140);
    addBarrel(cx + 170, cy + 140);
    addBarrel(cx, cy - 230);
  } },
  { id: "cross_arena", build({ cx, cy, addPillar, addBarrel }) {
    addPillar(cx - 340, cy - 150, 34);
    addPillar(cx + 340, cy - 150, 34);
    addPillar(cx - 340, cy + 150, 34);
    addPillar(cx + 340, cy + 150, 34);
    addBarrel(cx - 190, cy);
    addBarrel(cx + 190, cy);
    addBarrel(cx, cy - 210);
  } },
  { id: "boss_pillars", build({ cx, cy, addPillar, addBarrel }) {
    addPillar(cx - 420, cy - 130, 34);
    addPillar(cx + 420, cy - 130, 34);
    addPillar(cx - 420, cy + 170, 34);
    addPillar(cx + 420, cy + 170, 34);
    addBarrel(cx - 260, cy + 210);
    addBarrel(cx + 260, cy + 210);
  } },
];
