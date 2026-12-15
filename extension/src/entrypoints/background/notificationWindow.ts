import type { WalletApi } from "@arx/core/wallet";
import browser from "webextension-polyfill";

const NOTIFICATION_WIDTH = 416;
const NOTIFICATION_HEIGHT = 638;
const WINDOW_MARGIN = 16;

type NotificationWindowController = Readonly<{
  focusIfOpen(): Promise<void>;
  stop(): void;
}>;

const buildRequestKeys = async (wallet: WalletApi): Promise<Set<string>> => {
  const [approvals, unlockRequests] = await Promise.all([
    wallet.approvals.list(),
    wallet.approvals.listUnlockRequests(),
  ]);
  const keys = new Set<string>();
  for (const approval of approvals) keys.add(`approval:${approval.approvalId}`);
  for (const unlock of unlockRequests) keys.add(`unlock:${unlock.origin}:${unlock.namespace}`);
  return keys;
};

const findExistingNotificationWindow = async (notificationUrl: string): Promise<number | null> => {
  const windows = await browser.windows.getAll({ populate: true, windowTypes: ["popup"] });
  for (const win of windows) {
    if (win.id === undefined) continue;
    if (win.tabs?.some((tab) => tab.url?.startsWith(notificationUrl))) {
      return win.id;
    }
  }
  return null;
};

const computeWindowPosition = async (): Promise<{ top?: number; left?: number }> => {
  try {
    let target = await browser.windows.getLastFocused();
    if (target.type !== "normal") {
      const normalWindows = await browser.windows.getAll({ windowTypes: ["normal"] });
      target = normalWindows.find((win) => win.focused) ?? normalWindows[0] ?? target;
    }

    if (target.top !== undefined && target.left !== undefined && target.width !== undefined) {
      // Preserve negative coordinates so secondary monitors positioned left/above primary work correctly.
      return {
        top: Math.round(target.top + WINDOW_MARGIN),
        left: Math.round(target.left + target.width - NOTIFICATION_WIDTH - WINDOW_MARGIN),
      };
    }
  } catch {
    // Fall back to browser default placement if no window is available.
  }
  return {};
};

export const startNotificationWindowController = (wallet: WalletApi): NotificationWindowController => {
  const notificationUrl = browser.runtime.getURL("/notification.html");
  let notificationWindowId: number | null = null;
  let openPromise: Promise<void> | null = null;
  let knownRequestKeys = new Set<string>();
  let syncing = false;
  let resyncRequested = false;

  const updateBadge = async (count: number): Promise<void> => {
    try {
      await browser.action.setBadgeText({ text: count > 0 ? String(count) : "" });
    } catch {
      // Ignore badge update errors when action API is unavailable.
    }
  };

  const openOrFocusWindow = async (): Promise<void> => {
    if (openPromise) return openPromise;

    openPromise = (async () => {
      const existingId = notificationWindowId ?? (await findExistingNotificationWindow(notificationUrl));
      if (existingId !== null) {
        try {
          await browser.windows.update(existingId, { focused: true });
          notificationWindowId = existingId;
          return;
        } catch {
          notificationWindowId = null;
        }
      }

      const position = await computeWindowPosition();
      const created = await browser.windows.create({
        url: notificationUrl,
        type: "popup",
        width: NOTIFICATION_WIDTH,
        height: NOTIFICATION_HEIGHT,
        focused: true,
        ...position,
      });

      notificationWindowId = created.id ?? null;

      // Firefox may ignore left/top on windows.create; adjust position after creation if needed.
      if (
        notificationWindowId !== null &&
        position.left !== undefined &&
        position.top !== undefined &&
        (created.left !== position.left || created.top !== position.top)
      ) {
        try {
          await browser.windows.update(notificationWindowId, { left: position.left, top: position.top });
        } catch {
          // Keep the created window even if repositioning is rejected by the window manager.
        }
      }
    })().finally(() => {
      openPromise = null;
    });

    return openPromise;
  };

  const syncPendingRequests = async (): Promise<void> => {
    if (syncing) {
      resyncRequested = true;
      return;
    }
    syncing = true;

    try {
      do {
        resyncRequested = false;
        const nextKeys = await buildRequestKeys(wallet);
        let hasNewRequest = false;
        for (const key of nextKeys) {
          if (!knownRequestKeys.has(key)) {
            hasNewRequest = true;
            break;
          }
        }
        knownRequestKeys = nextKeys;
        await updateBadge(nextKeys.size);

        if (hasNewRequest) {
          await openOrFocusWindow();
        }
      } while (resyncRequested);
    } finally {
      syncing = false;
    }
  };

  const handleWindowRemoved = (windowId: number): void => {
    if (windowId !== notificationWindowId) return;
    notificationWindowId = null;

    void (async () => {
      const remaining = await buildRequestKeys(wallet);
      if (remaining.size > 0) {
        await wallet.approvals.rejectAll();
      }
    })().catch((error) => {
      console.error("[arx:bg]", "failed to reject pending approvals on window close", error);
    });
  };

  browser.windows.onRemoved.addListener(handleWindowRemoved);

  const unsubscribe = wallet.subscribe((event) => {
    if (event.type !== "approvalsChanged" && event.type !== "unlockRequestsChanged") return;
    void syncPendingRequests().catch((error) => {
      console.error("[arx:bg]", "failed to sync notification window", error);
    });
  });

  void syncPendingRequests().catch((error) => {
    console.error("[arx:bg]", "failed to initialize notification badge", error);
  });

  const focusIfOpen = async (): Promise<void> => {
    const existingId = notificationWindowId ?? (await findExistingNotificationWindow(notificationUrl));
    if (existingId === null) return;
    try {
      await browser.windows.update(existingId, { focused: true });
      notificationWindowId = existingId;
    } catch {
      notificationWindowId = null;
    }
  };

  return {
    focusIfOpen,
    stop() {
      unsubscribe();
      browser.windows.onRemoved.removeListener(handleWindowRemoved);
    },
  };
};
