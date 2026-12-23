import type { ProductDef } from "./types";

// Real product photos (cut out of one exploded-view shot). Positions are in stage px: the source photo
// is 1024 x 1536, drawn at half size so the stage is 520 x 780.
const F = 520 / 1024;
const STAGE_W = 520;
const STAGE_H = Math.round(1536 * F);

type Part = { id: string; label: string; box: [number, number, number, number]; assembledY: number; z: number; ez: number };
const PARTS: Part[] = [
  { id: "impeller", label: "Impeller", box: [327, 1221, 372, 271], assembledY: 770, z: -60, ez: -120 },
  { id: "gasket", label: "Gasket", box: [259, 1001, 516, 222], assembledY: 800, z: -45, ez: -80 },
  { id: "seal", label: "Seal", box: [422, 846, 182, 159], assembledY: 800, z: -30, ez: -40 },
  { id: "housing", label: "Housing", box: [242, 429, 639, 440], assembledY: 649, z: 0, ez: 0 },
  { id: "bearing", label: "Bearing", box: [405, 292, 216, 141], assembledY: 500, z: 30, ez: 60 },
  { id: "pulley", label: "Pulley flange", box: [260, 23, 503, 271], assembledY: 440, z: 50, ez: 120 },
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
      src: `/about/pump/${p.id}.webp`,
      x: x * F,
      y: y * F,
      w: w * F,
      h: h * F,
      lift: (p.assembledY - (y + h / 2)) * F,
    },
  };
});

export const waterPump: ProductDef = {
  id: "water-pumps",
  tab: "Water Pumps",
  intro:
    "Your water pump moves coolant through the engine thousands of times every drive. Scroll to take a CM water pump apart and see what keeps it running cool, quiet and leak-free.",
  stage: { w: STAGE_W, h: STAGE_H },
  mobileScale: 1.12,
  layers,
  keys: [
    { p: 0, rx: 8, ry: -14, rz: 0, s: 1.5, e: 0, ty: 90 },
    { p: 0.12, rx: 6, ry: 10, rz: 0, s: 1.55, e: 0, ty: 90 },
    { p: 0.3, rx: 5, ry: -10, rz: 0, s: 0.95, e: 1, ty: 0 },
    { p: 0.38, rx: 6, ry: -8, rz: 0, s: 1, e: 1, ty: 0 },
    { p: 0.46, rx: 8, ry: 12, rz: 0, s: 1.5, e: 1, ty: -450 },
    { p: 0.54, rx: 6, ry: -10, rz: 0, s: 1.3, e: 1, ty: 75 },
    { p: 0.62, rx: 6, ry: 8, rz: 0, s: 1.3, e: 1, ty: 80 },
    { p: 0.69, rx: 6, ry: -8, rz: 0, s: 1.25, e: 1, ty: -71 },
    { p: 0.78, rx: 6, ry: 10, rz: 0, s: 1.25, e: 1, ty: -71 },
    { p: 0.92, rx: 5, ry: -6, rz: 0, s: 1.5, e: 0.1, ty: 80 },
    { p: 1, rx: 4, ry: 0, rz: 0, s: 1.55, e: 0, ty: 90 },
  ],
  chapters: [
    {
      from: 0,
      eyebrow: "CM Water Pumps",
      title: "Keeps your engine at the right temperature.",
      body: "Designed, built and tested to meet or exceed original equipment specifications.",
      focus: [],
    },
    {
      from: 0.2,
      eyebrow: "Exploded view",
      title: "Six parts, built to work as one.",
      body: "Pulley flange, bearing, housing, seal, gasket and impeller. Each one is engineered for a precise OE fit.",
      focus: [],
    },
    {
      from: 0.38,
      eyebrow: "High-performance impeller",
      title: "Engineered for optimal coolant flow.",
      body: "Tight tolerances keep coolant moving efficiently, so the engine runs at its ideal temperature with less wear.",
      focus: ["impeller"],
    },
    {
      from: 0.54,
      eyebrow: "Bearing & seal",
      title: "Smooth, quiet, sealed tight.",
      body: "Heat-treated bearings run smoothly at high speed with low vibration, and advanced seals keep coolant in and contamination out.",
      focus: ["bearing", "seal"],
    },
    {
      from: 0.69,
      eyebrow: "Robust housing",
      title: "Strong, leak-proof and corrosion resistant.",
      body: "A high-strength housing with a precision gasket face resists leaks, rust and heat for a long service life.",
      focus: ["housing", "gasket"],
    },
    {
      from: 0.84,
      eyebrow: "The CM mark",
      title: "Ready to install. Built to last.",
      body: "OE fit for a wide range of makes and models, from compact cars to heavy-duty trucks.",
      focus: [],
    },
  ],
  cta: { label: "Shop water pumps", href: "/categories" },
};
