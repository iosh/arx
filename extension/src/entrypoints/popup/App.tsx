import { RouterProvider } from "@tanstack/react-router";
import { Suspense, useEffect, useState } from "react";
import { createUiRouter } from "@/router";
import { AppErrorScreen } from "@/ui/layout/AppErrorScreen";
import { AppLoadingScreen } from "@/ui/layout/AppLoadingScreen";
import { OnboardingLauncher } from "@/ui/pages/unlock/OnboardingLauncher";
import { UnlockScreen } from "@/ui/pages/unlock/UnlockScreen";
import { Toaster } from "@/ui/primitives/sonner";
import type { WalletConnectionResult } from "@/ui/wallet/connection/connectWallet";
import { WalletConnection, WalletLockBoundary } from "@/ui/wallet/connection/WalletConnection";
import { useWallet } from "@/ui/wallet/connection/WalletContext";

const router = createUiRouter("popup");

function Popup() {
  const { status } = useWallet();
  const [focusInitialUnlock, setFocusInitialUnlock] = useState(true);

  useEffect(() => {
    setFocusInitialUnlock(false);
  }, []);

  return (
    <WalletLockBoundary>
      {status === "uninitialized" && <OnboardingLauncher />}
      {status === "locked" && <UnlockScreen focusPassword={focusInitialUnlock} />}
      {status === "unlocked" && <RouterProvider router={router} />}
      <Toaster />
    </WalletLockBoundary>
  );
}

export function App({ connection }: { connection: Promise<WalletConnectionResult> }) {
  return (
    <Suspense fallback={<AppLoadingScreen surface="popup" />}>
      <WalletConnection
        connection={connection}
        loading={<AppLoadingScreen surface="popup" />}
        failure={<AppErrorScreen surface="popup" />}
      >
        <Popup />
      </WalletConnection>
    </Suspense>
  );
}
