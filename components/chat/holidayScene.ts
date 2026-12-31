// Transparent 392px canvas. Keep the greeting above drawGenie's 27.5% split.
type Paint = CanvasRenderingContext2D;
export type Holiday = "halloween" | "christmas" | "easter";

function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

function glow(c: Paint, x: number, y: number, r: number, color: string) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, "transparent");
  c.fillStyle = light;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function coffin(c: Paint, lid: boolean) {
  const shape = new Path2D("M154 140H238L280 202L246 366H146L112 202Z");
  const wood = c.createLinearGradient(112, 0, 280, 0);
  wood.addColorStop(0, "#311b42");
  wood.addColorStop(0.32, lid ? "#72468a" : "#170f26");
  wood.addColorStop(1, "#280e32");
  c.fillStyle = wood;
  c.fill(shape);
  c.strokeStyle = "#21112d";
  c.lineWidth = 11;
  c.stroke(shape);
  c.strokeStyle = "#e6ad57";
  c.lineWidth = 4;
  c.stroke(shape);
  if (lid) {
    c.save();
    c.clip(shape);
    for (let x = 136; x < 280; x += 29) {
      c.fillStyle = "#1b0d2855";
      c.fillRect(x, 140, 3, 226);
    }
    c.fillStyle = "#ffb34c";
    c.fill(new Path2D("M196 241L184 224L178 239Q140 210 124 243Q150 239 153 262Q171 251 196 280Q219 251 239 262Q243 239 268 243Q252 210 214 239L208 224Z"));
    c.restore();
  }
}

function halloween(c: Paint, image: HTMLImageElement, t: number) {
  const open = ease((t - 0.42) / 1.05);
  const rise = 0.34 * ease((t - 1.02) / 0.52) + 0.66 * ease((t - 1.68) / 0.77);
  c.save();
  c.translate(196, 360);
  c.rotate(0.038 * Math.sin(28 * t) * (1 - open));
  c.translate(-196, -360);
  coffin(c, false);
  glow(c, 196, 250, 135, "rgba(151,255,66," + open + ")");
  // Swing the lid around the left hinge, exposing the inside first.
  c.save();
  c.translate(112, 205);
  c.transform(Math.cos(open * 2.12), -0.14 * Math.sin(open * Math.PI), 0, 1, 0, 0);
  c.translate(-112, -205);
  coffin(c, true);
  c.restore();
  c.restore();

  if (rise > 0) {
    c.save();
    c.clip(new Path2D("M0 108H392V314H270L254 331H138L122 314H0Z"));
    c.translate(196, 377 - rise * 137 + 4 * Math.sin(t * 4));
    c.rotate(0.09 * Math.sin(t * 3.5));
    const size = 142 + 103 * rise;
    c.drawImage(image, -size / 2, -size / 2, size, size);
    c.restore();
    c.fillStyle = "#30163f";
    c.fill(new Path2D("M138 330L254 330L246 366H146Z"));
    c.fillStyle = "#ffc263";
    c.fillRect(138, 330, 116, 5);
  }
  for (let i = 0; i < 6; i++) {
    const p = (t - 0.78 - i * 0.39) / 1.55;
    if (p <= 0 || p >= 1) continue;
    c.save();
    c.translate(196 + (i % 2 ? 1 : -1) * p * 184, 230 - 105 * p + 18 * Math.sin(i + p * 6));
    c.scale(1, 0.9 + 0.55 * Math.sin(p * 27));
    c.globalAlpha = Math.sin(Math.PI * p);
    c.fillStyle = i % 2 ? "#ff982e" : "#ae72ec";
    c.fill(new Path2D("M0 0L-4 -7L-5 -3Q-18 -11 -23 0Q-13 -2 -12 5Q-5 2 0 11Q5 2 12 5Q13 -2 23 0Q18 -11 5 -3L4 -7Z"));
    c.restore();
  }
}

function christmas(c: Paint, image: HTMLImageElement, t: number) {
  // The sleigh and reindeer share one flight path. The harness follows
  // the two attachment points as the reindeer bounds ahead of the runners.
  const flight = 1 - Math.pow(1 - Math.min(t / 2.35, 1), 3);
  const wave = Math.sin(7 * t) * ease(t - 1) * (1 - ease(t - 3.5));
  const lift = 7 * Math.sin(3 * t) + 25 * (1 - flight);
  const stride = 7 * Math.sin(t * 5);
  c.save();
  c.translate(-384 * (1 - flight), lift);
  const y = 190 + stride;
  c.beginPath();
  c.moveTo(249, 278);
  c.quadraticCurveTo(282, 263 + stride, 334, y - 5);
  c.lineWidth = 5;
  c.strokeStyle = "#692605";
  c.stroke();
  c.lineWidth = 2.5;
  c.strokeStyle = "#ffdc7e";
  c.stroke();

  // Santa sits behind the sleigh's curved front, with a pivoting mitten.
  c.save();
  c.translate(57, 122);
  c.scale(0.44, 0.44);
  c.save();
  c.clip(new Path2D("M0 0H300V208H418V418H0Z"));
  c.drawImage(image, 0, 0, 418, 418, 0, 0, 418, 418);
  c.restore();
  c.translate(356, 204);
  c.rotate(wave * 0.19);
  c.drawImage(image, 300, 12, 118, 207, -56, -192, 118, 207);
  c.restore();
  c.drawImage(image, 0, 418, 418, 210, 9, 234, 259, 130);

  c.translate(315, y);
  c.rotate(-0.15 * Math.sin(Math.PI * 2 * flight));
  c.drawImage(image, 422, 0, 318, 334, -68, -71, 136, 142);
  glow(c, 44, -36, 19, "rgba(255,70,35,.8)");
  c.restore();
  c.fillStyle = "white";
  for (let i = 0; i < 24; i++) {
    const dy = (i * 53 + t * (26 + i)) % 268;
    c.globalAlpha = Math.sin(Math.PI * dy / 268) * 0.85;
    c.beginPath();
    c.arc(19 + (i * 79) % 351 + Math.sin(t + i) * 10, 110 + dy, 1.7 + i % 3, 0, 7);
    c.fill();
  }
  c.globalAlpha = 1;
}

function easter(c: Paint, image: HTMLImageElement, t: number) {
  // Two ballistic hops with a short pause on landing.
  const hop = (start: number, duration: number) => Math.max(0, Math.min(1, (t - start) / duration));
  const arc = (p: number) => 4 * p * (1 - p);
  const first = hop(0, 0.86);
  const second = hop(1.01, 0.77);
  const x = -65 + 152 * first + 109 * second;
  const lift = 96 * arc(first) + 74 * arc(second);
  const size = 194 + 68 * ease(t / 1.78);
  c.save();
  c.translate(x, 376 - lift);
  c.rotate(-0.11 * arc(first) + 0.085 * arc(second) + 0.055 * ease(t - 1.8) * Math.sin(t * 3.6));
  c.drawImage(image, -size / 2, -size, size, size);
  c.restore();

  // Painted eggs spring out to either side, settling beside the bunny.
  const egg = new Path2D("M0 -36C-26 -36 -46 36 0 36C46 36 26 -36 0 -36Z");
  for (const side of [-1, 1]) {
    const p = hop(side < 0 ? 1.68 : 1.86, 0.78);
    if (!p) continue;
    c.save();
    c.translate(196 + side * (74 + 40 * p), 337 - arc(p) * 94);
    c.rotate(side * (0.23 + 2.1 * (1 - p)));
    const scale = ease(p * 2);
    c.scale(scale, scale);
    const shell = c.createRadialGradient(-10, -17, 2, 0, 0, 38);
    shell.addColorStop(0, "#fff6db");
    shell.addColorStop(0.4, side < 0 ? "#ff90ab" : "#bc9bff");
    shell.addColorStop(1, side < 0 ? "#ce2752" : "#6136a6");
    c.fillStyle = shell;
    c.fill(egg);
    c.clip(egg);
    c.lineWidth = 5;
    c.strokeStyle = "#ffe483";
    c.stroke(new Path2D("M-30 -8L-15 2L0 -8L15 2L30 -8"));
    c.fillStyle = "#fff";
    for (const dx of [-16, 0, 16]) {
      c.beginPath();
      c.arc(dx, 13, 3, 0, 2 * Math.PI);
      c.fill();
    }
    c.restore();
  }
}

function greeting(c: Paint, t: number) {
  const reveal = ease((t - 2.52) / 0.48);
  if (!reveal) return;
  c.save();
  c.globalAlpha = reveal;
  c.translate(0, 12 * (1 - reveal));
  c.fillStyle = "#fff";
  c.beginPath();
  c.roundRect(14, 6, 364, 87, 27);
  c.fill();
  c.fill(new Path2D("M165 90L189 106L210 90Z"));
  c.fillStyle = "#161619";
  c.textAlign = "center";
  c.font = "bold 31px system-ui, sans-serif";
  c.fillText("Hi! I’m Axel 👋", 196, 44, 333);
  c.font = "bold 23px system-ui, sans-serif";
  c.fillText("How can I help you today?", 196, 76, 336);
  c.restore();
}

export async function loadScene(kind: Holiday, canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Canvas unavailable");
  const image = new Image();
  image.src = "/chat/" + kind + ".webp";
  await image.decode();
  const draw = { halloween, christmas, easter }[kind];
  return (seconds: number) => {
    c.clearRect(0, 0, 392, 392);
    draw(c, image, seconds);
    greeting(c, seconds);
  };
}
