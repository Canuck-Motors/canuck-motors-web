import styles from "./BrandDrive.module.css";

const mirror = "translate(600 0) scale(-1 1)";

export default function BrandDrive() {
  return (
    <svg className={styles.car} viewBox="0 0 600 336" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="front-paint" x2="0" y2="1">
          <stop stopColor="#b4b9c0" /><stop offset=".035" stopColor="#34373c" />
          <stop offset=".29" stopColor="#101115" /><stop offset=".41" stopColor="#575b62" />
          <stop offset=".58" stopColor="#181a20" /><stop offset=".63" stopColor="#454951" />
          <stop offset=".68" stopColor="#202328" /><stop offset=".93" stopColor="#101114" />
          <stop offset="1" stopColor="#48282c" />
        </linearGradient>
        <radialGradient id="front-hood" cx=".95" cy="1" r="1.15">
          <stop stopColor="#16181d" /><stop offset=".57" stopColor="#25282e" />
          <stop offset=".78" stopColor="#424750" /><stop offset=".94" stopColor="#191b20" />
          <stop offset="1" stopColor="#0b0c0e" />
        </radialGradient>
        <linearGradient id="front-glass" x2=".09" y2="1">
          <stop stopColor="#121419" /><stop offset=".26" stopColor="#262931" />
          <stop offset=".84" stopColor="#07080b" /><stop offset="1" stopColor="#111216" />
        </linearGradient>
        <linearGradient id="front-metal" x2=".94" y2=".3">
          <stop stopColor="#883538" /><stop offset=".06" stopColor="#101116" />
          <stop offset=".25" stopColor="#292c33" /><stop offset=".39" stopColor="#767b81" />
          <stop offset=".45" stopColor="#4b5057" /><stop offset=".74" stopColor="#24272d" />
          <stop offset="1" stopColor="#111318" />
        </linearGradient>
        <linearGradient id="front-rim">
          <stop stopColor="#bd4546" /><stop offset=".36" stopColor="#d4d5d9" />
          <stop offset="1" stopColor="#70727c" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="front-beam">
          <stop stopColor="white" /><stop offset=".19" stopColor="#f3f6ff" stopOpacity=".85" />
          <stop offset=".55" stopColor="#ccdbff" stopOpacity=".26" />
          <stop offset="1" stopColor="#dae7ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="front-floor">
          <stop stopColor="#912531" /><stop offset="1" stopColor="#cf1421" stopOpacity="0" />
        </radialGradient>
        <pattern id="front-mesh" width="10" height="7" patternUnits="userSpaceOnUse">
          <path d="M0 0L5 3.5 10 0M0 7L5 3.5 10 7" stroke="#222326" strokeWidth="1.2" />
        </pattern>
        <g id="front-half">
          <rect x="68" y="174" width="69" height="119" rx="13" fill="#050508" stroke="#242127" strokeWidth="3" />
          <path d="M127 132L87 115 Q76 92 44 102 Q32 107 42 119 L87 125 L111 142" fill="#08080c" />
          <path d="M39 112 Q41 96 76 103 L88 115Z" fill="url(#front-paint)" />
          <path d="M300 32 Q209 32 175 48 Q159 56 115 121 L83 137 Q59 159 62 214 L71 264 L93 273 L300 279" fill="url(#front-paint)" />
          <path d="M300 41 Q210 41 178 55 L133 119 Q210 108 300 111" fill="url(#front-glass)" />
          <path d="M300 46 Q205 45 182 58 L158 99 L193 62Z" fill="#fff" opacity=".07" />
          <path d="M175 49 L129 120 L113 128 Q157 60 175 49" fill="url(#front-metal)" />
          <path d="M300 116 Q190 115 129 128 L208 183 L300 195" fill="url(#front-hood)" />
          <path d="M143 128 Q168 130 191 139 L228 178 L207 172Z" fill="#373a40" />
          <path d="M150 128 L214 171 L177 137Z" fill="#101115" />
          <path d="M201 145 L237 180 L300 189" stroke="url(#front-rim)" strokeWidth="1.2" />
          <path d="M116 122 Q56 139 62 210 L78 175 L181 165 Q143 117 116 122" fill="url(#front-metal)" />
          <path d="M63 202 Q61 142 117 122 L173 51 Q209 33 300 32" stroke="url(#front-rim)" strokeWidth="2" />
          <path d="M73 157 Q90 125 119 125 L161 142 Q124 125 105 134Z" fill="url(#front-rim)" opacity=".65" />
          <path d="M135 126 Q229 112 300 116" stroke="#858995" strokeOpacity=".44" />
          <path d="M76 152 L157 164 L209 191 L119 186 Q80 180 76 152Z" fill="#080910" stroke="#51545e" strokeWidth="1.4" />
          <path id="front-led" d="M85 159 L114 177 L190 186 M93 158 L152 168 L175 179" strokeWidth="3" strokeLinejoin="round" />
          <use href="#front-led" stroke="#3f424b" />
          <circle cx="130" cy="171" r="7" fill="#191924" stroke="#727689" strokeWidth="2" />
          <path d="M74 193 L147 204 L175 262 L83 253Z" fill="#08080b" />
          <path d="M84 206 L145 216 L94 217 M89 221 L150 231 L96 232 M91 236 L160 246 L102 247" fill="url(#front-metal)" />
          <path d="M157 205 L206 219 L192 262Z" fill="url(#front-metal)" />
          <path d="M300 200 L217 204 L175 268 L300 269" fill="#040406" />
          <path d="M179 265 L217 204 L300 200" stroke="#62656b" strokeWidth="1.3" />
          <path d="M300 209 L222 212 L192 261 L300 262" fill="url(#front-mesh)" />
          <path d="M300 271 L171 267 L67 254 L57 270 L194 282 L300 282" fill="#08080b" />
          <path d="M68 267 L159 275 L190 274" stroke="#9e3037" strokeWidth="1.6" />
        </g>
        <g id="front-lit">
          <ellipse cx="130" cy="171" rx="85" ry="37" fill="url(#front-beam)" />
          <ellipse cx="130" cy="171" rx="112" ry="3" fill="url(#front-beam)" />
          <use href="#front-led" stroke="white" />
          <circle cx="130" cy="171" r="8" fill="white" />
          <ellipse cx="130" cy="301" rx="103" ry="16" fill="url(#front-beam)" opacity=".15" />
        </g>
      </defs>
      <rect x="296" y="34" width="8" height="247" fill="#0c0d11" />
      <ellipse cx="300" cy="290" rx="300" ry="40" fill="url(#front-floor)" />
      <ellipse cx="300" cy="286" rx="248" ry="10" fill="#040407" />
      <use href="#front-half" x="0.65" /><use href="#front-half" transform={mirror} />
      <g className={styles.lights}>
        <use href="#front-lit" /><use href="#front-lit" transform={mirror} />
      </g>
    </svg>
  );
}
