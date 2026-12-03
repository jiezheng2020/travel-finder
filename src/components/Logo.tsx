/**
 * The Pin & Bowl logo, drawn inline so its parts can move.
 * `intro` plays once (the pin drops in, then the bowl and chopsticks arrive);
 * `loop` keeps bobbing for loading screens.
 */
export function Logo({ size = 84, motion }: { size?: number; motion?: 'intro' | 'loop' }) {
  return (
    <svg className={`logo ${motion ? `m-${motion}` : ''}`} viewBox="0 0 512 512" width={size} height={size} aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#b8301c" />
      <g className="l-all">
        <path d="M256 436C256 436 128 306 128 212a128 128 0 0 1 256 0c0 94-128 224-128 224Z" fill="#f5efe4" />
        <g className="l-bowl">
          <path d="M180 214h152a76 76 0 0 1-152 0Z" fill="#b8301c" />
          <rect x="226" y="286" width="60" height="14" rx="4" fill="#b8301c" />
        </g>
        <path className="l-sticks" d="M204 190l118-58M226 194l106-40" stroke="#1f1a17" strokeWidth="10" strokeLinecap="round" />
      </g>
    </svg>
  )
}

/** Small looping logo with a line of text, for anything that takes a moment. */
export function Loader({ text }: { text: string }) {
  return (
    <div className="loader" role="status">
      <Logo size={56} motion="loop" />
      <span>{text}</span>
    </div>
  )
}
