import { useEffect, useState } from 'react';
import './yellow-cat.css';

/**
 * A small anime-style yellow cat in the bottom-right corner. Its ears, tail, head, eyes, mouth, arms and legs
 * move separately, so each gesture looks different. It plays a random gesture every few seconds, and a
 * click plays one straight away. Decorative only: it never blocks the page and is hidden from screen readers.
 */

type Gesture = 'wave' | 'laugh' | 'sleep' | 'run' | 'roll' | 'spin' | 'wiggle' | 'wink' | 'surprise' | 'cheer' | 'walk';

const GESTURES: { gesture: Gesture; line: string; ms: number }[] = [
  { gesture: 'wave', line: 'Hi there! 👋', ms: 2000 },
  { gesture: 'laugh', line: 'Hahaha! 😂', ms: 1800 },
  { gesture: 'sleep', line: 'Zzz… 😴', ms: 3400 },
  { gesture: 'run', line: 'Zoom! 🏃', ms: 1600 },
  { gesture: 'roll', line: 'Wheeee, rolling! 🎡', ms: 1400 },
  { gesture: 'spin', line: 'Whirl! 🌀', ms: 1400 },
  { gesture: 'wiggle', line: 'Dance time! 💃', ms: 1800 },
  { gesture: 'wink', line: 'Psst… 😉', ms: 1400 },
  { gesture: 'surprise', line: 'Whoa! ❗', ms: 1300 },
  { gesture: 'cheer', line: 'Yay, you did it! 🎉', ms: 1800 },
  { gesture: 'walk', line: 'Let’s go for a walk! 🐾', ms: 8000 },
];

const IDLE_MS = 6000;

/** A four-point sparkle centred on 0,0. */
const STAR = 'M0 -6 L1.6 -1.6 L6 0 L1.6 1.6 L0 6 L-1.6 1.6 L-6 0 L-1.6 -1.6 Z';

export default function YellowCat() {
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

  // A gesture every few seconds.
  useEffect(() => {
    const idle = window.setInterval(() => play(), IDLE_MS);
    return () => window.clearInterval(idle);
  }, []);

  // Each gesture plays once, then the cat goes back to idle.
  useEffect(() => {
    if (!gesture) return;
    const done = window.setTimeout(() => setGesture(null), duration);
    return () => window.clearTimeout(done);
  }, [gesture, bubbleKey, duration]);

  return (
    <div aria-hidden="true" className={`pointer-events-none fixed bottom-2 right-3 z-30 w-28 print:hidden ${gesture === 'walk' ? 'yellow-walk' : ''}`}>
      {bubbleKey > 0 && (
        <div key={bubbleKey} className="bubble absolute -top-10 right-0 w-max max-w-[10rem] rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3 py-1.5 text-xs font-medium shadow-md">
          {line}
        </div>
      )}
      <svg
        viewBox="0 0 120 120"
        className={`yellow-cat pointer-events-auto block h-auto w-full cursor-pointer select-none ${gesture ? `g-${gesture}` : ''}`}
        onClick={() => play()}
        role="presentation"
      >
        {/* tail */}
        <g className="p-tail">
          <path d="M84 98 C108 100 114 78 104 64" fill="none" stroke="#f59e0b" strokeWidth="8" strokeLinecap="round" />
        </g>

        {/* body and legs */}
        <g className="p-body">
          <ellipse cx="60" cy="88" rx="26" ry="22" fill="#f59e0b" />
          <ellipse cx="60" cy="96" rx="13" ry="10" fill="#fef3c7" />
        </g>
        <g className="p-leg-l">
          <path d="M50 96 L46 110" fill="none" stroke="#f59e0b" strokeWidth="8" strokeLinecap="round" />
          <ellipse cx="44" cy="112" rx="7" ry="5" fill="#fff7ed" />
        </g>
        <g className="p-leg-r">
          <path d="M70 96 L74 110" fill="none" stroke="#f59e0b" strokeWidth="8" strokeLinecap="round" />
          <ellipse cx="76" cy="112" rx="7" ry="5" fill="#fff7ed" />
        </g>

        {/* arms and paws */}
        <g className="p-arm-l">
          <path d="M40 84 Q28 92 30 102" fill="none" stroke="#f59e0b" strokeWidth="9" strokeLinecap="round" />
          <circle cx="30" cy="104" r="6" fill="#fff7ed" />
        </g>
        <g className="p-arm-r">
          <path d="M80 84 Q92 92 90 102" fill="none" stroke="#f59e0b" strokeWidth="9" strokeLinecap="round" />
          <circle cx="90" cy="104" r="6" fill="#fff7ed" />
        </g>

        {/* head: ears, face and whiskers */}
        <g className="p-head">
          <g className="p-ear-l">
            <polygon points="36,36 36,10 54,28" fill="#f59e0b" />
            <polygon points="41,30 40,18 49,28" fill="#fda4af" />
          </g>
          <g className="p-ear-r">
            <polygon points="84,36 84,10 66,28" fill="#f59e0b" />
            <polygon points="79,30 80,18 71,28" fill="#fda4af" />
          </g>

          <circle cx="60" cy="48" r="27" fill="#f59e0b" />
          <ellipse cx="60" cy="60" rx="14" ry="9" fill="#fef3c7" />
          <ellipse className="blush" cx="40" cy="58" rx="5" ry="3" fill="#fb7185" />
          <ellipse className="blush" cx="80" cy="58" rx="5" ry="3" fill="#fb7185" />
          <polygon points="60,52 56,56 64,56" fill="#fb7185" />

          {/* big anime eyes with highlights */}
          <g className="eyes-open">
            <ellipse cx="49" cy="46" rx="5" ry="6.5" fill="#111827" />
            <ellipse cx="71" cy="46" rx="5" ry="6.5" fill="#111827" />
            <circle cx="50.8" cy="43.5" r="2.2" fill="#fff" />
            <circle cx="72.8" cy="43.5" r="2.2" fill="#fff" />
            <circle cx="47.5" cy="49.5" r="1.1" fill="#fff" />
            <circle cx="69.5" cy="49.5" r="1.1" fill="#fff" />
          </g>
          {/* happy squint (^ ^) */}
          <g className="eyes-happy" fill="none" stroke="#111827" strokeWidth="2.4" strokeLinecap="round">
            <path d="M44 50 Q49 42 54 50" />
            <path d="M66 50 Q71 42 76 50" />
          </g>
          {/* closed (sleeping) */}
          <g className="eyes-closed" fill="none" stroke="#111827" strokeWidth="2.2" strokeLinecap="round">
            <path d="M44 48 Q49 53 54 48" />
            <path d="M66 48 Q71 53 76 48" />
          </g>
          {/* wink: left eye open, right eye closed */}
          <g className="eyes-wink">
            <ellipse cx="49" cy="46" rx="5" ry="6.5" fill="#111827" />
            <circle cx="50.8" cy="43.5" r="2.2" fill="#fff" />
            <path d="M66 48 Q71 53 76 48" fill="none" stroke="#111827" strokeWidth="2.2" strokeLinecap="round" />
          </g>

          {/* brows */}
          <g className="brows" fill="none" stroke="#7c2d12" strokeWidth="1.6" strokeLinecap="round">
            <path d="M43 35 Q48 32 53 35" />
            <path d="M67 35 Q72 32 77 35" />
          </g>

          {/* mouths */}
          <g className="mouth-smile">
            <path d="M55 60 Q60 65 65 60" fill="none" stroke="#7c2d12" strokeWidth="1.8" strokeLinecap="round" />
          </g>
          <g className="mouth-laugh">
            <path d="M51 58 Q60 70 69 58 Z" fill="#7c2d12" />
            <ellipse cx="60" cy="66" rx="4" ry="2.2" fill="#fb7185" />
          </g>
          <g className="mouth-o">
            <circle cx="60" cy="63" r="3.5" fill="#7c2d12" />
          </g>
          <g className="mouth-sleep">
            <path d="M57 61 L63 61" stroke="#7c2d12" strokeWidth="1.8" strokeLinecap="round" />
          </g>

          <g stroke="#7c2d12" strokeWidth="1" opacity="0.6">
            <line x1="26" y1="54" x2="44" y2="56" />
            <line x1="26" y1="60" x2="44" y2="60" />
            <line x1="94" y1="54" x2="76" y2="56" />
            <line x1="94" y1="60" x2="76" y2="60" />
          </g>
        </g>

        {/* sparkles (happy gestures) */}
        <g className="sparkles">
          <g transform="translate(18 28)"><path className="spark" d={STAR} fill="#facc15" /></g>
          <g transform="translate(100 30)"><path className="spark" d={STAR} fill="#facc15" /></g>
          <g transform="translate(104 70)"><path className="spark" d={STAR} fill="#facc15" /></g>
        </g>

        {/* sleeping Z's */}
        <g className="zzz" fill="#475569" fontWeight="700" fontFamily="sans-serif">
          <text x="92" y="30" fontSize="11">z</text>
          <text x="100" y="18" fontSize="14">Z</text>
        </g>

        {/* surprise mark */}
        <text className="bang" x="92" y="22" fontSize="20" fontWeight="800" fill="#ef4444" fontFamily="sans-serif">!</text>
      </svg>
    </div>
  );
}
