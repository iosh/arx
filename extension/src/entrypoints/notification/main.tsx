import "@/ui/styles/styles.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { i18n } from "@/ui/language/i18n";
import { UiLanguageProvider } from "@/ui/language/UiLanguageProvider";
import { queryClient } from "@/ui/queryClient";
import { initTheme } from "@/ui/theme/theme";
import { connectWallet } from "@/ui/wallet/connection/connectWallet";
import { App } from "./App";

initTheme();

const container = document.getElementById("root");
if (!container) throw new Error("Notification root element is missing");

const walletConnectionPromise = connectWallet();

createRoot(container).render(
  <StrictMode>
    <UiLanguageProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <App connection={walletConnectionPromise} />
      </QueryClientProvider>
    </UiLanguageProvider>
  </StrictMode>,
);
