"use client";

import { AppUIProvider } from "./AppUI";
import { FocusProvider } from "./FocusProvider";
import { Shell } from "./Shell";
import { StoreProvider } from "./StoreProvider";

export function AppRoot({ children }: { children: React.ReactNode }) {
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
