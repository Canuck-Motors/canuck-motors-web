export type MailStage = "idle" | "ready" | "sending" | "sent";

// The envelope on the forgot-password page: locked, unlocked once the email looks right,
// driving off while sending, then open with a car key inside. Motion lives in globals.css (.cm-mail).
export default function MailScene({ stage }: { stage: MailStage }) {
  return (
    <div className="cm-mail relative mx-auto aspect-[4/3] w-full" data-stage={stage} aria-hidden="true">
      <span className="cm-mail-glow absolute inset-[12%] rounded-full bg-brand blur-3xl" />
      <svg viewBox="0 0 400 300" className="absolute inset-0 h-full w-full overflow-visible">
        <g className="cm-mail-speed" stroke="#fff" strokeWidth="4" strokeLinecap="round">
          <path d="M-10 130h70" /><path d="M-40 170h90" /><path d="M0 210h55" />
        </g>
        <circle className="cm-mail-ring" cx="200" cy="170" r="110" fill="none" stroke="hsl(var(--brand))" strokeWidth="3" />
        <ellipse className="cm-mail-shadow" cx="200" cy="282" rx="105" ry="8" fill="#000" opacity=".45" />
        <g className="cm-mail-body">
          <rect x="80" y="110" width="240" height="155" rx="16" fill="#c9c4bd" />
          <path className="cm-mail-flap-open" d="M84 118 L188 32 Q200 22 212 32 L316 118 Z" fill="#d9d4cd" />
          <g className="cm-mail-letter">
            <rect x="102" y="118" width="196" height="136" rx="10" fill="#fff" />
            <rect x="102" y="118" width="196" height="8" rx="4" fill="hsl(var(--brand))" />
            {/* car key */}
            <g transform="translate(142 140)">
              <rect x="0" y="0" width="58" height="34" rx="12" fill="#151515" />
              <circle cx="13" cy="17" r="5" fill="#fff" />
              <rect x="27" y="9" width="20" height="6" rx="3" fill="hsl(var(--brand))" />
              <rect x="27" y="19" width="20" height="6" rx="3" fill="#777" />
              <path d="M58 12h52l8 6-8 6h-8l-5-5-5 5h-6l-5-5-5 5H58z" fill="#9a9a9a" />
            </g>
          </g>
          <path d="M80 122 Q80 112 90 120 L188 188 Q200 196 212 188 L310 120 Q320 112 320 122 V249 a16 16 0 0 1-16 16 H96 a16 16 0 0 1-16-16 Z" fill="#f4f1ec" />
          <path d="M88 260 L172 192 M312 260 L228 192" stroke="#d8d3cb" strokeWidth="3" strokeLinecap="round" />
          <path className="cm-mail-flap" d="M82 118 Q82 110 96 110 H304 Q318 110 318 118 L212 196 Q200 205 188 196 Z" fill="#e6e1da" />
          <g className="cm-mail-seal">
            <circle cx="200" cy="190" r="27" fill="hsl(var(--brand))" />
            <path className="cm-mail-shackle" d="M192 187v-6a8 8 0 0 1 16 0v6" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
            <rect x="187" y="187" width="26" height="17" rx="4" fill="#fff" />
          </g>
          <g className="cm-mail-check">
            <circle cx="306" cy="246" r="25" fill="#16a34a" stroke="#fff" strokeWidth="5" />
            <path d="M295 247l8 8 14-16" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      </svg>
    </div>
  );
}
