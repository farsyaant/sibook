"use client";

const CONFETTI_PIECES = [
  { left: "4%", delay: "0s", duration: "2.8s", color: "#1cb0f6", w: 8, h: 12 },
  { left: "11%", delay: "0.4s", duration: "3.2s", color: "#ffc800", w: 7, h: 10 },
  { left: "18%", delay: "0.9s", duration: "2.6s", color: "#2ed573", w: 9, h: 9 },
  { left: "26%", delay: "0.2s", duration: "3.4s", color: "#ff9600", w: 8, h: 14 },
  { left: "34%", delay: "0.7s", duration: "2.9s", color: "#a55eea", w: 7, h: 11 },
  { left: "42%", delay: "1.1s", duration: "3.1s", color: "#ff4b4b", w: 8, h: 10 },
  { left: "50%", delay: "0.1s", duration: "2.7s", color: "#1cb0f6", w: 9, h: 13 },
  { left: "58%", delay: "0.6s", duration: "3.3s", color: "#ffc800", w: 7, h: 10 },
  { left: "66%", delay: "1.0s", duration: "2.8s", color: "#2ed573", w: 8, h: 12 },
  { left: "74%", delay: "0.3s", duration: "3.0s", color: "#ff9600", w: 8, h: 9 },
  { left: "82%", delay: "0.8s", duration: "3.5s", color: "#a55eea", w: 7, h: 13 },
  { left: "90%", delay: "0.5s", duration: "2.6s", color: "#ff4b4b", w: 9, h: 11 },
  { left: "14%", delay: "1.4s", duration: "3.1s", color: "#2ed573", w: 7, h: 12 },
  { left: "38%", delay: "1.6s", duration: "2.8s", color: "#ffc800", w: 8, h: 10 },
  { left: "62%", delay: "1.3s", duration: "3.2s", color: "#1cb0f6", w: 7, h: 13 },
  { left: "86%", delay: "1.5s", duration: "2.9s", color: "#ff9600", w: 8, h: 11 },
];

/** Icon peringatan bulat kuning dengan segitiga oranye solid & animasi goyang. */
export function WarningBadge() {
  return (
    <div className="w-16 h-16 rounded-full bg-[#ffe39b] border-[3px] border-[#f4bf00] flex items-center justify-center mx-auto animate-warning-wiggle">
      <svg
        viewBox="0 0 24 24"
        className="w-9 h-9"
        aria-hidden="true"
        fill="none"
      >
        <path
          d="M12 3.2L21 19.2H3L12 3.2Z"
          fill="#ff9600"
          stroke="#ff9600"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <rect x="11.1" y="9" width="1.8" height="5.2" rx="0.9" fill="#ffe39b" />
        <circle cx="12" cy="16.4" r="1.05" fill="#ffe39b" />
      </svg>
    </div>
  );
}

/** Hujan konfeti ringan berbasis CSS untuk perayaan target waktu tercapai. */
export function ConfettiRain() {
  return (
    <div
      className="fixed inset-0 z-40 overflow-hidden pointer-events-none"
      aria-hidden="true"
    >
      {CONFETTI_PIECES.map((piece, idx) => (
        <span
          key={idx}
          className="absolute top-0 rounded-[2px] animate-confetti-fall"
          style={{
            left: piece.left,
            width: `${piece.w}px`,
            height: `${piece.h}px`,
            backgroundColor: piece.color,
            animationDelay: piece.delay,
            animationDuration: piece.duration,
          }}
        />
      ))}
    </div>
  );
}
