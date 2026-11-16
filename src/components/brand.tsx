export const APP_NAME = "Daymark";
export const TAGLINE = "Make room for what matters.";

/** The Daymark compass mark. Mirrors public/daymark-*.png. */
export function BrandMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-label={APP_NAME} role="img">
      <rect width="100" height="100" rx="22" fill="#273a5a" />
      <circle cx="50" cy="50" r="28" fill="none" stroke="#e8f0eb" strokeWidth="4.2" />
      <path d="M50 27 L57 50 L43 50 Z" fill="#96d6b6" />
      <path d="M50 73 L57 50 L43 50 Z" fill="#d6e8de" />
      <circle cx="50" cy="50" r="3" fill="#fff" />
    </svg>
  );
}

export function Wordmark({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <BrandMark size={compact ? 28 : 34} />
      <div className="leading-tight">
        <div className="text-[17px] font-semibold tracking-tight text-ink">daymark</div>
        {!compact && <div className="text-[11px] text-muted">{TAGLINE}</div>}
      </div>
    </div>
  );
}
