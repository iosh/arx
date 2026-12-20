import { createCoreRuntime } from "@arx/core/runtime";
import { isArxBaseError } from "@arx/core/wallet";
import { createDappTransportHost } from "@arx/provider/host";
import { createDexiePersistence } from "@arx/storage-dexie";
import { createWalletHost } from "@arx/wallet-api/host";
import browser from "webextension-polyfill";
import { defineBackground } from "wxt/utils/define-background";
import { clearSiteIcons, saveSiteIcon } from "@/platform/siteIcons";
import { startBackgroundHeartbeat } from "./backgroundHeartbeat";
import { handleBrowserConnection } from "./browserConnection";
import { startNotificationWindowController } from "./notificationWindow";

const DATABASE_NAME = "arx-extension";

const createBackgroundHosts = async () => {
  const persistence = createDexiePersistence({ databaseName: DATABASE_NAME });
  const runtime = await createCoreRuntime({ persistence });
  const notifications = startNotificationWindowController(runtime.wallet);

  const wallet: typeof runtime.wallet = {
    ...runtime.wallet,
    reset: async () => {
      await runtime.wallet.reset();
      await clearSiteIcons().catch((error) => {
        console.error("[arx:bg]", "failed to clear site icons after reset", error);
      });
    },
  };

  const dappConnections: typeof runtime.dappConnections = {
    ...runtime.dappConnections,
    request: async (input) => {
      try {
        return await runtime.dappConnections.request(input);
      } catch (error) {
        if (isArxBaseError(error) && error.code === "permission.request_pending") {
          void notifications.focusIfOpen();
        }
        throw error;
      }
    },
  };

  return {
    wallet: createWalletHost({ api: wallet }),
    dapp: createDappTransportHost({ dappConnections }),
  };
};

export default defineBackground(() => {
  const extensionUrl = browser.runtime.getURL("");
  const runtimeId = browser.runtime.id;
  const stopHeartbeat = startBackgroundHeartbeat();
  let hosts: ReturnType<typeof createBackgroundHosts> | undefined;
  const initialize = () => (hosts ??= createBackgroundHosts());

  browser.runtime.onStartup.addListener(() => {
    void initialize();
  });

  browser.runtime.onConnect.addListener((connection) => {
    void handleBrowserConnection({
      connection,
      hosts: initialize(),
      extensionUrl,
      runtimeId,
      onDappConnected: ({ origin, favIconUrl }) => {
        void saveSiteIcon(origin, favIconUrl);
      },
    }).catch((error) => {
      console.error("[arx:bg]", "failed to attach browser connection", error);
    });
  });

  void initialize().catch((error) => {
    stopHeartbeat();
    console.error("[arx:bg]", "failed to create background hosts", error);
  });
});
