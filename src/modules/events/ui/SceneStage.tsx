// the illustrated panel behind a scene: a flat, stylized setting and silhouette
// portraits for the cast. the one speaking is lit, everyone else is in shadow.

import type { SceneDef } from "../index";

const SKY: Record<SceneDef["setting"], [string, string]> = {
  factory: ["#2a2420", "#110e0c"],
  office: ["#1d2530", "#0b0f14"],
  farm: ["#5a4426", "#1e150b"],
  hall: ["#2a2230", "#0f0b12"],
  summit: ["#20303a", "#0b1216"],
  street: ["#252a2f", "#0d0f11"],
  night: ["#121a2e", "#05070d"],
};

function Backdrop({ setting }: { setting: SceneDef["setting"] }) {
  switch (setting) {
    case "factory":
      return (
        <g fill="#0b0908" opacity="0.9">
          <rect x="40" y="110" width="260" height="190" />
          <rect x="80" y="40" width="26" height="80" /><rect x="140" y="20" width="26" height="100" /><rect x="200" y="50" width="26" height="70" />
          <polygon points="300,300 300,150 360,120 360,150 420,120 420,150 480,120 480,300" />
          <rect x="600" y="140" width="300" height="160" />
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={620 + i * 55} y="170" width="30" height="40" fill="#3a2a16" />)}
        </g>
      );
    case "office":
      return (
        <g>
          <rect x="330" y="40" width="240" height="160" fill="#0a0e13" stroke="#2c3644" strokeWidth="3" />
          <line x1="450" y1="40" x2="450" y2="200" stroke="#2c3644" strokeWidth="3" />
          <rect x="250" y="230" width="400" height="20" fill="#14100c" />
          <rect x="60" y="60" width="40" height="200" fill="#1a2030" />
          <circle cx="80" cy="50" r="18" fill="#1a2030" />
        </g>
      );
    case "farm":
      return (
        <g>
          <circle cx="760" cy="80" r="40" fill="#8a6a3a" opacity="0.5" />
          <polygon points="0,230 900,200 900,300 0,300" fill="#2a1d0e" />
          <polygon points="80,230 80,160 140,120 200,160 200,230" fill="#140e07" />
          <rect x="560" y="120" width="10" height="110" fill="#140e07" />
          <polygon points="565,120 600,150 565,140 530,150" fill="#140e07" />
          <path d="M0,180 Q200,150 400,190 T900,170 L900,300 L0,300 Z" fill="#6b5232" opacity="0.25" />
        </g>
      );
    case "summit":
      return (
        <g>
          {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={70 + i * 140} y="30" width="22" height="200" fill="#16232b" />)}
          <rect x="150" y="235" width="600" height="18" fill="#0d1418" />
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={200 + i * 115} y="210" width="10" height="25" fill="#2a3c48" />)}
        </g>
      );
    case "night":
      return (
        <g>
          {Array.from({ length: 40 }, (_, i) => <circle key={i} cx={(i * 97) % 900} cy={(i * 53) % 140} r={i % 3 === 0 ? 1.5 : 1} fill="#c8d0e0" opacity="0.5" />)}
          <polygon points="250,300 250,150 450,90 650,150 650,300" fill="#090c14" />
          {[0, 1, 2].map((i) => <rect key={i} x={300 + i * 110} y="180" width="40" height="50" fill="#e8b04a" opacity="0.5" />)}
          <rect x="420" y="240" width="60" height="60" fill="#090c14" />
        </g>
      );
    default:
      return <rect x="0" y="200" width="900" height="100" fill="#0a0c0e" />;
  }
}

// a simple head-and-shoulders silhouette
function Figure({ x, lit, label }: { x: number; lit: boolean; label: string }) {
  return (
    <g transform={`translate(${x},0)`} opacity={lit ? 1 : 0.45}>
      <path d="M-70,300 C-70,230 -45,205 0,205 C45,205 70,230 70,300 Z" fill={lit ? "#1c1f24" : "#0d0f12"} stroke={lit ? "#e8b04a" : "none"} strokeWidth="2" />
      <circle cx="0" cy="168" r="36" fill={lit ? "#1c1f24" : "#0d0f12"} stroke={lit ? "#e8b04a" : "none"} strokeWidth="2" />
      <rect x="-40" y="132" width="80" height="10" fill={lit ? "#1c1f24" : "#0d0f12"} opacity="0.9" />
      <text x="0" y="292" textAnchor="middle" fill={lit ? "#e8b04a" : "#5a6471"} fontFamily="Barlow Condensed" fontSize="14" letterSpacing="2">{label.toUpperCase()}</text>
    </g>
  );
}

export function SceneStage({ scene, speaking }: { scene: SceneDef; speaking: string }) {
  const [top, bottom] = SKY[scene.setting];
  const positions: Record<string, number> = { left: 170, center: 450, right: 730 };
  return (
    <svg viewBox="0 0 900 300" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width="900" height="300" fill="url(#sky)" />
      <Backdrop setting={scene.setting} />
      {scene.cast.map((member) => (
        <Figure key={member.id} x={positions[member.side]} lit={member.id === speaking} label={member.role.replace(/\{.*?\}/g, "").replace(/,\s*$/, "").trim() || "Speaker"} />
      ))}
    </svg>
  );
}
