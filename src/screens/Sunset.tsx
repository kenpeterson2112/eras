/** The desert sunset behind the title and setup screens, from the New game mockup. */
export function Sunset() {
  return (
    <svg className="sunset" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stopColor="#241848"/>
    <stop offset=".45" stopColor="#7a2f5a"/>
    <stop offset=".72" stopColor="#d8643f"/>
    <stop offset=".86" stopColor="#f6b46a"/>
    </linearGradient>
    <radialGradient id="sun" cx=".5" cy=".5" r=".5">
    <stop offset="0" stopColor="#fff3c8"/>
    <stop offset=".55" stopColor="#ffd17a"/>
    <stop offset="1" stopColor="#ffb35c" stopOpacity="0"/>
    </radialGradient>
    <linearGradient id="crys" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stopColor="#e8ffff"/>
    <stop offset="1" stopColor="#38b9d8"/>
    </linearGradient>
    </defs>
    <rect width="1600" height="1000" fill="url(#sky)"/>
    <g fill="#fff" opacity=".7">
    <circle cx="140" cy="90" r="1.6"/>
    <circle cx="320" cy="160" r="1.2"/>
    <circle cx="520" cy="70" r="1.8"/>
    <circle cx="760" cy="130" r="1.1"/>
    <circle cx="1010" cy="60" r="1.6"/>
    <circle cx="1230" cy="150" r="1.3"/>
    <circle cx="1440" cy="85" r="1.8"/>
    <circle cx="1530" cy="210" r="1.1"/>
    <circle cx="60" cy="240" r="1.2"/>
    <circle cx="890" cy="220" r="1"/>
    </g>
    <circle cx="1120" cy="760" r="220" fill="url(#sun)"/>
    <circle cx="1120" cy="760" r="78" fill="#fff0c4"/>
    <g transform="translate(300 230) rotate(8)" opacity=".95">
    <polygon points="0,-70 30,-10 0,70 -30,-10" fill="url(#crys)"/>
    <polygon points="0,-70 30,-10 0,70" fill="#2a9cc0" opacity=".45"/>
    <polygon points="0,-70 -30,-10 -6,-12" fill="#fff" opacity=".6"/>
    <ellipse cx="0" cy="0" rx="70" ry="70" fill="#9ff6ff" opacity=".12"/>
    </g>
    <path d="M0 800 L180 720 L330 790 L520 700 L700 780 L900 730 L1100 790 L1300 720 L1600 780 L1600 1000 L0 1000Z" fill="#b8583f" opacity=".55"/>
    <g opacity=".75">
    <polygon points="760,820 900,640 1040,820" fill="#d98a5b"/>
    <polygon points="900,640 1040,820 930,820" fill="#a95a3f"/>
    <polygon points="1180,820 1270,705 1360,820" fill="#d98a5b"/>
    <polygon points="1270,705 1360,820 1290,820" fill="#a95a3f"/>
    </g>
    <g>
    <rect x="190" y="760" width="300" height="70" fill="#8e3f33"/>
    <rect x="225" y="710" width="230" height="52" fill="#9c4a3a"/>
    <rect x="262" y="664" width="156" height="48" fill="#a95a43"/>
    <rect x="300" y="626" width="80" height="40" fill="#b6684c"/>
    <rect x="330" y="626" width="20" height="204" fill="#6e2d26" opacity=".55"/>
    <rect x="340" y="626" width="40" height="204" fill="#5a2420" opacity=".25"/>
    </g>
    <path d="M0 860 Q260 800 520 850 T1040 840 T1600 830 L1600 1000 L0 1000Z" fill="#6e2f2b"/>
    <path d="M0 920 Q360 870 760 910 T1600 900 L1600 1000 L0 1000Z" fill="#43192a"/>
    <g fill="#2b0f20">
    <rect x="1450" y="800" width="10" height="110"/>
    <path d="M1455 805 q-50 -20 -70 10 q40 -10 70 -5 q-40 -40 -10 -50 q15 20 10 45 q30 -35 60 -20 q-35 5 -60 20 q55 -5 65 25 q-35 -20 -65 -20z"/>
    </g>
    </svg>
  );
}
