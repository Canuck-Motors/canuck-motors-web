// Axel's Halloween intro, 392 x 480. Ansaf's zombie artwork is cut into moving parts (public/chat/zombie.webp):
// a coffin rattles, a hand slaps over the rim, the lid bursts open and he climbs out and lunges.
type Paint = CanvasRenderingContext2D;

// Each part: [x, y, width, height] in the sheet, then [x, y, width, height] in the original picture
const PARTS = {
  body: [0, 0, 554, 355, 372, 470, 923, 592],
  head: [558, 0, 345, 336, 505, 100, 575, 560],
  arm: [0, 359, 306, 277, 240, 600, 510, 462],
  pumpkin: [310, 359, 210, 190, 22, 768, 350, 317],
  moon: [524, 359, 160, 162, 985, 235, 267, 270],
  grip: [688, 359, 192, 126, 925, 920, 320, 210],
  jaw: [884, 359, 120, 78, 755, 535, 200, 130],
} as const;
// Where the picture sits on the canvas
const SCALE = 0.3;
const LEFT = 3.5;
const TOP = 74;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const u = clamp(v); return u * u * (3 - 2 * u); };
const span = (t: number, from: number, to: number) => ease((t - from) / (to - from));
const noise = (t: number, seed: number) => Math.sin(t * 7.3 + seed) * 0.5 + Math.sin(t * 13.1 + seed * 2.7) * 0.3 + Math.sin(t * 23.7 + seed * 5.1) * 0.2;
// Undead twitch: still most of the time, then one sudden jerk
const twitch = (t: number, seed: number) => {
  const p = (t * 1.1 + seed) % 1;
  return p < 0.15 ? Math.sin((p / 0.15) * Math.PI) * (Math.sin(Math.floor(t * 1.1 + seed) * 9.7 + seed) > 0 ? 1 : -1) : 0;
};
// Shoots past the target, then settles
const spring = (t: number, from: number, length: number) => {
  const p = (t - from) / length;
  return p <= 0 ? 0 : 1 - Math.exp(-5.2 * p) * Math.cos(p * 7.5);
};

function glow(c: Paint, x: number, y: number, r: number, rgb: string, alpha: number) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, `rgba(${rgb},${clamp(alpha)})`);
  light.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = light;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function bat(c: Paint, x: number, y: number, size: number, flap: number, alpha: number) {
  c.save();
  c.translate(x, y);
  c.scale(size, size * flap);
  c.globalAlpha = clamp(alpha);
  c.fillStyle = "#1c0405";
  c.strokeStyle = "rgba(230,45,40,.75)";
  c.lineWidth = 1.1;
  const shape = new Path2D("M0 0L-4 -7L-5 -3Q-18 -11 -23 0Q-13 -2 -12 5Q-5 2 0 11Q5 2 12 5Q13 -2 23 0Q18 -11 5 -3L4 -7Z");
  c.fill(shape);
  c.stroke(shape);
  c.restore();
}

// ---------- Coffin, lying on its side towards us ----------
const RIM = "M0 398L144 390.500L392 382";
const FRONT = new Path2D(`${RIM}V466L376 474H22L0 462Z`);
const ABOVE = new Path2D(`${RIM}V0H0Z`); // everything inside the coffin is only visible above its rim

function planks(c: Paint, shape: Path2D, top: number, bottom: number) {
  const wood = c.createLinearGradient(0, top, 0, bottom);
  wood.addColorStop(0, "#2b1514");
  wood.addColorStop(0.25, "#190c0d");
  wood.addColorStop(1, "#070405");
  c.fillStyle = wood;
  c.fill(shape);
  c.save();
  c.clip(shape);
  c.lineWidth = 0.8;
  for (let i = 0; i < 30; i++) {
    const y = top + ((i * 31) % 100) / 100 * (bottom - top);
    const x = (i * 83) % 392;
    c.strokeStyle = i % 3 ? "rgba(0,0,0,.6)" : "rgba(190,80,64,.2)";
    c.beginPath();
    c.moveTo(x - 50, y + 2);
    c.bezierCurveTo(x - 15, y - 3, x + 25, y + 4, x + 70, y - 2);
    c.stroke();
  }
  c.restore();
}

function front(c: Paint, light: number) {
  planks(c, FRONT, 384, 474);
  c.save();
  c.clip(FRONT);
  c.lineWidth = 2;
  c.strokeStyle = "rgba(0,0,0,.75)";
  c.stroke(new Path2D("M0 428L392 415M0 452L392 445"));
  // Claw marks and the carved name
  c.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    c.lineWidth = 2.3 - i * 0.3;
    c.strokeStyle = "#030101";
    c.beginPath();
    c.moveTo(318 + i * 9, 410 + i);
    c.quadraticCurveTo(309 + i * 9, 430, 300 + i * 9, 452 - i * 3);
    c.stroke();
  }
  c.textAlign = "center";
  c.font = "900 40px Georgia, serif";
  c.fillStyle = "#000";
  c.fillText("R.I.P", 191, 447);
  c.fillStyle = `rgba(214,40,40,${0.5 + 0.45 * light})`;
  c.fillText("R.I.P", 192.5, 448.5);
  c.restore();
  c.lineWidth = 5;
  c.strokeStyle = "#0a0405";
  c.stroke(new Path2D(RIM));
  c.lineWidth = 1.8;
  c.strokeStyle = `rgba(255,70,55,${0.35 + 0.65 * light})`;
  c.stroke(new Path2D(RIM));
}

// The lid turns on its far edge. angle 0 = shut, PI = thrown right back
function lid(c: Paint, angle: number, alpha: number) {
  const cos = Math.cos(angle);
  const up = Math.sin(angle) * 118;
  const [ax, ay, bx, by] = [34 - 34 * cos, 356 + 42 * cos - up, 362 + 30 * cos, 344 + 38 * cos - up];
  const shape = new Path2D(`M34 356L362 344L${bx} ${by}L${ax} ${ay}Z`);
  c.save();
  c.globalAlpha *= clamp(alpha);
  planks(c, shape, Math.min(ay, 344), Math.max(by, 356));
  c.lineJoin = "round";
  c.lineWidth = 5;
  c.strokeStyle = "#0a0405";
  c.stroke(shape);
  c.lineWidth = 1.5;
  c.strokeStyle = "rgba(255,80,60,.65)";
  c.stroke(shape);
  c.lineWidth = 6;
  c.strokeStyle = "#1d0d0d";
  c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
  c.restore();
}

export function zombie(c: Paint, sheet: HTMLImageElement, t: number) {
  const part = (name: keyof typeof PARTS) => {
    const [sx, sy, sw, sh, x, y, w, h] = PARTS[name];
    c.drawImage(sheet, sx, sy, sw, sh, x, y, w, h);
  };
  // Work in the picture's own coordinates, turned and scaled around a point
  const pose = (x: number, y: number, turn: number, scale: number, dx = 0, dy = 0) => {
    c.translate(x + dx, y + dy);
    c.rotate(turn);
    c.scale(scale, scale);
    c.translate(-x, -y);
  };
  const picture = () => { c.translate(LEFT, TOP); c.scale(SCALE, SCALE); };

  const knock = (at: number, power: number) => { const p = (t - at) / 0.22; return p > 0 && p < 1 ? Math.sin(p * Math.PI) * power : 0; };
  const thump = knock(0.18, 0.6) + knock(0.5, 0.8) + knock(0.74, 0.7) + knock(0.94, 1);
  const ajar = span(t, 1.02, 1.16) * 0.17;
  const burst = clamp((t - 1.46) / 0.3);
  const open = burst > 0 ? ajar + (Math.PI * 0.93 - ajar) * burst ** 1.7 : ajar + thump * 0.1;
  const light = clamp(0.25 + thump * 0.6 + span(t, 1.4, 1.7)) * (0.9 + 0.1 * noise(t, 4));
  const rise = spring(t, 1.62, 0.95);
  const lunge = Math.sin(clamp((t - 2.05) / 0.6) * Math.PI);
  const idle = span(t, 2.5, 3);
  const shake = thump * 2 + Math.exp(-Math.abs(t - 1.7) * 9) * 5 + lunge * 1.8;

  c.save();
  c.globalAlpha = clamp(t * 5);
  c.translate(noise(t * 5, 1) * shake, noise(t * 5, 8) * shake);

  // Blood-red light, black smoke and the moon
  glow(c, 214, 268, 176, "196,18,18", 0.16 + 0.5 * light * span(t, 1.3, 1.9));
  const moon = span(t, 0.1, 1.9);
  c.save();
  c.globalAlpha *= moon;
  picture();
  c.translate(0, 190 * (1 - moon));
  part("moon");
  c.restore();
  for (let i = 0; i < 8; i++) {
    const x = 196 + 142 * Math.sin(i * 2.2 + t * 0.32);
    const y = 300 - ((i * 37 + t * 15) % 130);
    glow(c, x, y, 34 + (i % 3) * 8, i % 2 ? "12,3,4" : "138,14,14", (0.24 + 0.2 * light) * span(t, 0.6, 2) * Math.sin(Math.PI * ((i * 37 + t * 15) % 130) / 130));
  }

  if (t < 2.05) lid(c, open, open > 0.4 ? 1 - span(t, 1.76, 2.02) : 0);
  // Inside of the coffin
  if (open > 0.02) {
    c.fillStyle = "#050102";
    c.fill(new Path2D("M0 398L34 356L362 344L392 382L144 390.500Z"));
    c.save();
    c.clip(ABOVE);
    glow(c, 200, 372, 150, "255,48,30", (0.2 + 0.7 * span(t, 1.1, 1.65)) * (0.85 + 0.15 * noise(t, 6)));
    c.restore();
  }

  // Bats burst out with him, behind his back
  for (let i = 0; i < 9; i++) {
    const p = (t - 1.6 - i * 0.07) / 1.5;
    if (p <= 0 || p >= 1) continue;
    const dir = i % 2 ? 1 : -1;
    bat(c, 196 + dir * p * (70 + ((i * 41) % 110)), 330 - p * (110 + ((i * 53) % 130)) + Math.sin(p * 9 + i) * 9, 0.45 + p * 0.7, 0.75 + 0.6 * Math.sin(p * 42 + i), Math.sin(Math.PI * p) * 1.4);
  }

  if (rise > 0) {
    const sway = Math.sin(t * 1.9) * idle;
    c.save();
    c.clip(ABOVE);
    picture();
    pose(800, 1040, 0.012 * sway + 0.02 * lunge, 1 + 0.075 * lunge + 0.008 * Math.sin(t * 2.7) * idle, 0, 660 * (1 - rise));

    part("body");

    // Head lolls, then snaps back
    c.save();
    pose(900, 640, (1 - clamp(rise)) * 0.32 + 0.045 * sway + 0.075 * twitch(t, 0.35) - 0.07 * lunge, 1 + 0.05 * lunge, 0, 5 * Math.sin(t * 2.7) * idle);
    part("head");
    // Jaw drops open; the gap behind it is the dark of his mouth
    const bite = clamp(lunge * 1.2 + idle * (0.3 + 0.32 * Math.sin(t * 3.4) + 0.3 * Math.abs(twitch(t, 0.1))));
    if (bite > 0.01) {
      c.save();
      pose(915, 520, 0.075 * bite, 1, -3 * bite, 26 * bite);
      part("jaw");
      c.restore();
    }
    // Eyes burn brighter as he lunges
    const burn = 0.42 + 0.2 * noise(t * 0.7, 3) + 0.6 * lunge;
    c.globalCompositeOperation = "lighter";
    for (const [x, y] of [[713, 450], [853, 385]]) {
      glow(c, x, y, 125, "255,20,12", burn * 0.75);
      glow(c, x, y, 34, "255,190,170", burn * 0.7);
    }
    for (const [x, y] of [[565, 520], [1045, 385]]) glow(c, x, y, 80, "255,20,12", 0.22 + 0.16 * Math.sin(t * 5));
    c.globalCompositeOperation = "source-over";
    c.restore();
    c.restore();
  }

  // The pumpkin drops onto the rim and lights up
  const fall = clamp((t - 1.95) / 0.3);
  if (fall > 0) {
    const land = Math.exp(-Math.max(0, t - 2.25) * 7) * Math.sin(Math.max(0, t - 2.25) * 20);
    const lit = span(t, 2.3, 2.5) * (0.8 + 0.2 * noise(t * 1.6, 5));
    c.save();
    picture();
    c.translate(197, 1072);
    c.rotate(0.03 * land + 0.35 * (1 - fall));
    c.scale(1 + 0.09 * land, 1 - 0.09 * land);
    c.translate(-197, -1072 - 640 * (1 - fall ** 2));
    glow(c, 197, 960, 270, "255,110,20", lit * 0.4);
    part("pumpkin");
    c.globalCompositeOperation = "lighter";
    glow(c, 205, 965, 150, "255,120,20", lit * 0.4);
    c.restore();
  }

  // The arm swings up and grabs at the viewer, in front of the pumpkin
  const thrust = spring(t, 2.02, 0.5);
  if (rise > 0) {
    c.save();
    c.clip(ABOVE);
    picture();
    pose(800, 1040, 0.02 * lunge, 1 + 0.075 * lunge, 0, 660 * (1 - rise));
    const reach = 0.93 + 0.09 * thrust + 0.24 * lunge + 0.035 * Math.sin(t * 2.3) * idle;
    pose(690, 800, 0.03 * Math.sin(t * 1.7) * idle + 0.05 * twitch(t, 0.7) + 0.2 * (1 - clamp(thrust)), reach);
    part("arm");
    c.restore();
  }

  front(c, light);

  // Before he shows himself, one hand slaps over the rim and stays there
  const slap = spring(t, 1.06, 0.4);
  if (slap > 0) {
    c.save();
    picture();
    pose(1100, 1000, 0.05 * twitch(t, 0.55) * idle, 1, 0, -120 * (1 - slap));
    c.globalAlpha *= clamp((t - 1.06) * 9);
    part("grip");
    c.restore();
  }
  // Shut lid lies on top of the rim until it bursts
  if (open <= 0.4) lid(c, open, 1);
  if (open <= 0.4) {
    c.globalCompositeOperation = "lighter";
    glow(c, 196, 386, 150, "255,30,20", 0.12 + 0.4 * thump + ajar * 1.6);
    c.globalCompositeOperation = "source-over";
  }
  c.restore();

  // A pair keeps circling
  for (let i = 0; i < 2; i++) {
    bat(c, 58 + i * 26 + Math.sin(t * 1.1 + i * 2) * 26, 168 + i * 62 + Math.cos(t * 1.5 + i) * 14, 0.6 + i * 0.35, 0.8 + 0.5 * Math.sin(t * 15 + i * 2), span(t, 2.6, 3.1));
  }
}
