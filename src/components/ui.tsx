"use client";

import { AREAS, type Area } from "@/lib/types";

/* Daymark design system.
   Spacing: cards p-5 (sm:p-6), grid gaps gap-4/gap-5, radius rounded-3xl for cards,
   rounded-xl for controls, rounded-full for pills.
   Type: page title 26–28px semibold, card title 15px semibold, body 14px, meta 12px. */

export function cx(...xs: (string | false | null | undefined)[]) {
  return xs.filter(Boolean).join(" ");
}

export type Tone = "neutral" | "accent" | "success" | "warn" | "danger" | "info" | "warm";

const TONE_SOFT: Record<Tone, string> = {
  neutral: "bg-sunken text-ink-2",
  accent: "bg-accent-soft text-accent",
  success: "bg-success-soft text-success",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  warm: "bg-warm-soft text-warm",
};

const TONE_SOLID: Record<Tone, string> = {
  neutral: "bg-faint",
  accent: "bg-accent",
  success: "bg-success",
  warn: "bg-warn",
  danger: "bg-danger",
  info: "bg-info",
  warm: "bg-warm",
};

const TONE_STROKE: Record<Tone, string> = {
  neutral: "var(--faint)",
  accent: "var(--accent)",
  success: "var(--success)",
  warn: "var(--warn)",
  danger: "var(--danger)",
  info: "var(--info)",
  warm: "var(--warm)",
};

/* ---------- typography ---------- */

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <Eyebrow className="mb-1">{eyebrow}</Eyebrow>}
        <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-ink sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cx("text-[11px] font-semibold uppercase tracking-[0.12em] text-muted", className)}>{children}</div>;
}

/* ---------- surfaces ---------- */

type CardTone = "default" | "mint" | "warm" | "brand" | "sunken";
const CARD_TONES: Record<CardTone, string> = {
  default: "bg-surface border border-line shadow-card",
  mint: "bg-mint border border-transparent",
  warm: "bg-warm-soft border border-transparent",
  brand: "bg-brand text-white border border-transparent",
  sunken: "bg-surface-2 border border-line",
};

export function Card({
  title,
  icon,
  action,
  children,
  className,
  tone = "default",
  padded = true,
}: {
  title?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  tone?: CardTone;
  padded?: boolean;
}) {
  return (
    <section className={cx("rounded-3xl", CARD_TONES[tone], padded && "p-5 sm:p-6", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && (
            <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold text-ink">
              {icon && <span className="text-muted">{icon}</span>}
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/* ---------- controls ---------- */

type BtnVariant = "primary" | "secondary" | "ghost" | "soft" | "danger" | "inverse" | "outline-inverse";
type BtnSize = "sm" | "md" | "lg";

const BTN_VARIANTS: Record<BtnVariant, string> = {
  primary: "bg-accent text-accent-fg hover:bg-accent-strong disabled:opacity-50",
  secondary: "border border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-50",
  ghost: "text-ink-2 hover:bg-sunken hover:text-ink disabled:opacity-40",
  soft: "bg-accent-soft text-accent hover:brightness-95 disabled:opacity-50",
  danger: "border border-danger/30 bg-surface text-danger hover:bg-danger-soft",
  inverse: "bg-white text-black hover:bg-white/90",
  "outline-inverse": "border border-white/15 text-white hover:bg-white/10",
};

const BTN_SIZES: Record<BtnSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-lg",
  md: "h-9 px-3.5 text-sm gap-1.5 rounded-xl",
  lg: "h-12 px-6 text-[15px] gap-2 rounded-full",
};

export function Button({ variant = "secondary", size = "md", className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize }) {
  return <button className={cx("inline-flex shrink-0 items-center justify-center font-medium transition-colors", BTN_VARIANTS[variant], BTN_SIZES[size], className)} {...props} />;
}

export function IconButton({ label, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button aria-label={label} title={label} className={cx("inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-sunken hover:text-ink", className)} {...props} />;
}

const field = "w-full h-9 rounded-xl border border-line bg-surface px-3 text-sm text-ink placeholder:text-faint focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(field, props.className)} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(field, "h-auto min-h-20 py-2", props.className)} />;
}

export function Select({ options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  return (
    <select {...props} className={cx(field, "pr-8", props.className)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Label({ text, children, className }: { text: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cx("block text-xs font-medium text-muted", className)}>
      <span className="mb-1.5 block">{text}</span>
      {children}
    </label>
  );
}

export function Segmented<T extends string>({ options, value, onChange, className }: { options: { value: T; label: React.ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cx("inline-flex rounded-xl bg-sunken p-0.5", className)}>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={cx("rounded-[10px] px-3 py-1 text-sm transition-colors", value === o.value ? "bg-surface font-medium text-ink shadow-card" : "text-muted hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ active, children, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button
      type="button"
      className={cx("inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors", active ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface text-ink-2 hover:bg-surface-2", className)}
      {...props}
    >
      {children}
    </button>
  );
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted">{children}</kbd>;
}

/* ---------- data display ---------- */

export function Progress({ value, className, tone = "accent" }: { value: number; className?: string; tone?: Tone }) {
  return (
    <div className={cx("h-1.5 w-full overflow-hidden rounded-full bg-sunken", className)}>
      <div className={cx("h-full rounded-full transition-all", TONE_SOLID[tone])} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Ring({ value, size = 120, stroke = 10, tone = "accent", track = "var(--sunken)", children, dashed }: { value: number; size?: number; stroke?: number; tone?: Tone; track?: string; children?: React.ReactNode; dashed?: boolean }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={dashed ? stroke / 2 : stroke} strokeDasharray={dashed ? `1 ${stroke}` : undefined} strokeLinecap="round" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={TONE_STROKE[tone]} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} className="transition-all duration-500" />
      </svg>
      {children && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>}
    </div>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: Tone; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", TONE_SOFT[tone], className)}>{children}</span>;
}

/** Status indicator: colored dot + label. */
export function StatusPill({ tone, children, icon }: { tone: Tone; children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold", TONE_SOFT[tone])}>
      {icon ?? <span className={cx("h-1.5 w-1.5 rounded-full", TONE_SOLID[tone])} />}
      {children}
    </span>
  );
}

/** Week-over-week change. `goodWhen` decides the color: more focus is good, more distraction is bad. */
export function Delta({ value, format = (n) => String(n), goodWhen = "up", className }: { value: number; format?: (n: number) => string; goodWhen?: "up" | "down"; className?: string }) {
  if (!value) return <span className={cx("text-xs text-faint", className)}>—</span>;
  const up = value > 0;
  const good = goodWhen === "up" ? up : !up;
  return (
    <span className={cx("inline-flex items-center gap-0.5 text-xs font-medium", good ? "text-success" : "text-danger", className)}>
      {up ? "▲" : "▼"} {format(Math.abs(value))}
    </span>
  );
}

export function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-0.5 text-2xl font-semibold tracking-tight text-ink">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-faint">{sub}</div>}
    </div>
  );
}

export function Empty({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cx("rounded-2xl border border-dashed border-line p-5 text-center text-sm text-muted", className)}>{children}</p>;
}

export function AreaDot({ area, className }: { area?: Area; className?: string }) {
  const a = AREAS.find((x) => x.id === area);
  return <span title={a?.label} className={cx("inline-block h-2 w-2 shrink-0 rounded-full", a?.color ?? "bg-faint", className)} />;
}

export const areaOptions = AREAS.map((a) => ({ value: a.id, label: a.label }));
