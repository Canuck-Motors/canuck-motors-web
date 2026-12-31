type Paint = CanvasRenderingContext2D;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const u = clamp(v); return u * u * (3 - 2 * u); };

// Drawn on 640 x 530. The artwork (public/chat/santa.webp) faces right and is mirrored here.
const LAND = 2.1; // seconds until the sleigh is in place
const SIZE = 0.51;
const TOP = 81;

// Each piece in the picture: x, y, width, height, then where it belongs in the whole drawing, then its joint
type Piece = readonly [number, number, number, number, number, number, number, number];
const BASE = [0, 0, 1184, 628, 50, 72] as const;
const PIECES = {
  arm: [0, 631, 126, 145, 234, 163, 325.4, 269.8],
  d2ff: [129, 631, 63, 95, 1178, 572, 1205.2, 591.0],
  d2fn: [195, 631, 64, 132, 1093, 571, 1118.8, 591.0],
  d1ff: [262, 631, 62, 115, 921, 572, 957.0, 591.0],
  d1fn: [327, 631, 70, 87, 854, 574, 898.9, 586.0],
  d2ha: [400, 631, 78, 63, 855, 648, 918.0, 664.0],
  d2hb: [481, 631, 82, 81, 918, 662, 982.7, 675.6],
  d1ha: [566, 631, 82, 108, 632, 589, 695.5, 610.0],
  d1hb: [651, 631, 54, 48, 693, 638, 730.4, 652.4],
} as const satisfies Record<string, Piece>;

// Where the sleigh is: in from the right, a swoop down and up, then a gentle hover. x > 0 is still off to the right.
function flight(t: number) {
  const u = clamp(t / LAND);
  const left = 1 - u;
  const after = Math.max(0, t - LAND);
  const settle = Math.exp(-after * 3.2) * Math.sin(after * 8);
  return {
    x: 690 * left ** 1.75 - 9 * settle,
    y: -44 * left ** 2 + 30 * Math.sin(u * Math.PI) * u - 6 * settle + 4 * Math.sin(after * 2.6) * ease(after),
    tilt: 0.15 * left * Math.cos(u * 3) - 0.07 * Math.sin(u * Math.PI) * u + 0.025 * settle,
  };
}

function star(c: Paint, x: number, y: number, r: number, turn: number) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = turn + (i * Math.PI) / 4;
    const k = i % 2 ? r * 0.3 : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.fill();
}

type Wrap = readonly [light: string, main: string, dark: string, ribbon: string, ribbonDark: string];
const RED: Wrap = ["#ff5a4c", "#d91d1f", "#8c0c12", "#ffd263", "#d8912a"];
const GREEN: Wrap = ["#4fc463", "#1f9140", "#0c5426", "#ffd263", "#d8912a"];
const GOLD: Wrap = ["#ffe08a", "#f0ad35", "#ad6a14", "#e0262a", "#970f16"];
const BLUE: Wrap = ["#6b8dff", "#2f4fc4", "#17276f", "#fff2dc", "#cdb48c"];

function face(c: Paint, points: number[], color: string | CanvasGradient) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

// A wrapped box seen from the front corner. Its bottom middle is at 0,24.
function gift(c: Paint, [light, main, dark, ribbon, ribbonDark]: Wrap) {
  const front = c.createLinearGradient(-26, -8, 8, 26);
  front.addColorStop(0, light); front.addColorStop(0.45, main); front.addColorStop(1, dark);
  face(c, [-25, -6, 9, -3, 9, 26, -23, 21], front);
  face(c, [9, -3, 26, -9, 24, 18, 9, 26], dark);
  face(c, [-11, -5, -3, -4, -3, 24, -10, 23], ribbon);
  face(c, [15, -5, 20, -7, 19, 21, 15, 23], ribbonDark);
  // Lid
  face(c, [-28, -14, 10, -11, 10, -2, -27, -5], main);
  face(c, [10, -11, 29, -17, 28, -8, 10, -2], dark);
  face(c, [-28, -14, -6, -21, 29, -17, 10, -11], light);
  face(c, [-12, -13, -3, -12, -3, -3, -12, -4], ribbon);
  face(c, [15, -13, 21, -15, 21, -6, 15, -4], ribbonDark);
  face(c, [-12, -13, 9, -20, 17, -19, -3, -12], ribbon);
  face(c, [-15, -18, -6, -21, 21, -15, 15, -13], ribbon);
  // Bow
  for (const side of [-1, 1]) {
    c.save();
    c.translate(1, -17);
    c.scale(side, 1);
    c.fillStyle = ribbon;
    c.fill(new Path2D("M0 0C2 -13 15 -20 19 -12C22 -5 10 0 0 0Z"));
    c.fillStyle = ribbonDark;
    c.fill(new Path2D("M3 -2C6 -9 13 -13 15 -9C16 -5 9 -2 3 -2Z"));
    c.restore();
  }
  c.fillStyle = ribbon;
  c.beginPath(); c.ellipse(1, -18, 4.6, 4, 0, 0, 7); c.fill();
}

// Presents thrown from the sleigh: when, where each comes to rest, its size, its lean and its paper
const GIFTS = [
  [1.25, 128, 488, 0.98, -0.07, GREEN],
  [1.5, 238, 495, 1.12, 0.05, GOLD],
  [1.75, 330, 487, 0.94, -0.05, RED],
  [2.05, 446, 494, 1.14, 0.06, BLUE],
  [2.4, 562, 488, 1.02, -0.06, GREEN],
] as const;
const FALL = 0.85;

function presents(c: Paint, t: number) {
  for (const [from, x, y, size, lean, wrap] of GIFTS) {
    const age = t - from;
    if (age <= 0) continue;
    const start = flight(from);
    const sx = Math.min(610, 545 + start.x);
    const sy = 306 + start.y;
    const p = clamp(age / FALL);
    const after = Math.max(0, age - FALL);
    // Two bounces, each lower than the last
    const hop = after < 0.36 ? 34 * Math.sin((after / 0.36) * Math.PI) : after < 0.58 ? 11 * Math.sin(((after - 0.36) / 0.22) * Math.PI) : 0;
    const hit = Math.exp(-after * 13) * (after > 0 ? 1 : 0);
    const roll = clamp((age) / (FALL + 0.36));
    const px = sx + (x - sx) * (1 - (1 - p) ** 1.25);
    const py = sy - 40 * Math.sin(p * Math.PI) * (1 - p) + (y - sy) * p ** 2.1 - hop;

    const near = clamp((py - 340) / 150);
    c.fillStyle = `rgba(0,0,0,${0.3 * near * near})`;
    c.beginPath(); c.ellipse(px, y + 24 * size, 27 * size * (0.55 + 0.45 * near), 4.5, 0, 0, 7); c.fill();

    c.save();
    c.translate(px, py + 24 * size);
    c.scale(1 + 0.2 * hit, 1 - 0.22 * hit);
    c.translate(0, -24 * size);
    c.rotate(lean - 6.28 * (1 - roll) ** 1.4 * (after > 0.36 ? 0 : 1));
    c.scale(size * ease(age / 0.16), size * ease(age / 0.16));
    gift(c, wrap);
    c.restore();

    // Snow and glitter kicked up as it lands
    if (after > 0 && after < 0.6) {
      const q = after / 0.6;
      for (let i = 0; i < 10; i++) {
        const dir = i % 2 ? 1 : -1;
        const far = dir * (16 + ((i * 37) % 24)) * Math.sqrt(q) * 1.4;
        c.globalAlpha = (1 - q) * 0.9;
        c.fillStyle = i % 3 ? "#fff" : "#ffd45e";
        const sy2 = y + 22 * size - Math.sin(q * Math.PI) * (6 + ((i * 13) % 16));
        if (i % 3) { c.beginPath(); c.arc(px + far, sy2, 2 + (i % 4), 0, 7); c.fill(); }
        else star(c, px + far, sy2 - 6, 7, i);
      }
      c.globalAlpha = 1;
    }
  }
}

const sheet = () => Object.assign(document.createElement("canvas"), { width: 1250, height: 740 });
let stage: HTMLCanvasElement | undefined;
let wave: HTMLCanvasElement | undefined;

// Axel's Christmas intro: Santa and two reindeer fly in from the right, he waves, and presents tumble out of the sleigh.
export function santa(c: Paint, image: HTMLImageElement, t: number) {
  const now = flight(t);
  const gallop = 1 - 0.5 * ease((t - LAND) / 0.9);
  const step = t * 10.5;

  // 1. Put the drawing together with the arm and legs at this moment's angle
  stage ??= sheet();
  wave ??= sheet();
  const s = stage.getContext("2d");
  const w = wave.getContext("2d");
  if (!s || !w) return;
  s.clearRect(0, 0, 1250, 740);
  const put = ([x, y, wide, high, atX, atY, jx, jy]: Piece, turn: number) => {
    s.save();
    s.translate(jx, jy);
    s.rotate(turn);
    s.drawImage(image, x, y, wide, high, atX - jx, atY - jy, wide, high);
    s.restore();
  };
  const swing = (delay: number, size: number) => size * Math.sin(step - delay) * gallop;
  // Far hind legs go under the bodies, front legs over them
  put(PIECES.d2ha, swing(1.5, 0.2));
  put(PIECES.d2hb, swing(1.0, 0.18));
  put(PIECES.d1hb, swing(0.6, 0.2));
  put(PIECES.d1ha, swing(0.1, 0.16));
  s.drawImage(image, 0, 0, BASE[2], BASE[3], BASE[4], BASE[5], BASE[2], BASE[3]);
  put(PIECES.d2ff, swing(3.6, 0.2));
  put(PIECES.d2fn, swing(4.1, 0.17));
  put(PIECES.d1ff, swing(2.7, 0.2));
  put(PIECES.d1fn, swing(3.2, 0.17));
  put(PIECES.arm, 0.2 * Math.sin(t * 8.5) * ease((t - 0.5) / 0.5) * (1 - ease((t - 4.4) / 0.5)) - 0.02);

  // A wave runs through the reins, so the reindeer bound while the sleigh stays steady
  w.clearRect(0, 0, 1250, 740);
  for (let x = 40; x < 1246; x += 6) {
    const loose = ease((x - 590) / 260);
    w.drawImage(stage, x, 0, 6, 740, x, gallop * (15 * Math.sin(step - x * 0.0052) * loose + 3 * Math.sin(step * 0.5) * (1 - loose)), 6, 740);
  }

  // 2. Glitter shaken off the runners and hooves, left behind in the air
  for (let i = 0; i < 110; i++) {
    const born = i * 0.042;
    const age = t - born;
    if (age <= 0 || age > 1.3) continue;
    const at = flight(born);
    const along = (i * 83) % 560;
    c.globalAlpha = (1 - age / 1.3) * 0.95;
    c.fillStyle = i % 3 ? "#ffc93f" : "#fff0b8";
    star(c, 40 + along + at.x + age * 55, 424 - (along < 300 ? 14 : 0) + ((i * 29) % 26) - 13 + at.y + age * age * 34, (3 + (i % 5) * 1.7) * (1 - age * 0.45), age * 3 + i);
  }
  c.globalAlpha = 1;

  // 3. Draw it mirrored, facing the way he flies
  c.save();
  c.translate(320 + now.x, 300 + now.y);
  c.rotate(-now.tilt);
  c.translate(300, TOP - 300);
  c.scale(-SIZE, SIZE);
  c.drawImage(wave, -BASE[4], 0);
  c.restore();

  presents(c, t);
  if (t >= 5) { stage.width = wave.width = 0; stage = wave = undefined; } // finished: give the memory back

  // 4. Light snow in front
  c.fillStyle = "#fff";
  for (let i = 0; i < 30; i++) {
    const y = (i * 53 + t * (38 + i * 1.5)) % 400;
    c.globalAlpha = Math.sin((Math.PI * y) / 400) * 0.8;
    c.beginPath();
    c.arc(18 + ((i * 139) % 606) + Math.sin(t * 1.4 + i) * 12, 118 + y, 1.6 + (i % 3), 0, 7);
    c.fill();
  }
  c.globalAlpha = 1;
}
