import { RouterProvider } from "@tanstack/react-router";
import { Suspense } from "react";
import { createUiRouter } from "@/router";
import { AppErrorScreen } from "@/ui/layout/AppErrorScreen";
import { AppLoadingScreen } from "@/ui/layout/AppLoadingScreen";
import { Toaster } from "@/ui/primitives/sonner";
import type { WalletConnectionResult } from "@/ui/wallet/connection/connectWallet";
import { WalletConnection, WalletLockBoundary } from "@/ui/wallet/connection/WalletConnection";

const router = createUiRouter("onboarding");

export function App({ connection }: { connection: Promise<WalletConnectionResult> }) {
  return (
    <Suspense fallback={<AppLoadingScreen surface="onboarding" />}>
      <WalletConnection
        connection={connection}
        loading={<AppLoadingScreen surface="onboarding" />}
        failure={<AppErrorScreen surface="onboarding" />}
      >
        <WalletLockBoundary>
          <RouterProvider router={router} />
          <Toaster />
        </WalletLockBoundary>
      </WalletConnection>
    </Suspense>
  );
}
