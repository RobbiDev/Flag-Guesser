// little drawings for event banners: halftone scenes, all hand-drawn svg, no images

const ink = "#2a1f14";

export type SceneKind = "strike" | "dust" | "court" | "war" | "bank" | "hall";

const SKY: Record<SceneKind, [string, string]> = {
  strike: ["#6f5a44", "#c9a97a"], dust: ["#8a5a2e", "#e0b070"], court: ["#4f5f6f", "#c8c2b0"],
  war: ["#3d3a33", "#9a8a6a"], bank: ["#55606a", "#c9bfa5"], hall: ["#4a4f5a", "#c9c2ae"],
};

function People({ x0, n, y, h }: { x0: number; n: number; y: number; h: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const x = x0 + i * (h * 0.5) + ((i * 37) % 9), hh = h * (0.85 + ((i * 13) % 5) / 25);
        return (
          <g key={i}>
            <circle cx={x} cy={y - hh + 6} r={h * 0.12} fill={ink} />
            <rect x={x - h * 0.15} y={y - hh + 12} width={h * 0.3} height={hh - 12} rx={h * 0.08} fill={ink} />
          </g>
        );
      })}
    </>
  );
}

function Art({ kind, sign }: { kind: SceneKind; sign?: string }) {
  switch (kind) {
    case "strike":
      return (
        <>
          <rect x="380" y="40" width="300" height="150" fill="#3a2e22" /><rect x="420" y="0" width="26" height="70" fill="#3a2e22" /><rect x="480" y="10" width="26" height="60" fill="#3a2e22" />
          {Array.from({ length: 6 }, (_, i) => <rect key={i} x={400 + i * 46} y="80" width="28" height="22" fill="#c9a97a" opacity=".55" />)}
          <People x0={40} n={16} y={190} h={70} />
          <rect x="250" y="60" width="120" height="34" fill="#efe3c8" />
          <text x="310" y="84" textAnchor="middle" fontFamily="Barlow Condensed" fontWeight="800" fontSize="20" fill={ink}>{sign ?? "UNION NOW"}</text>
          <rect x="308" y="94" width="4" height="50" fill={ink} />
        </>
      );
    case "dust":
      return (
        <>
          <path d="M0 120 C120 40 260 30 420 70 S650 40 720 60 V190 H0z" fill="#a8743c" opacity=".8" />
          <path d="M0 150 C200 110 400 120 720 130 V190 H0z" fill="#5e3f22" />
          <rect x="470" y="110" width="80" height="50" fill={ink} /><path d="M460 112 L510 80 L560 112z" fill={ink} />
          <rect x="600" y="70" width="5" height="90" fill={ink} />
          {[0, 1, 2, 3].map((i) => <rect key={i} x="602" y="70" width="34" height="4" fill={ink} transform={`rotate(${i * 90 + 20} 602 72)`} />)}
        </>
      );
    case "court":
    case "hall":
      return (
        <>
          <path d="M180 70 L360 20 L540 70z" fill="#e6e0cf" /><rect x="190" y="70" width="340" height="14" fill="#d6cfbb" />
          {Array.from({ length: 8 }, (_, i) => <rect key={i} x={205 + i * 42} y="86" width="18" height="70" fill="#ece6d6" />)}
          <rect x="170" y="156" width="380" height="12" fill="#d6cfbb" /><rect x="150" y="168" width="420" height="22" fill="#c9c2ad" />
          {kind === "hall" && <><rect x="345" y="0" width="30" height="22" fill="#e6e0cf" /><circle cx="360" cy="0" r="16" fill="#e6e0cf" /></>}
          <People x0={600} n={5} y={190} h={50} /><People x0={30} n={5} y={190} h={50} />
        </>
      );
    case "war":
      return (
        <>
          <path d="M0 160 L720 130 V190 H0z" fill="#4a4436" />
          {Array.from({ length: 14 }, (_, i) => {
            const x = 40 + i * 48, y = 168 - i * 2;
            return (
              <g key={i}>
                <circle cx={x} cy={y - 54} r="8" fill={ink} /><path d={`M${x - 9} ${y - 60} h18 l-3 -6 h-12z`} fill={ink} />
                <rect x={x - 8} y={y - 46} width="16" height="46" rx="4" fill={ink} />
                <rect x={x + 6} y={y - 78} width="3" height="50" fill={ink} transform={`rotate(12 ${x + 7} ${y - 50})`} />
              </g>
            );
          })}
        </>
      );
    case "bank":
      return (
        <>
          <rect x="360" y="58" width="300" height="132" fill="#d8d0bc" /><rect x="360" y="58" width="300" height="20" fill="#bdb49c" />
          <text x="510" y="74" textAnchor="middle" fontFamily="Playfair Display" fontWeight="900" fontSize="14" fill={ink}>UNION TRUST</text>
          {Array.from({ length: 5 }, (_, i) => <rect key={i} x={380 + i * 58} y="88" width="22" height="102" fill="#ece6d6" />)}
          <People x0={20} n={18} y={190} h={62} />
        </>
      );
  }
}

export function SceneSvg({ kind, sign, id }: { kind: SceneKind; sign?: string; id: string }) {
  const [bottom, top] = SKY[kind];
  return (
    <svg viewBox="0 0 720 190" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`sk${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient>
        <pattern id={`ht${id}`} width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="#000" opacity=".22" /></pattern>
      </defs>
      <rect width="720" height="190" fill={`url(#sk${id})`} />
      <Art kind={kind} sign={sign} />
      <rect width="720" height="190" fill={`url(#ht${id})`} />
      <rect width="720" height="190" fill="#3a2a18" opacity=".18" />
    </svg>
  );
}

// pick a banner from what the event is about
export function sceneKindFor(text: string, setting?: string): SceneKind {
  if (setting) return ({ factory: "strike", street: "strike", farm: "dust", hall: "court", office: "bank", summit: "hall", night: "war" } as Record<string, SceneKind>)[setting] ?? "hall";
  const t = text.toLowerCase();
  // the court first: a ruling on farm law is still a court story
  if (/court|justice|ruling|struck|supreme|trial|judge/.test(t)) return "court";
  if (/strike|union|labor|sit-down|picket|mill|workers/.test(t)) return "strike";
  if (/dust|drought|farm|flood|crop|storm|harvest|plains/.test(t)) return "dust";
  if (/war|troop|army|march|invade|rhineland|ethiopia|bomb|navy|soldier|front|spain/.test(t)) return "war";
  if (/bank|market|treasury|bond|money|budget|stock|deficit|tax/.test(t)) return "bank";
  return "hall";
}
