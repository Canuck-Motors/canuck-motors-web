import { bunny } from "./bunnyScene";
import { santa } from "./santaScene";
import { zombie } from "./zombieScene";

// Transparent canvas, 392 wide unless the drawing needs more room. Keep the greeting above drawGenie's split (see AxelIntro).
type Paint = CanvasRenderingContext2D;
export type Holiday = "halloween" | "christmas" | "easter";

function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

function greeting(c: Paint, t: number, horror: boolean) {
  const reveal = ease((t - 2.52) / 0.48);
  if (!reveal) return;
  c.save();
  c.globalAlpha = reveal;
  c.translate(0, 12 * (1 - reveal));
  const bubble = new Path2D("M165 90L189 106L210 90Z");
  bubble.roundRect(14, 6, 364, 87, 27);
  if (horror) {
    c.lineWidth = 5;
    c.strokeStyle = "#d62828";
    c.stroke(bubble);
  }
  c.fillStyle = horror ? "#0d090c" : "#fff";
  c.fill(bubble);
  c.fillStyle = horror ? "#ff4a3d" : "#161619";
  c.textAlign = "center";
  c.font = "bold 31px system-ui, sans-serif";
  c.fillText("Hi! I’m Axel 👋", 196, 44, 333);
  if (horror) c.fillStyle = "#fff";
  c.font = "bold 23px system-ui, sans-serif";
  c.fillText("How can I help you today?", 196, 76, 336);
  c.restore();
}

export async function loadScene(kind: Holiday, canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Canvas unavailable");
  const image = new Image();
  image.src = `/chat/${{ halloween: "zombie", christmas: "santa", easter: "bunny-cart" }[kind]}.webp`;
  await image.decode();
  const draw = { halloween: zombie, christmas: santa, easter: bunny }[kind];
  const width = { halloween: 392, christmas: 640, easter: 430 }[kind]; // room for the reindeer and the cart
  const scale = canvas.width / width; // drawn at double size for the detailed artwork, to keep it sharp
  return (seconds: number) => {
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.clearRect(0, 0, width, canvas.height / scale);
    draw(c, image, seconds);
    c.translate({ halloween: 0, christmas: 209, easter: 48 }[kind], 0); // over whoever is speaking
    greeting(c, seconds, kind === "halloween");
  };
}
