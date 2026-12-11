// The only icons in the app: flag, close and zoom. Small inline SVGs, no icon library.
type P = { size?: number };
const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
  className: 'icon',
});

export function FlagIcon({ size = 14 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M3.5 14V2.5" />
      <path d="M3.5 2.5h8l-1.8 3 1.8 3h-8" fill="currentColor" />
    </svg>
  );
}

export function CloseIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

export function ZoomInIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.4 10.4L14 14M5 7h4M7 5v4" />
    </svg>
  );
}

export function ZoomOutIcon({ size = 16 }: P) {
  return (
    <svg {...base(size)}>
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.4 10.4L14 14M5 7h4" />
    </svg>
  );
}
