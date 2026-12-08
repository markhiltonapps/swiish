/** The Neato Ventures atom: orange, mustard and teal rings around a teal nucleus. */
export default function AtomMark({ className, spin }: { className?: string; spin?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <g className={spin ? 'nv-orbit' : undefined} style={{ transformOrigin: 'center' }} fill="none" strokeWidth="4.5">
        <ellipse cx="32" cy="32" rx="28" ry="10.5" stroke="#f75a33" transform="rotate(60 32 32)" />
        <ellipse cx="32" cy="32" rx="28" ry="10.5" stroke="#f2c84a" transform="rotate(-60 32 32)" />
        <ellipse cx="32" cy="32" rx="28" ry="10.5" stroke="#45c4c2" />
      </g>
      <circle cx="32" cy="32" r="7" fill="#45c4c2" />
    </svg>
  );
}
