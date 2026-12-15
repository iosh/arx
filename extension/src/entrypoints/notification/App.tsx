import type { Approval, UnlockRequest } from "@arx/core/wallet";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { OriginDisplay, SiteIcon } from "@/ui/components/OriginDisplay";
import { PopupErrorScreen } from "@/ui/components/PopupErrorScreen";
import { PopupLoadingScreen } from "@/ui/components/PopupLoadingScreen";
import { Button } from "@/ui/components/ui/button";
import { Toaster } from "@/ui/components/ui/sonner";
import { UnlockForm } from "@/ui/components/unlock-form/UnlockForm";
import { approvalsQueryOptions, unlockRequestsQueryOptions } from "@/ui/wallet/approvals/approvalQueries";
import type { WalletConnectionResult } from "@/ui/wallet/connection/connectWallet";
import { WalletConnection, WalletLockBoundary } from "@/ui/wallet/connection/WalletConnection";
import { useWallet } from "@/ui/wallet/connection/WalletContext";
import { useWalletMutation } from "@/ui/wallet/useWalletMutation";

type QueueItem =
  | Readonly<{ type: "approval"; key: string; origin: string; createdAt: number; approval: Approval }>
  | Readonly<{ type: "unlock"; key: string; origin: string; createdAt: number; unlockRequest: UnlockRequest }>;

const buildQueue = (approvals: readonly Approval[], unlockRequests: readonly UnlockRequest[]): QueueItem[] => {
  const items: QueueItem[] = [
    ...approvals.map((approval) => ({
      type: "approval" as const,
      key: `approval:${approval.approvalId}`,
      origin: approval.origin,
      createdAt: approval.createdAt,
      approval,
    })),
    ...unlockRequests.map((unlockRequest) => ({
      type: "unlock" as const,
      key: `unlock:${unlockRequest.origin}:${unlockRequest.namespace}`,
      origin: unlockRequest.origin,
      createdAt: unlockRequest.createdAt,
      unlockRequest,
    })),
  ];

  items.sort((left, right) => left.createdAt - right.createdAt);
  return items;
};

const getRequestSubtitleKey = (item: QueueItem) => {
  if (item.type === "unlock") return "approvalRequestConnect" as const;

  switch (item.approval.type) {
    case "accountAccess":
      return "approvalRequestConnect" as const;
    case "addNetwork":
      return "approvalRequestAddNetwork" as const;
    case "addToken":
      return "approvalRequestAddToken" as const;
    case "sign":
      return "approvalRequestSign" as const;
    case "sendTransaction":
      return "approvalRequestTransaction" as const;
  }
};

function ApprovalHeader({ origin, subtitle }: { origin: string; subtitle: string }) {
  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-3">
      <SiteIcon origin={origin} />
      <div className="min-w-0 flex-1">
        <OriginDisplay origin={origin} className="block text-[15px] leading-tight font-semibold text-foreground" />
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>
    </header>
  );
}

function ApprovalQueueBar({
  index,
  total,
  onPrev,
  onNext,
  onRejectAll,
  rejectingAll,
}: {
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
  onRejectAll: () => void;
  rejectingAll: boolean;
}) {
  const { t } = useTranslation("wallet");

  return (
    <div className="flex shrink-0 items-center justify-between border-b border-border bg-muted/40 px-3 py-1.5 text-xs">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onPrev}
          disabled={index <= 0}
          aria-label={t("previousRequest")}
          className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="min-w-10 text-center font-medium tabular-nums text-foreground">
          {index + 1} / {total}
        </span>
        <button
          type="button"
          onClick={onNext}
          disabled={index >= total - 1}
          aria-label={t("nextRequest")}
          className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <button
        type="button"
        onClick={onRejectAll}
        disabled={rejectingAll}
        className="font-medium text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline disabled:opacity-50"
      >
        {t("rejectAll")}
      </button>
    </div>
  );
}

function LockedApprovalBody({ onReject, rejecting }: { onReject: () => void; rejecting: boolean }) {
  const { t } = useTranslation("wallet");

  return (
    <UnlockForm
      focusPassword
      className="flex min-h-0 flex-1 flex-col"
      contentClassName="flex flex-1 flex-col justify-center px-6"
      header={<p className="mb-6 text-center text-sm text-muted-foreground">{t("unlockToReviewRequest")}</p>}
      renderFooter={({ canSubmit, pending }) => (
        <footer className="flex shrink-0 gap-2.5 border-t border-border bg-background px-4 py-3">
          <Button type="button" variant="outline" onClick={onReject} disabled={pending || rejecting} className="flex-1">
            {t("reject")}
          </Button>
          <Button
            type="submit"
            disabled={!canSubmit || rejecting}
            loading={pending}
            className="flex-1 aria-busy:opacity-70"
          >
            {t("unlock")}
          </Button>
        </footer>
      )}
    />
  );
}

function UnlockedApprovalShell({ onReject, rejecting }: { onReject: () => void; rejecting: boolean }) {
  const { t } = useTranslation("wallet");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1" />
      <footer className="flex shrink-0 gap-2.5 border-t border-border bg-background px-4 py-3">
        <Button type="button" variant="outline" onClick={onReject} disabled={rejecting} className="flex-1">
          {t("reject")}
        </Button>
      </footer>
    </div>
  );
}

function NotificationContent() {
  const { client: wallet, status } = useWallet();
  const { t } = useTranslation("wallet");
  const approvalsQuery = useQuery(approvalsQueryOptions(wallet));
  const unlockRequestsQuery = useQuery(unlockRequestsQueryOptions(wallet));

  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const rejectCurrentMutation = useWalletMutation({
    mutationFn: async (item: QueueItem) => {
      if (item.type === "approval") {
        await wallet.approvals.reject({ approvalId: item.approval.approvalId });
      } else {
        await wallet.approvals.rejectUnlockRequest({
          origin: item.unlockRequest.origin,
          namespace: item.unlockRequest.namespace,
        });
      }
    },
  });

  const rejectAllMutation = useWalletMutation({
    mutationFn: () => wallet.approvals.rejectAll(),
  });

  const ready = approvalsQuery.isSuccess && unlockRequestsQuery.isSuccess;
  const queue = ready ? buildQueue(approvalsQuery.data, unlockRequestsQuery.data) : [];

  useEffect(() => {
    if (ready && queue.length === 0) {
      window.close();
    }
  }, [ready, queue.length]);

  if (approvalsQuery.isError || unlockRequestsQuery.isError) {
    return <PopupErrorScreen />;
  }

  if (!ready) {
    return <PopupLoadingScreen />;
  }

  if (queue.length === 0) {
    return null;
  }

  const foundIndex = selectedKey ? queue.findIndex((item) => item.key === selectedKey) : -1;
  const currentIndex = foundIndex >= 0 ? foundIndex : 0;
  const currentItem = queue[currentIndex];
  if (!currentItem) return null;

  const subtitle = t(getRequestSubtitleKey(currentItem));

  return (
    <main className="flex h-full flex-col bg-background font-sans text-foreground">
      <title>{`${subtitle} · ARX`}</title>
      {queue.length > 1 && (
        <ApprovalQueueBar
          index={currentIndex}
          total={queue.length}
          onPrev={() => setSelectedKey(queue[Math.max(0, currentIndex - 1)]?.key ?? null)}
          onNext={() => setSelectedKey(queue[Math.min(queue.length - 1, currentIndex + 1)]?.key ?? null)}
          onRejectAll={() => rejectAllMutation.mutate()}
          rejectingAll={rejectAllMutation.isPending}
        />
      )}
      <ApprovalHeader origin={currentItem.origin} subtitle={subtitle} />
      {status === "locked" ? (
        <LockedApprovalBody
          onReject={() => rejectCurrentMutation.mutate(currentItem)}
          rejecting={rejectCurrentMutation.isPending}
        />
      ) : (
        <UnlockedApprovalShell
          onReject={() => rejectCurrentMutation.mutate(currentItem)}
          rejecting={rejectCurrentMutation.isPending}
        />
      )}
    </main>
  );
}

export function App({ connection }: { connection: Promise<WalletConnectionResult> }) {
  return (
    <Suspense fallback={<PopupLoadingScreen />}>
      <WalletConnection connection={connection} loading={<PopupLoadingScreen />} failure={<PopupErrorScreen />}>
        <WalletLockBoundary>
          <NotificationContent />
          <Toaster />
        </WalletLockBoundary>
      </WalletConnection>
    </Suspense>
  );
}
