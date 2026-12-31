type Paint = CanvasRenderingContext2D;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const u = clamp(v); return u * u * (3 - 2 * u); };

// Drawn on 540 x 600, then shrunk to fit a 430 x 488 canvas so he is about as big as Santa. The artwork (public/chat/bunny-cart.webp) faces right and is mirrored here,
// except the sign, so its words can be read.
const LAND = 2.1; // seconds until the cart has stopped
const SIZE = 0.5;
const TOP = 112;
const RIGHT = 640; // screen x of the drawing's left edge, after mirroring
const AXLE = 47; // wheel size on screen, so the turning matches the distance rolled

// Each piece in the picture: x, y, width, height, then where it belongs in the whole drawing, then its joint
type Piece = readonly [number, number, number, number, number, number, number, number];
const BASE = [0, 0, 841, 736, 229, 106] as const;
const PIECES = {
  wheelBack: [0, 739, 175, 182, 379, 682, 466.4, 772.8],
  wheelFront: [178, 739, 145, 136, 756, 755, 828.0, 822.5],
  wheelFar: [326, 739, 72, 93, 883, 782, 918.2, 828.0],
  butterfly: [401, 739, 127, 118, 1002, 105, 1056.2, 191.4],
  sign: [531, 739, 419, 387, 794, 130, 869.4, 450.8],
  paw: [0, 1129, 162, 162, 393, 283, 511.5, 410.3],
  earBack: [165, 1129, 303, 168, 298, 58, 563.0, 180.3],
  earFront: [471, 1129, 162, 180, 573, 0, 679.0, 138.0],
} as const satisfies Record<string, Piece>;

// Where the cart is: rolling in from the right, over two bumps, braking to a stop. x > 0 is still off to the right.
function ride(t: number) {
  const u = clamp(t / LAND);
  const after = Math.max(0, t - LAND);
  const stop = Math.exp(-after * 4) * Math.sin(after * 11);
  const bump = (at: number, high: number) => { const p = (t - at) / 0.34; return p > 0 && p < 1 ? high * Math.sin(p * Math.PI) : 0; };
  return {
    x: 600 * (1 - u) ** 1.8 - 7 * stop,
    lift: bump(0.75, 20) + bump(1.4, 13),
    tilt: 0.07 * Math.sin(clamp((t - 0.72) / 0.42) * 6.28) + 0.045 * Math.sin(clamp((t - 1.38) / 0.42) * 6.28) + 0.06 * stop,
  };
}

const EGG = "M0-29C-14-29-23-7-23 6-23 20-13 28 0 28S23 20 23 6C23-7 14-29 0-29Z";
type Shell = readonly [light: string, main: string, dark: string, daisies: boolean];
const SHELLS: Shell[] = [
  ["#8fdcff", "#3db1ee", "#1b6fb4", false],
  ["#d9a4ff", "#a85fdc", "#6a2ba3", true],
  ["#ffe173", "#ffbf26", "#d07f0a", true],
  ["#ffb5d3", "#f4709f", "#b83a6d", false],
  ["#b8ee8a", "#74c83e", "#3c8418", true],
];

function daisy(c: Paint, x: number, y: number, r: number, turn: number) {
  c.fillStyle = "#fffaf4";
  for (let i = 0; i < 5; i++) {
    const a = turn + i * 1.257;
    c.beginPath(); c.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.82, r * 0.62, a, 0, 7); c.fill();
  }
  c.fillStyle = "#ffb91f";
  c.beginPath(); c.arc(x, y, r * 0.55, 0, 7); c.fill();
}

// An egg like the ones in the cart, standing on 0,28
function egg(c: Paint, [light, main, dark, daisies]: Shell) {
  const outline = new Path2D(EGG);
  c.save();
  c.fillStyle = main;
  c.fill(outline);
  c.clip(outline);
  if (daisies) {
    daisy(c, -7, -7, 5.4, 0.3); daisy(c, 12, 4, 5.4, 0.9); daisy(c, -9, 15, 5.2, 0);
    daisy(c, 9, -21, 4.6, 0.5); daisy(c, 9, 25, 4.8, 0.2); daisy(c, -23, 3, 4.4, 0);
  } else {
    c.strokeStyle = "#fff8f8"; c.lineWidth = 4.2;
    c.stroke(new Path2D("M-26-13Q0-22 26-15M-26-1Q0-10 26-3M-26 11Q0 3 26 10M-26 23Q0 15 26 22"));
  }
  const round = c.createRadialGradient(-8, -13, 2, -2, -2, 34);
  round.addColorStop(0, "rgba(255,255,255,.6)");
  round.addColorStop(0.3, "rgba(255,255,255,.08)");
  round.addColorStop(0.62, "rgba(0,0,0,0)");
  round.addColorStop(1, dark);
  c.fillStyle = round;
  c.fillRect(-30, -34, 60, 66);
  c.fillStyle = light; c.globalAlpha *= 0.7;
  c.beginPath(); c.ellipse(-9, -14, 3.4, 6, 0.5, 0, 7); c.fill();
  c.restore();
}

// Eggs that hop out of the cart: when, where each comes to rest, its size, its lean and its shell
const EGGS = [
  [0.95, 66, 548, 0.92, -0.16, 1],
  [1.25, 154, 556, 1.04, 0.12, 0],
  [1.55, 262, 549, 0.94, -0.1, 2],
  [1.9, 362, 556, 1.06, 0.14, 3],
  [2.35, 470, 549, 0.96, -0.12, 4],
] as const;
const FALL = 0.8;

function eggs(c: Paint, t: number) {
  for (const [from, x, y, size, lean, shell] of EGGS) {
    const age = t - from;
    if (age <= 0) continue;
    const start = ride(from);
    const sx = Math.min(520, 330 + start.x);
    const sy = 372 - start.lift;
    const p = clamp(age / FALL);
    const after = Math.max(0, age - FALL);
    const hop = after < 0.34 ? 32 * Math.sin((after / 0.34) * Math.PI) : after < 0.56 ? 11 * Math.sin(((after - 0.34) / 0.22) * Math.PI) : 0;
    const press = after > 0 ? 0.2 * Math.exp(-after * 9) * Math.cos(after * 20) : -0.08 * p;
    const wobble = 0.24 * Math.exp(-Math.max(0, after - 0.3) * 2.6) * Math.sin((after - 0.3) * 11) * (after > 0.3 ? 1 : 0);
    const px = sx + (x - sx) * (1 - (1 - p) ** 1.25);
    const py = sy - 52 * Math.sin(p * Math.PI) * (1 - p) + (y - sy) * p ** 2.1 - hop;
    const spin = clamp(age / (FALL + 0.34));

    // Grass and a daisy spring up where it lands
    const sprout = after > 0 ? 1 - Math.exp(-after * 7) * Math.cos(after * 14) : 0;
    if (sprout) {
      const foot = y + 27 * size;
      for (let i = 0; i < 9; i++) {
        const k = i - 4;
        const tall = (15 + ((i * 7) % 12)) * sprout;
        const bx = x + k * 7.5;
        c.fillStyle = i % 2 ? "#7fb52b" : "#a4d13c";
        c.beginPath();
        c.moveTo(bx - 3.4, foot + 3);
        c.quadraticCurveTo(bx - 1 + k, foot - tall * 0.6, bx + k * 2.4, foot - tall);
        c.quadraticCurveTo(bx + 3 + k, foot - tall * 0.5, bx + 3.4, foot + 3);
        c.fill();
      }
    }

    c.save();
    c.translate(px, py + 28 * size);
    c.scale(size * (1 + press), size * (1 - press));
    c.translate(0, -28);
    c.rotate(lean + wobble - 6.28 * (1 - spin) ** 1.4 * (after > 0.34 ? 0 : 1));
    const pop = ease(age / 0.16);
    c.scale(pop, pop);
    egg(c, SHELLS[shell]);
    c.restore();

    if (sprout) {
      const foot = y + 27 * size;
      const side = lean > 0 ? -1 : 1;
      for (let i = 0; i < 5; i++) {
        const bx = x + (i - 2) * 11;
        c.fillStyle = i % 2 ? "#93c433" : "#b6dd4b";
        c.beginPath(); c.moveTo(bx - 4, foot + 5); c.quadraticCurveTo(bx, foot - 6 * sprout, bx + (i - 2) * 1.5, foot - (7 + ((i * 5) % 6)) * sprout); c.quadraticCurveTo(bx + 4, foot - 3, bx + 4, foot + 5); c.fill();
      }
      daisy(c, x + side * 27, foot - 3, 4.2 * Math.max(0, sprout), t * 0.2);
    }
  }
}

// Axel's Easter intro: the bunny rolls in from the right in his basket cart, waving, and eggs hop out along the way.
export function bunny(c: Paint, image: HTMLImageElement, t: number) {
  c.save();
  c.translate(8, 26);
  c.scale(0.77, 0.77);
  const now = ride(t);
  const idle = ease((t - LAND) / 0.6);
  const rolling = 1 - ease((t - LAND + 0.35) / 0.4);

  // Dust kicked up behind the back wheel
  for (let i = 0; i < 26; i++) {
    const born = 0.1 + i * 0.075;
    const age = t - born;
    if (age <= 0 || age > 0.95 || born > LAND - 0.15) continue;
    const at = ride(born);
    const p = age / 0.95;
    const x = RIGHT - 250 * SIZE + at.x + 20 + p * 44 + ((i * 17) % 22);
    const y = TOP + 850 * SIZE - p * (22 + ((i * 13) % 26));
    const r = 8 + ((i * 7) % 9) + p * 17;
    const puff = c.createRadialGradient(x - r * 0.2, y - r * 0.3, 0, x, y, r);
    puff.addColorStop(0, "rgba(255,248,238,.95)");
    puff.addColorStop(0.7, "rgba(247,226,206,.7)");
    puff.addColorStop(1, "rgba(247,226,206,0)");
    c.globalAlpha = (1 - p) * 0.8;
    c.fillStyle = puff;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  }
  c.globalAlpha = 1;

  // Shadow under the cart
  c.fillStyle = "rgba(0,0,0,.24)";
  c.beginPath(); c.ellipse(RIGHT - 640 * SIZE + now.x, TOP + 872 * SIZE, 172 - now.lift, 9 - now.lift * 0.15, 0, 0, 7); c.fill();

  const put = ([x, y, wide, high, atX, atY, jx, jy]: Piece, turn = 0, sx = 1) => {
    c.save();
    c.translate(jx, jy);
    c.rotate(turn);
    c.scale(sx, 1);
    c.drawImage(image, x, y, wide, high, atX - jx, atY - jy, wide, high);
    c.restore();
  };
  // The hub turns inside its rim: a circle seen at an angle, so squeeze, turn and squeeze back
  const spin = (600 - now.x) / AXLE;
  const hub = (piece: Piece, x: number, y: number, rx: number, ry: number) => {
    c.save();
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.clip();
    c.translate(x, y);
    c.scale(rx / ry, 1);
    c.rotate(spin);
    c.scale(ry / rx, 1);
    c.drawImage(image, piece[0], piece[1], piece[2], piece[3], piece[4] - x, piece[5] - y, piece[2], piece[3]);
    c.restore();
  };

  c.save();
  c.translate(RIGHT + now.x, TOP - now.lift);
  c.scale(-SIZE, SIZE);
  c.translate(640, 860); c.rotate(now.tilt); c.translate(-640, -860);

  // Body and basket ride softly on the wheels
  const sway = 0.012 * Math.sin(t * 19) * rolling + 0.012 * Math.sin((t - LAND) * 3.6) * idle;
  const spring = 4 * Math.sin(t * 23) * rolling + 3 * Math.sin((t - LAND) * 7.2) * idle;
  const flop = 0.09 * Math.sin(t * 9) * rolling + 0.05 * Math.sin((t - LAND) * 3.6) * idle;
  put(PIECES.wheelFar);
  c.save();
  c.translate(640, 800); c.rotate(sway); c.translate(-640, -800 + spring);
  c.drawImage(image, 0, 0, BASE[2], BASE[3], BASE[4], BASE[5], BASE[2], BASE[3]);
  put(PIECES.earBack, flop - 0.03 * rolling);
  put(PIECES.earFront, flop * 0.8 - 0.03 * rolling);
  put(PIECES.paw, 0.17 * Math.sin(t * 9) * ease((t - 0.4) / 0.4) * (1 - ease((t - 4.4) / 0.5)));

  // The sign: turned back the right way round, and leaning the other way so it stays on its post
  c.save();
  c.translate(869, 451); c.rotate(0.03 * Math.sin(t * 7) * rolling + 0.02 * Math.sin((t - LAND) * 3.6 + 1) * idle); c.translate(-869, -451);
  c.translate(1009, 327); c.scale(-1, 1); c.rotate(-0.5); c.translate(-1009, -327);
  put(PIECES.sign);
  const flap = 0.72 + 0.28 * Math.cos(t * 17);
  const [, , , , , , bx, by] = PIECES.butterfly;
  c.translate(bx + 3 * Math.sin(t * 3), by - 10 - 7 * Math.sin(t * 4.3)); c.rotate(1.03); c.scale(1, flap); c.rotate(-1.03 + 0.3); c.translate(-bx, -by);
  put(PIECES.butterfly);
  c.restore();
  c.restore();

  put(PIECES.wheelBack);
  hub(PIECES.wheelBack, 451.7, 776.5, 43, 55);
  put(PIECES.wheelFront);
  hub(PIECES.wheelFront, 821.6, 829.8, 36, 42);
  c.restore();

  eggs(c, t);
  c.restore();
}
