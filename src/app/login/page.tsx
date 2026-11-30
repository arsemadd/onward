"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { BrandMark } from "@/components/brand";

const display = Fraunces({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-login-display" });
const body = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-login-body" });

const SHOTS = [
  { src: "/marketing/today.png", alt: "Today dashboard — tasks, focus timer and routines", label: "Today", caption: "One place for what needs you now" },
  { src: "/marketing/career.png", alt: "Career pipeline with applications and follow-ups", label: "Career", caption: "Track every application without the spreadsheet" },
  { src: "/marketing/notes.png", alt: "Notes library with topics and rich media", label: "Notes", caption: "Capture freely, organise when you're ready" },
  { src: "/marketing/interview.png", alt: "Interview prep with mock practice", label: "Interview prep", caption: "Practise against the real job post" },
] as const;

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") || "/";
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [shot, setShot] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setReady(true), 40);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const t = setInterval(() => setShot((i) => (i + 1) % SHOTS.length), 4200);
    return () => clearInterval(t);
  }, []);

  const href = `/api/auth/login?next=${encodeURIComponent(next.startsWith("/") && !next.startsWith("//") ? next : "/")}`;

  return (
    <div className={`${display.variable} ${body.variable} login-page min-h-screen bg-[#f3f1eb] text-[#1a211c] antialiased`}>
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        {/* Left — auth */}
        <section className="relative flex flex-col justify-between px-8 py-10 sm:px-12 lg:px-16 lg:py-14">
          <div className="pointer-events-none absolute inset-0 opacity-[0.45]" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, #c9c4b8 1px, transparent 0)", backgroundSize: "22px 22px" }} />
          <div className="relative">
            <Link href="/" className="inline-flex items-center gap-3">
              <BrandMark size={40} />
              <span className="font-[family-name:var(--font-login-body)] text-[22px] font-semibold tracking-tight">daymark</span>
            </Link>
          </div>

          <div className={`relative mx-auto w-full max-w-[400px] py-12 transition duration-700 ${ready ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"}`}>
            <p className="mb-3 font-[family-name:var(--font-login-body)] text-xs font-semibold uppercase tracking-[0.18em] text-[#6b746e]">Life OS for focused people</p>
            <h1 className="font-[family-name:var(--font-login-display)] text-[2.35rem] leading-[1.12] font-medium tracking-tight text-[#152019] sm:text-[2.75rem]">
              {mode === "signin" ? "Welcome back." : "Make room for what matters."}
            </h1>
            <p className="mt-4 max-w-sm font-[family-name:var(--font-login-body)] text-[15px] leading-relaxed text-[#5a635c]">
              {mode === "signin"
                ? "Sign in to your Daymark — today, career pipeline, notes and interview prep, in one place."
                : "Start Daymark to plan your day, track applications, keep notes and prepare for interviews."}
            </p>

            <div className="mt-8 inline-flex rounded-xl border border-[#ddd8ce] bg-[#ebe7df] p-1 font-[family-name:var(--font-login-body)] text-sm">
              <button type="button" onClick={() => setMode("signin")} className={`rounded-lg px-4 py-2 font-medium transition ${mode === "signin" ? "bg-white text-[#152019] shadow-[0_1px_2px_rgb(20_30_25/0.08)]" : "text-[#6b746e] hover:text-[#152019]"}`}>
                Sign in
              </button>
              <button type="button" onClick={() => setMode("signup")} className={`rounded-lg px-4 py-2 font-medium transition ${mode === "signup" ? "bg-white text-[#152019] shadow-[0_1px_2px_rgb(20_30_25/0.08)]" : "text-[#6b746e] hover:text-[#152019]"}`}>
                Sign up
              </button>
            </div>

            <a
              href={href}
              className="mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#d4cfc4] bg-white font-[family-name:var(--font-login-body)] text-[15px] font-semibold text-[#1a211c] transition hover:border-[#b9b3a6] hover:bg-[#faf9f6]"
            >
              <GoogleIcon />
              {mode === "signin" ? "Continue with Google" : "Get started with Google"}
            </a>

            <p className="mt-5 font-[family-name:var(--font-login-body)] text-xs leading-relaxed text-[#7a837c]">
              No password stored. Daymark uses Google sign-in only, and your notes stay in your private cloud — never sold or shared.
            </p>

            <div className="mt-10 overflow-hidden rounded-2xl border border-[#ddd8ce] bg-[#1e332c] shadow-[0_12px_32px_rgb(20_30_25/0.12)] lg:hidden">
              <div className="relative aspect-[16/10] w-full">
                <Image src={SHOTS[shot].src} alt={SHOTS[shot].alt} fill sizes="400px" className="object-cover object-top" />
              </div>
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <p className="font-[family-name:var(--font-login-body)] text-sm text-[#d5e4db]">{SHOTS[shot].caption}</p>
                <div className="flex shrink-0 gap-1.5">
                  {SHOTS.map((s, i) => (
                    <button key={s.src} type="button" aria-label={s.label} onClick={() => setShot(i)} className={`h-1.5 rounded-full transition-all ${i === shot ? "w-5 bg-[#96d6b6]" : "w-1.5 bg-white/35"}`} />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <p className="relative font-[family-name:var(--font-login-body)] text-xs text-[#8a928b]">© {new Date().getFullYear()} Daymark · Built as a personal Life OS</p>
        </section>

        {/* Right — product snapshots */}
        <section className="relative hidden overflow-hidden lg:block">
          <div className="absolute inset-0 bg-[linear-gradient(145deg,#1e332c_0%,#243a55_48%,#2a4a3f_100%)]" />
          <div className="absolute inset-0 opacity-40" style={{ backgroundImage: "radial-gradient(ellipse 80% 60% at 70% 20%, #3d7a62 0%, transparent 55%), radial-gradient(ellipse 50% 40% at 10% 90%, #2f5578 0%, transparent 50%)" }} />
          <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")" }} />

          <div className="relative flex h-full flex-col justify-between px-10 py-12 xl:px-14">
            <div className={`max-w-md transition duration-700 delay-150 ${ready ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"}`}>
              <p className="font-[family-name:var(--font-login-body)] text-xs font-semibold uppercase tracking-[0.2em] text-[#9bb8a8]">Product tour</p>
              <h2 className="mt-3 font-[family-name:var(--font-login-display)] text-3xl leading-tight font-medium text-[#f2f6f3] xl:text-[2.1rem]">
                {SHOTS[shot].caption}
              </h2>
            </div>

            <div className="relative mx-auto mt-8 mb-6 h-[min(58vh,520px)] w-full max-w-[640px]">
              {SHOTS.map((s, i) => {
                const offset = (i - shot + SHOTS.length) % SHOTS.length;
                const active = offset === 0;
                const next1 = offset === 1;
                const next2 = offset === 2;
                const style = active
                  ? { transform: "translate(0,0) rotate(-1.2deg) scale(1)", zIndex: 30, opacity: 1 }
                  : next1
                    ? { transform: "translate(28px,18px) rotate(2.4deg) scale(0.94)", zIndex: 20, opacity: 0.88 }
                    : next2
                      ? { transform: "translate(-22px,36px) rotate(-3.2deg) scale(0.88)", zIndex: 10, opacity: 0.55 }
                      : { transform: "translate(0,48px) rotate(0deg) scale(0.82)", zIndex: 0, opacity: 0 };
                return (
                  <button
                    key={s.src}
                    type="button"
                    onClick={() => setShot(i)}
                    aria-label={`Show ${s.label}`}
                    className="login-shot absolute inset-x-0 top-0 transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={style}
                  >
                    <div className={`overflow-hidden rounded-2xl border border-white/15 bg-[#0f1613] shadow-[0_24px_60px_rgb(0_0_0/0.35)] ${active ? "login-shot-active" : ""}`}>
                      <div className="flex items-center gap-1.5 border-b border-white/10 bg-[#152019]/90 px-3 py-2">
                        <span className="h-2 w-2 rounded-full bg-[#5a6b63]" />
                        <span className="h-2 w-2 rounded-full bg-[#5a6b63]" />
                        <span className="h-2 w-2 rounded-full bg-[#5a6b63]" />
                        <span className="ml-2 font-[family-name:var(--font-login-body)] text-[11px] text-[#9aa89f]">{s.label}</span>
                      </div>
                      <div className="relative aspect-[16/10] w-full">
                        <Image src={s.src} alt={s.alt} fill sizes="640px" className="object-cover object-top" priority={i === 0} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className={`flex items-center justify-between gap-4 transition duration-700 delay-300 ${ready ? "opacity-100" : "opacity-0"}`}>
              <div className="flex gap-2">
                {SHOTS.map((s, i) => (
                  <button key={s.src} type="button" aria-label={s.label} onClick={() => setShot(i)} className={`h-1.5 rounded-full transition-all ${i === shot ? "w-8 bg-[#96d6b6]" : "w-1.5 bg-white/30 hover:bg-white/50"}`} />
                ))}
              </div>
              <p className="font-[family-name:var(--font-login-body)] text-sm text-[#a7b8ae]">Today · Career · Notes · Interviews</p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center bg-[#f3f1eb] text-sm text-[#6b746e]">Opening Daymark…</div>}>
      <LoginForm />
    </Suspense>
  );
}
