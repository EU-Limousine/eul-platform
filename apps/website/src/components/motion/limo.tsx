/**
 * Top-view limousine, nose pointing right, centred on (0,0) so it can follow an SVG path with
 * rotate="auto". Defined once (<LimoSprite/> in the layout) and reused with <use href="#eul-limo">.
 * Colours are fixed on purpose: it must read on dark and light backgrounds.
 */
export function LimoSprite() {
  return (
    <svg aria-hidden="true" width="0" height="0" style={{ position: 'absolute' }}>
      <defs>
        <linearGradient id="eul-beam" x1="0" x2="1">
          <stop offset="0" stopColor="#f3e3b5" stopOpacity=".55" />
          <stop offset="1" stopColor="#f3e3b5" stopOpacity="0" />
        </linearGradient>
        <symbol id="eul-limo" viewBox="-66 -22 132 44">
          <path d="M60 -12 L96 -22 L96 -2 Z M60 12 L96 2 L96 22 Z" fill="url(#eul-beam)" />
          <ellipse cx="0" cy="3" rx="62" ry="17" fill="#000" opacity=".35" />
          <rect x="-60" y="-16" width="120" height="32" rx="11" fill="#1c2329" stroke="#b89b63" strokeWidth="1.2" />
          <path d="M30 -13 Q41 0 30 13 L22 12 Q30 0 22 -12 Z" fill="#46535e" />
          <path d="M-46 -12 Q-53 0 -46 12 L-40 11.5 Q-46 0 -40 -11.5 Z" fill="#46535e" />
          <rect x="-38" y="-11.5" width="58" height="23" rx="4" fill="#0d1115" />
          <path d="M-24 -11.5 V11.5 M-10 -11.5 V11.5 M4 -11.5 V11.5" stroke="#1c2329" strokeWidth="1.4" />
          <rect x="18" y="-19" width="6" height="3.5" rx="1.5" fill="#1c2329" stroke="#b89b63" strokeWidth=".8" />
          <rect x="18" y="15.5" width="6" height="3.5" rx="1.5" fill="#1c2329" stroke="#b89b63" strokeWidth=".8" />
          <rect x="55" y="-13" width="4" height="6" rx="1.5" fill="#f3e3b5" />
          <rect x="55" y="7" width="4" height="6" rx="1.5" fill="#f3e3b5" />
          <rect x="-60" y="-13" width="3" height="6" rx="1" fill="#c0392b" />
          <rect x="-60" y="7" width="3" height="6" rx="1" fill="#c0392b" />
        </symbol>
      </defs>
    </svg>
  );
}

/** The road the limo drives in the loader and the page transition. */
export const ROAD_PATH = 'M40 150 C 170 150, 200 50, 330 60 S 520 120, 560 70';
