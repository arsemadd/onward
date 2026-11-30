import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign in · Daymark",
  description: "Sign in to Daymark — your Life OS for today, career, notes and interview prep.",
};

/** Force light styling on the marketing login page (portfolio-first). */
export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <div className="light">{children}</div>;
}
