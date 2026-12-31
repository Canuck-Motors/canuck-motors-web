import type { ReactNode } from "react";
import { xmasDrawing } from "@/components/promo/XmasArt";
import type { MotifKey } from "@/lib/promo";

const petals = (n: number, shape: (a: number) => ReactNode) => Array.from({ length: n }, (_, i) => shape((360 / n) * i));

// Small two-colour drawings for each event, on a 40 x 40 grid. a = main colour, b = detail colour.
const DRAW: Record<MotifKey, (a: string, b: string) => ReactNode> = {
  gift: (a, b) => (
    <>
      <rect x="6" y="17" width="28" height="19" rx="2.5" fill={a} />
      <rect x="4" y="11" width="32" height="8" rx="2" fill={a} />
      <path d="M17.5 11h5v25h-5zM4 17.6h32v1.6H4z" fill={b} />
      <path d="M20 11C14 11 9 9 10.5 5S18 4 20 11ZM20 11C26 11 31 9 29.5 5S22 4 20 11Z" fill="none" stroke={a} strokeWidth="2.6" strokeLinejoin="round" />
    </>
  ),
  star: (a, b) => (
    <>
      <path d="M20 3l4.7 10.8L36 15l-8.6 7.8L30 34.5 20 28.4 10 34.5l2.6-11.7L4 15l11.3-1.2Z" fill={a} />
      <path d="M20 11l2 5 5 .6-3.8 3.4 1.1 5L20 22.3 15.7 25l1.1-5L13 16.6l5-.6Z" fill={b} />
    </>
  ),
  flake: (a) => (
    <g stroke={a} strokeWidth="2.2" strokeLinecap="round" fill="none">
      {petals(3, (r) => <path key={r} d="M20 4v32M15.5 7.5 20 12l4.5-4.5M15.5 32.5 20 28l4.5 4.5" transform={`rotate(${r / 2} 20 20)`} />)}
    </g>
  ),
  ornament: () => xmasDrawing(),
  leaf: (a) => <path d="M20 3l3.7 7 4-2.2-1.3 8.2 4.5-3.5 1 2.8 4.1.4-2.7 5.7 1.7 1.6-7.7 5.5.6 2.5-6.9-1V37h-2v-7l-6.9 1 .6-2.5L5 23l1.7-1.6L4 15.7l4.1-.4 1-2.8 4.5 3.5-1.3-8.2 4 2.2Z" fill={a} />,
  diya: (a, b) => <><path d="M20 2.5q7.5 9 0 15.5Q12.5 11.5 20 2.5Z" fill={a} /><path d="M4 20h32q-3 15-16 15T4 20Z" fill={a} /><path d="M9 26q11 5 22 0" stroke={b} strokeWidth="2" strokeDasharray="2 3" fill="none" /></>,
  pumpkin: (a, b) => <><path d="M18 9q0-5 4-6l1.5 2.5Q22 7 22 10Z" fill={a} /><ellipse cx="12" cy="23" rx="8.5" ry="12" fill={a} /><ellipse cx="28" cy="23" rx="8.5" ry="12" fill={a} /><ellipse cx="20" cy="23" rx="8" ry="13" fill={a} /><path d="M10 21l4-5 4 5ZM22 21l4-5 4 5ZM9 26q11 9 22 0-11 4-22 0Z" fill={b} /></>,
  heart: (a, b) => <><path d="M20 35C-3 20 9 1 20 12 31 1 43 20 20 35Z" fill={a} /><path d="M10 15q1.5-4 5-3.5" stroke={b} strokeWidth="2.4" strokeLinecap="round" fill="none" /></>,
  flower: (a, b) => <>{petals(6, (r) => <ellipse key={r} cx="20" cy="10.5" rx="5" ry="7" fill={a} transform={`rotate(${r} 20 20)`} />)}<circle cx="20" cy="20" r="5" fill={b} /></>,
  clover: (a) => <><path d="M20 20q1 9 6 15" stroke={a} strokeWidth="2.6" fill="none" /><circle cx="20" cy="11.5" r="7.5" fill={a} /><circle cx="12" cy="21" r="7.5" fill={a} /><circle cx="28" cy="21" r="7.5" fill={a} /></>,
  sun: (a) => (
    <>
      <circle cx="20" cy="20" r="8" fill={a} />
      {petals(12, (r) => <path key={r} d="M20 1.5 22.2 9h-4.4Z" fill={a} transform={`rotate(${r} 20 20)`} />)}
    </>
  ),
  tag: (a, b) => <><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20l15.3 15.3a3 3 0 0 1 0 4.2L23.5 35.3a3 3 0 0 1-4.2 0L4 20Z" fill={a} /><circle cx="11.5" cy="11.5" r="3" fill={b} /><path d="M17 27 27 17" stroke={b} strokeWidth="2" /><circle cx="18.5" cy="20" r="2" fill={b} /><circle cx="25.5" cy="24" r="2" fill={b} /></>,
};

// `variant` picks another Christmas drawing (tree, candy cane, holly, hat, bell, gift)
export default function PromoMotif({ motif, a, b, variant = 0, className = "", style }: { motif: MotifKey; a: string; b: string; variant?: number; className?: string; style?: React.CSSProperties }) {
  return <svg viewBox="0 0 40 40" className={className} style={style} aria-hidden="true">{motif === "ornament" ? xmasDrawing(variant) : DRAW[motif](a, b)}</svg>;
}
