import styles from "./BrandDrive.module.css";

const silhouette = "M46 203 Q54 177 86 165 Q131 136 255 128 C310 96 353 69 431 69 Q505 67 581 112 L675 119 L684 133 L665 151 L676 183 L647 216 L631 218 C650 120 494 120 511 221 L256 223 C270 124 121 124 138 222 L52 216Z";

function Wheel({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 202)`}>
      <circle r="53" fill="#07070a" stroke="#28262b" strokeWidth="3" />
      <circle r="43" fill="#0e0d12" stroke="url(#drive-chrome)" strokeWidth="3" />
      <circle r="32" fill="#35353b" stroke="#aaa9b0" strokeDasharray="2 6" />
      <path d="M-27 -16 Q-37 0 -27 16" stroke="#fe1829" strokeWidth="10" />
      <g className={styles.wheel}>
        {Array.from({length: 10}, (_, i) => (
          <path key={i} transform={`rotate(${36 * i})`} d="M-3 0 L-7 -30 L-2 -41 H3 L-2 -29 L4 -3Z"
            fill="url(#drive-chrome)" stroke="#151419" strokeWidth="1" />
        ))}
      </g>
      <circle r="11" fill="#17171b" stroke="#b5b3ba" strokeWidth="2" />
      <circle r="4" fill="#ed192c" />
    </g>
  );
}

export default function BrandDrive() {
  return (
    <svg className={styles.car} viewBox="0 0 740 320" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="drive-chrome" x2="0" y2="1">
          <stop stopColor="#fafbff" /><stop offset=".3" stopColor="#8d909a" />
          <stop offset=".56" stopColor="#fff" /><stop offset=".78" stopColor="#3f3c48" />
          <stop offset="1" stopColor="#e8e9ee" />
        </linearGradient>
        <linearGradient id="drive-body" x2=".06" y2="1">
          <stop stopColor="#fff" /><stop offset=".21" stopColor="#d0cfd8" />
          <stop offset=".4" stopColor="#fff" /><stop offset=".55" stopColor="#f5f5fa" />
          <stop offset=".63" stopColor="#aaa8b3" /><stop offset=".84" stopColor="#44424c" />
          <stop offset=".96" stopColor="#eeeeef" /><stop offset="1" stopColor="#fa4a53" />
        </linearGradient>
        <linearGradient id="drive-glass" x2="1" y2=".4">
          <stop stopColor="#05050b" /><stop offset=".39" stopColor="#474854" />
          <stop offset=".49" stopColor="#14141b" /><stop offset=".86" stopColor="#060609" />
          <stop offset="1" stopColor="#762332" />
        </linearGradient>
        <radialGradient id="drive-light">
          <stop stopColor="#ff464f" /><stop offset=".35" stopColor="#ff001c" stopOpacity=".68" />
          <stop offset="1" stopColor="#ff001c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="drive-trail">
          <stop stopColor="#fff" /><stop offset=".12" stopColor="#ff2835" />
          <stop offset="1" stopColor="#ff0022" stopOpacity="0" />
        </linearGradient>
        <filter id="drive-blur" x="-25%" y="-100%" width="150%" height="300%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <ellipse cx="430" cy="177" rx="378" ry="132" fill="url(#drive-light)" opacity=".62" />
      <g className={styles.streak} stroke="url(#drive-trail)">
        <path d="M325 95H920 M460 103H817 M148 197H860 M398 233H964" strokeWidth="2" />
        <path d="M310 150H934 M495 187H1010" strokeWidth="5" />
      </g>
      <ellipse cx="365" cy="256" rx="380" ry="22" fill="url(#drive-light)" />
      <ellipse cx="360" cy="251" rx="298" ry="9" fill="#030308" />
      <g id="drive-coupe">
        <path d="M53 215L127 162L577 135L652 193L621 221L142 228Z" fill="#090810" />
        <Wheel x={195} /><Wheel x={571} />
        <path d={silhouette} fill="url(#drive-body)" stroke="#fff" strokeWidth="1.5" />
        <path d="M263 129 Q345 73 424 74 Q485 71 548 115 L494 127Z" fill="url(#drive-glass)" />
        <path d="M275 128 L344 91 L306 129Z M453 77 L482 126 H467Z" fill="#08080c" />
        <path d="M347 91 Q415 61 490 87" stroke="#fff" strokeWidth="2" />
        <path d="M304 131 L287 151 L304 206 L451 193 L492 128" stroke="#33343e" strokeWidth="1.4" />
        <path d="M259 218 Q398 206 526 138 L491 195 L472 218Z" fill="#16151c" />
        <path d="M291 218 L489 193 L465 214Z" fill="#676775" />
        <path d="M242 153 Q340 169 510 136 Q589 117 661 124" stroke="#fff" strokeWidth="3" />
        <path d="M108 158 L179 142 L146 153Z M421 139 H450 L442 143 H421Z" fill="#1a1820" />
        <path d="M330 130 L312 116 Q293 112 294 124 L316 132Z" fill="#16141d" />
        <path d="M296 117 Q312 109 322 119" stroke="#ff2938" strokeWidth="4" />
        <path d="M54 199 L111 186 L99 211 L54 212Z M41 213 L139 221 L138 228 L36 219Z M628 203 L673 177 L648 218 L630 219Z" fill="#09090c" />
        <path d="M253 224 L513 219 M44 218 L122 224" stroke="#ff2635" strokeWidth="4" />
        <path d="M74 173 L139 159 L108 179 L62 184Z M609 130 L680 129 L665 145Z" fill="#100f15" />
        <g className={styles.lamps}>
          <ellipse cx="78" cy="177" rx="87" ry="21" fill="url(#drive-light)" />
          <ellipse cx="663" cy="136" rx="73" ry="21" fill="url(#drive-light)" />
          <path d="M64 180 L106 173 L127 164 M625 133 L675 133 L662 141" stroke="#ff1328" strokeWidth="7" />
          <path d="M64 180 L106 173 L127 164 M625 133 L675 133 L662 141" stroke="#fff" strokeWidth="2.5" />
          <path d="M673 134H971" stroke="url(#drive-trail)" strokeWidth="3" />
        </g>
        <path className={styles.trace} d={silhouette} pathLength="100" stroke="#ff3744" strokeWidth="3" />
      </g>
      <use href="#drive-coupe" transform="translate(0 321) scale(1 -.26)" opacity=".16" filter="url(#drive-blur)" />
    </svg>
  );
}
