import { defineContentScript } from "wxt/utils/define-content-script";
import { installProviderBridge } from "./providerBridge";

export default defineContentScript({
  matches: ["http://*/*", "https://*/*"],
  runAt: "document_start",
  main() {
    installProviderBridge();
  },
});
