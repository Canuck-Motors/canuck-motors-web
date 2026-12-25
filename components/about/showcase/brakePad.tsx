import { padContours } from "./padContours";
import type { ProductDef } from "./types";

// Real product photos (cut out of one exploded-view shot, 1536 x 1024), drawn at 0.47 scale.
const F = 0.47;
const STAGE_W = Math.round(1536 * F);
const STAGE_H = Math.round(1024 * F);
const ASSEMBLED_Y = 851; // centre of the finished pad in the source photo

type Part = { id: keyof typeof padContours; label: string; box: [number, number, number, number]; z: number; ez: number };
const PARTS: Part[] = [
  { id: "friction", label: "Friction compound", box: [312, 11, 911, 244], z: -40, ez: -120 },
  { id: "shimBack", label: "Steel shim", box: [322, 252, 892, 110], z: -20, ez: -60 },
  { id: "plate", label: "Backing plate", box: [245, 347, 1046, 202], z: 0, ez: 0 },
  { id: "shimFront", label: "Noise shim", box: [297, 542, 944, 152], z: 20, ez: 60 },
  { id: "under", label: "Finished pad", box: [240, 691, 1060, 321], z: 40, ez: 120 },
];

const layers: ProductDef["layers"] = PARTS.map((p) => {
  const [x, y, w, h] = p.box;
  return {
    id: p.id,
    label: p.label,
    z: p.z,
    ez: p.ez,
    thickness: 0,
    edge: "#000",
    outline: [],
    face: null,
    photo: {
      sourceScale: F,
      clipPath: padContours[p.id],
      src: `/about/pad/${p.id}.webp`,
      x: x * F,
      y: y * F,
      w: w * F,
      h: h * F,
      lift: (ASSEMBLED_Y - (y + h / 2)) * F,
    },
  };
});

export const brakePad: ProductDef = {
  id: "brake-pads",
  tab: "Brake Pads",
  intro:
    "A brake pad looks simple, but every stop depends on what is inside it. Scroll to take a CM ceramic brake pad apart, layer by layer, and see how each part does its job.",
  stage: { w: STAGE_W, h: STAGE_H },
  fit: { w: 594, h: 494, max: 1.56 },
  mobileScale: 1.0,
  layers,
  keys: [
    { p: 0, rx: 7, ry: -10, rz: -2, s: 1.2, e: 0, ty: -184 },
    { p: 0.1, rx: 4, ry: -4, rz: -1, s: 1.24, e: 0, ty: -192 },
    { p: 0.29, rx: 2, ry: 4, rz: 0, s: 1, e: 1, ty: -8 },
    { p: 0.36, rx: 2, ry: 3, rz: 0, s: 1, e: 1, ty: -8 },
    { p: 0.46, rx: 5, ry: -6, rz: 0, s: 1.32, e: 1, ty: 210 },
    { p: 0.5, rx: 5, ry: -5, rz: 0, s: 1.32, e: 1, ty: 210 },
    { p: 0.6, rx: 3, ry: 5, rz: 0, s: 1.18, e: 1, ty: 32 },
    { p: 0.66, rx: 3, ry: 4, rz: 0, s: 1.18, e: 1, ty: 32 },
    { p: 0.75, rx: 2, ry: -4, rz: 0, s: 1.14, e: 1, ty: 28 },
    { p: 0.81, rx: 2, ry: -3, rz: 0, s: 1.14, e: 1, ty: 28 },
    { p: 0.96, rx: 4, ry: 0, rz: 0, s: 1.23, e: 0, ty: -192 },
    { p: 1, rx: 4, ry: 0, rz: 0, s: 1.23, e: 0, ty: -192 },
  ],
  chapters: [
    {
      from: 0,
      eyebrow: "CM Ceramic Brake Pads",
      title: "Engineered to stop. Built to last.",
      body: "Made to OE fit for a wide range of cars and trucks, and boxed with the hardware you need to install them.",
      focus: [],
    },
    {
      from: 0.2,
      eyebrow: "Exploded view",
      title: "Five parts. One job.",
      body: "Every CM pad is a stack of parts that work together: friction compound, steel shim, backing plate, noise shim and the finished pad.",
      focus: [],
    },
    {
      from: 0.38,
      eyebrow: "Friction compound",
      title: "Ceramic formula for clean, quiet stops.",
      body: "A ceramic compound for smooth, consistent braking with less dust. The centre slot and angled chamfers help vent heat and reduce noise.",
      focus: ["friction"],
    },
    {
      from: 0.54,
      eyebrow: "Backing plate",
      title: "A steel spine that stays flat.",
      body: "A rigid steel backing plate spreads caliper force evenly across the pad, so it wears evenly under load.",
      focus: ["plate"],
    },
    {
      from: 0.69,
      eyebrow: "Noise shim",
      title: "Cuts vibration before it becomes squeal.",
      body: "The shim sits between the pad and the caliper piston and absorbs the vibration that causes brake squeal.",
      focus: ["shimBack", "shimFront"],
    },
    {
      from: 0.84,
      eyebrow: "The CM mark",
      title: "Every pad carries our name.",
      body: "Checked for fit and finish before it ships, and backed by Canuck Motors.",
      focus: [],
    },
  ],
  cta: { label: "Shop brake pads", href: "/categories" },
};
