import styles from "./CategoryDial.module.css";

// Keep the machined highlights and caliper stationary as the disc turns.
export default function CategoryDial() {
  return (
    <div className={styles.backdrop} aria-hidden="true">
      <svg className={styles.dial} viewBox="0 0 500 500" fill="none" focusable="false">
        <defs>
          <linearGradient id="cat-steel" x2="1" y2=".5">
            <stop stopColor="#202026" />
            <stop offset=".26" stopColor="#66666c" />
            <stop offset=".51" stopColor="#242429" />
            <stop offset=".82" stopColor="#49494e" />
            <stop offset="1" stopColor="#242126" />
          </linearGradient>
          <linearGradient id="cat-red" x2=".85" y2="1">
            <stop stopColor="#ff5555" />
            <stop offset=".38" stopColor="#cf2028" />
            <stop offset="1" stopColor="#580408" />
          </linearGradient>
          <radialGradient id="cat-hub">
            <stop stopColor="#25252b" />
            <stop offset="1" stopColor="#0b0b0e" />
          </radialGradient>
          <g id="cat-vents" stroke="#ffffff35" strokeWidth=".7" fill="#101013">
            <circle cx="250" cy="125" r="3" />
            <circle cx="258" cy="111" r="3" />
            <circle cx="270" cy="98" r="3" />
            <path d="M227 134 Q232 111 249 92" fill="none" stroke="#0c0c1080" strokeWidth="3" />
          </g>
          <g id="cat-lug">
            <circle cx="250" cy="177" r="13" fill="#09090b" stroke="#535359" />
            <path d="M242 173 L250 168 L258 173 V181 L250 186 L242 181Z" fill="url(#cat-steel)" />
            <circle cx="250" cy="177" r="4.5" fill="#18181b" />
          </g>
        </defs>

        <circle cx="250" cy="250" r="244" stroke="#ffffff19" />
        <circle cx="250" cy="250" r="234" stroke="#ffffff25" strokeDasharray="1 5" />
        <circle cx="250" cy="250" r="185" fill="#0c0c10" stroke="#ffffff26" />
        {Array.from({ length: 61 }, (_, i) => (
          <path key={i} transform={`rotate(${i * 4 - 120} 250 250)`}
            d={i % 5 ? "M250 29v9" : "M250 29v24"}
            stroke={i >= 48 ? "#f3373b" : "#ffffff9c"} strokeWidth={i % 5 ? 1.3 : 3.5} />
        ))}
        <path d="M466.8 179.5 A228 228 0 0 1 447.45 364" stroke="#ee3036" strokeWidth="3" />

        <circle cx="250" cy="250" r="168" fill="url(#cat-steel)" stroke="#ffffff45" />
        {[114, 118, 135, 149, 162, 165].map(r => (
          <circle key={r} cx="250" cy="250" r={r} stroke="#ffffff22" />
        ))}
        <circle cx="250" cy="250" r="106" fill="url(#cat-hub)" stroke="#09090a" strokeWidth="7" />
        <circle cx="250" cy="250" r="98" stroke="#ffffff36" />
        <g className={styles.rotor}>
          {Array.from({ length: 20 }, (_, i) => (
            <use key={i} href="#cat-vents" transform={`rotate(${i * 18} 250 250)`} />
          ))}
          {Array.from({ length: 5 }, (_, i) => (
            <use key={i} href="#cat-lug" transform={`rotate(${i * 72} 250 250)`} />
          ))}
        </g>
        <g transform="rotate(-18 250 250)">
          <path d="M392 163 Q411 157 419 177 Q445 248 419 324 Q412 341 393 337 L361 317 Q350 309 356 293 Q372 250 356 207 Q350 190 362 183Z"
            fill="url(#cat-red)" stroke="#ff77775c" strokeWidth="2" />
          <path d="M373 185 Q400 250 373 315 M386 180 Q413 250 386 320" stroke="#63070c" strokeWidth="5" />
          <path d="M374 185 Q401 250 374 315 M387 180 Q414 250 387 320" stroke="#ff8a855e" strokeWidth="2" />
          <path d="M402 177 Q434 250 402 323" stroke="#ff818063" strokeWidth="3" />
        </g>
        <circle cx="250" cy="250" r="44" fill="#0a0a0d" stroke="url(#cat-steel)" strokeWidth="6" />
        <g className={styles.hand}>
          <path d="M250 39 L258 292 H242Z" fill="#0009" transform="translate(2 5)" />
          <path d="M250 39 L256 292 H244Z" fill="#f32d35" />
          <path d="M250 60 V225" stroke="#ff9e99" strokeWidth="1.5" />
        </g>
        <circle cx="250" cy="250" r="19" fill="#121215" stroke="url(#cat-steel)" strokeWidth="5" />
        <circle cx="250" cy="250" r="8" fill="url(#cat-red)" />
      </svg>
    </div>
  );
}
