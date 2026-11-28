export function SnakeSelfieIllustration({ className = '' }) {
  return (
    <svg
      viewBox="0 0 240 140"
      className={`rounded-md overflow-hidden select-none ${className}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="bgJungle" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3f2e21" />
          <stop offset="100%" stopColor="#1e1712" />
        </linearGradient>
        <linearGradient id="snakeScale" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#c59352" />
          <stop offset="50%" stopColor="#8c5a2b" />
          <stop offset="100%" stopColor="#4f3116" />
        </linearGradient>
      </defs>
      <rect width="240" height="140" fill="url(#bgJungle)" />
      <ellipse cx="35" cy="120" rx="50" ry="22" fill="#2b3a24" opacity="0.7" />
      <ellipse cx="205" cy="125" rx="60" ry="24" fill="#23301d" opacity="0.8" />
      <path
        d="M35 112 C45 65, 180 65, 195 108 C205 132, 42 135, 35 112 Z"
        fill="url(#snakeScale)"
        stroke="#2f1c0b"
        strokeWidth="3"
      />
      <path
        d="M55 96 C75 56, 165 58, 178 94 C185 112, 65 115, 55 96 Z"
        fill="#a8743a"
        stroke="#2f1c0b"
        strokeWidth="2.5"
      />
      <g fill="#3c2310" opacity="0.75">
        <ellipse cx="80" cy="86" rx="11" ry="6" transform="rotate(-12 80 86)" />
        <ellipse cx="115" cy="78" rx="13" ry="7" />
        <ellipse cx="152" cy="85" rx="11" ry="6" transform="rotate(14 152 85)" />
        <ellipse cx="66" cy="112" rx="14" ry="7" />
        <ellipse cx="122" cy="116" rx="16" ry="7" />
        <ellipse cx="168" cy="111" rx="13" ry="6" />
      </g>
      <path
        d="M95 48 C95 28, 145 28, 145 48 C147 64, 134 74, 120 74 C106 74, 93 64, 95 48 Z"
        fill="#b98344"
        stroke="#2f1c0b"
        strokeWidth="2.5"
      />
      <path d="M107 42 Q120 34 133 42" fill="none" stroke="#472a12" strokeWidth="3" strokeLinecap="round" />
      <circle cx="107" cy="49" r="4.5" fill="#f59e0b" stroke="#1c1917" strokeWidth="1.2" />
      <ellipse cx="107" cy="49" rx="1.3" ry="3.5" fill="#0c0a09" />
      <circle cx="133" cy="49" r="4.5" fill="#f59e0b" stroke="#1c1917" strokeWidth="1.2" />
      <ellipse cx="133" cy="49" rx="1.3" ry="3.5" fill="#0c0a09" />
      <path d="M120 73 L120 84 M120 84 L115 90 M120 84 L125 90" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
