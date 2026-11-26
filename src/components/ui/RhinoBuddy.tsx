import { useEffect, useState } from 'react';
import './rhino.css';

/**
 * A chunky anime-style grey rhino in the bottom-left corner. It plays a random gesture every few seconds,
 * and a click plays one straight away. Decorative only: it never blocks the page and is hidden from screen readers.
 */

type Gesture = 'stomp' | 'flex' | 'nap' | 'charge' | 'laugh' | 'wave' | 'sneeze' | 'shy' | 'love' | 'walk';

const GESTURES: { gesture: Gesture; line: string; ms: number }[] = [
  { gesture: 'stomp', line: 'BOOM! Heavy footsteps 🦶', ms: 1200 },
  { gesture: 'flex', line: 'Look how strong I am! 💪', ms: 1800 },
  { gesture: 'nap', line: 'Zzz… tiny nap 😴', ms: 3400 },
  { gesture: 'charge', line: 'Charge! 💨', ms: 1600 },
  { gesture: 'laugh', line: 'Hoho-hoho! 😂', ms: 1900 },
  { gesture: 'wave', line: 'Hello, friend! 👋', ms: 2000 },
  { gesture: 'sneeze', line: 'Ah… ACHOO! 🤧', ms: 1300 },
  { gesture: 'shy', line: 'Oh my… 🙈', ms: 1500 },
  { gesture: 'love', line: 'You are awesome! 💕', ms: 2000 },
  { gesture: 'walk', line: 'Heavy steps, coming through! 🐾', ms: 8000 },
];

const IDLE_MS = 7000;

const STAR = 'M0 -6 L1.6 -1.6 L6 0 L1.6 1.6 L0 6 L-1.6 1.6 L-6 0 L-1.6 -1.6 Z';
const HEART = 'M0 4 C-6 -1 -4 -6 0 -3 C4 -6 6 -1 0 4 Z';

export default function RhinoBuddy() {
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [duration, setDuration] = useState(1400);
  const [bubbleKey, setBubbleKey] = useState(0);
  const [line, setLine] = useState('');

  function play(next?: Gesture) {
    const chosen = next ? GESTURES.find((g) => g.gesture === next)! : GESTURES[Math.floor(Math.random() * GESTURES.length)];
    setGesture(chosen.gesture);
    setLine(chosen.line);
    setDuration(chosen.ms);
    setBubbleKey((k) => k + 1);
  }

  useEffect(() => {
    const idle = window.setInterval(() => play(), IDLE_MS);
    return () => window.clearInterval(idle);
  }, []);

  useEffect(() => {
    if (!gesture) return;
    const done = window.setTimeout(() => setGesture(null), duration);
    return () => window.clearTimeout(done);
  }, [gesture, bubbleKey, duration]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed bottom-2 left-3 z-30 w-28 print:hidden ${gesture === 'walk' ? 'rhino-walk' : ''}`}
    >
      {bubbleKey > 0 && (
        <div key={bubbleKey} className="bubble absolute -top-10 left-0 w-max max-w-[10rem] rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-xs font-medium shadow-md">
          {line}
        </div>
      )}
      <svg
        viewBox="0 0 120 120"
        className={`rhino-buddy pointer-events-auto block h-auto w-full cursor-pointer select-none ${gesture ? `g-${gesture}` : ''}`}
        onClick={() => play()}
        role="presentation"
      >
        {/* tail */}
        <g className="p-tail">
          <path d="M96 92 Q106 90 104 100" fill="none" stroke="#737373" strokeWidth="5" strokeLinecap="round" />
        </g>

        {/* body and legs */}
        <g className="p-body">
          <ellipse cx="60" cy="88" rx="34" ry="24" fill="#a3a3a3" />
          <ellipse cx="60" cy="97" rx="20" ry="10" fill="#d4d4d8" />
          <path d="M40 80 Q60 76 80 80" fill="none" stroke="#737373" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
        </g>
        <g className="p-leg-l">
          <path d="M42 96 L40 110" fill="none" stroke="#a3a3a3" strokeWidth="14" strokeLinecap="round" />
          <ellipse cx="38" cy="112" rx="9" ry="5" fill="#737373" />
        </g>
        <g className="p-leg-r">
          <path d="M78 96 L80 110" fill="none" stroke="#a3a3a3" strokeWidth="14" strokeLinecap="round" />
          <ellipse cx="82" cy="112" rx="9" ry="5" fill="#737373" />
        </g>

        {/* arms and hands */}
        <g className="p-arm-l">
          <path d="M32 84 Q20 94 24 102" fill="none" stroke="#a3a3a3" strokeWidth="11" strokeLinecap="round" />
          <circle cx="24" cy="104" r="6.5" fill="#737373" />
        </g>
        <g className="p-arm-r">
          <path d="M88 84 Q100 94 96 102" fill="none" stroke="#a3a3a3" strokeWidth="11" strokeLinecap="round" />
          <circle cx="96" cy="104" r="6.5" fill="#737373" />
        </g>

        {/* head */}
        <g className="p-head">
          <g className="p-ear-l">
            <circle cx="34" cy="42" r="8" fill="#a3a3a3" />
            <circle cx="34" cy="42" r="4" fill="#fda4af" />
          </g>
          <g className="p-ear-r">
            <circle cx="86" cy="42" r="8" fill="#a3a3a3" />
            <circle cx="86" cy="42" r="4" fill="#fda4af" />
          </g>

          <ellipse cx="60" cy="50" rx="30" ry="26" fill="#a3a3a3" />
          {/* skin folds */}
          <path d="M33 56 Q38 60 35 65 M87 56 Q82 60 85 65" fill="none" stroke="#737373" strokeWidth="1.4" strokeLinecap="round" />

          <ellipse className="blush" cx="38" cy="62" rx="5" ry="3" fill="#f9a8d4" />
          <ellipse className="blush" cx="82" cy="62" rx="5" ry="3" fill="#f9a8d4" />

          {/* big anime eyes */}
          <g className="eyes-open">
            <ellipse cx="46" cy="46" rx="5" ry="6.5" fill="#111827" />
            <ellipse cx="74" cy="46" rx="5" ry="6.5" fill="#111827" />
            <circle cx="47.8" cy="43.5" r="2.2" fill="#fff" />
            <circle cx="75.8" cy="43.5" r="2.2" fill="#fff" />
            <circle cx="44.5" cy="49.5" r="1.1" fill="#fff" />
            <circle cx="72.5" cy="49.5" r="1.1" fill="#fff" />
          </g>
          <g className="eyes-happy" fill="none" stroke="#111827" strokeWidth="2.4" strokeLinecap="round">
            <path d="M41 50 Q46 42 51 50" />
            <path d="M69 50 Q74 42 79 50" />
          </g>
          <g className="eyes-closed" fill="none" stroke="#111827" strokeWidth="2.2" strokeLinecap="round">
            <path d="M41 48 Q46 53 51 48" />
            <path d="M69 48 Q74 53 79 48" />
          </g>
          <g className="eyes-wink">
            <ellipse cx="46" cy="46" rx="5" ry="6.5" fill="#111827" />
            <circle cx="47.8" cy="43.5" r="2.2" fill="#fff" />
            <path d="M69 48 Q74 53 79 48" fill="none" stroke="#111827" strokeWidth="2.2" strokeLinecap="round" />
          </g>

          {/* thick brows */}
          <path d="M39 36 Q46 32 52 36 M68 36 Q74 32 81 36" fill="none" stroke="#525252" strokeWidth="2.2" strokeLinecap="round" />

          {/* snout with nostrils */}
          <ellipse cx="60" cy="68" rx="16" ry="10" fill="#bfbfbf" />
          <ellipse cx="54" cy="66" rx="2.2" ry="1.6" fill="#525252" />
          <ellipse cx="66" cy="66" rx="2.2" ry="1.6" fill="#525252" />
          {/* the single rhino horn: on the top of the nose, between the eyes */}
          <path d="M55 60 Q58 50 60 40 Q62 50 65 60 Z" fill="#e7e5e4" stroke="#78716c" strokeWidth="1" strokeLinejoin="round" />
          <path d="M60 40 Q62 50 65 60 L62 60 Q61 50 60 40 Z" fill="#a8a29e" opacity="0.7" />

          {/* mouths */}
          <g className="mouth-smile">
            <path d="M53 74 Q60 79 67 74" fill="none" stroke="#525252" strokeWidth="1.8" strokeLinecap="round" />
          </g>
          <g className="mouth-laugh">
            <path d="M50 72 Q60 84 70 72 Z" fill="#525252" />
            <ellipse cx="60" cy="79" rx="4" ry="2" fill="#fb7185" />
          </g>
          <g className="mouth-o">
            <circle cx="60" cy="76" r="3.5" fill="#525252" />
          </g>
          <g className="mouth-sleep">
            <path d="M56 75 L64 75" stroke="#525252" strokeWidth="1.8" strokeLinecap="round" />
          </g>
          <g className="sweat">
            <path d="M92 30 Q96 36 92 40 Q88 36 92 30 Z" fill="#60a5fa" />
          </g>
        </g>

        {/* stomp dust puffs */}
        <g className="dust" fill="#d4d4d8">
          <circle cx="26" cy="112" r="5" />
          <circle cx="94" cy="112" r="5" />
          <circle cx="60" cy="116" r="4" />
        </g>

        {/* flex and laugh sparkles */}
        <g className="sparkles">
          <g transform="translate(14 26)"><path className="spark" d={STAR} fill="#facc15" /></g>
          <g transform="translate(106 30)"><path className="spark" d={STAR} fill="#facc15" /></g>
        </g>

        {/* love hearts */}
        <g className="hearts" fill="#f43f5e">
          <path d={HEART} transform="translate(22 40) scale(1.6)" />
          <path d={HEART} transform="translate(98 48) scale(1.3)" />
          <path d={HEART} transform="translate(104 20) scale(1.1)" />
        </g>

        {/* nap Z's */}
        <g className="zzz" fill="#475569" fontWeight="700" fontFamily="sans-serif">
          <text x="92" y="30" fontSize="11">z</text>
          <text x="100" y="18" fontSize="14">Z</text>
        </g>

        <text className="bang" x="14" y="22" fontSize="20" fontWeight="800" fill="#ef4444" fontFamily="sans-serif">!</text>
      </svg>
    </div>
  );
}
