"use client";

import { usePathname } from "next/navigation";
import { AppUIProvider } from "./AppUI";
import { FocusProvider } from "./FocusProvider";
import { Shell } from "./Shell";
import { StoreProvider } from "./StoreProvider";

export function AppRoot({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  // Marketing/auth pages stand alone — no shell, and no data fetch before sign-in.
  if (path === "/login") return <>{children}</>;

  return (
    <AppUIProvider>
      <StoreProvider>
        <FocusProvider>
          <Shell>{children}</Shell>
        </FocusProvider>
      </StoreProvider>
    </AppUIProvider>
  );
}
