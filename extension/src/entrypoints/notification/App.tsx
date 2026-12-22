import { Suspense } from "react";

import { AppErrorScreen } from "@/ui/layout/AppErrorScreen";
import { AppLoadingScreen } from "@/ui/layout/AppLoadingScreen";
import { ApprovalQueuePage } from "@/ui/pages/approvals/ApprovalQueuePage";
import { Toaster } from "@/ui/primitives/sonner";
import type { WalletConnectionResult } from "@/ui/wallet/connection/connectWallet";
import { WalletConnection, WalletLockBoundary } from "@/ui/wallet/connection/WalletConnection";

export function App({ connection }: { connection: Promise<WalletConnectionResult> }) {
  return (
    <Suspense fallback={<AppLoadingScreen surface="popup" />}>
      <WalletConnection
        connection={connection}
        loading={<AppLoadingScreen surface="popup" />}
        failure={<AppErrorScreen surface="popup" />}
      >
        <WalletLockBoundary>
          <ApprovalQueuePage />
          <Toaster />
        </WalletLockBoundary>
      </WalletConnection>
    </Suspense>
  );
}
