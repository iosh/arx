import "@/ui/styles/styles.css";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { i18n } from "@/ui/language/i18n";
import { UiLanguageProvider } from "@/ui/language/UiLanguageProvider";
import { queryClient } from "@/ui/queryClient";
import { queryPersistence } from "@/ui/queryPersistence";
import { initTheme } from "@/ui/theme/theme";
import { connectWallet } from "@/ui/wallet/connection/connectWallet";
import { App } from "./App";

initTheme();

const container = document.getElementById("root");
if (!container) throw new Error("Onboarding root element is missing");

const walletConnectionPromise = connectWallet();

createRoot(container).render(
  <StrictMode>
    <UiLanguageProvider i18n={i18n}>
      <PersistQueryClientProvider client={queryClient} persistOptions={queryPersistence}>
        <App connection={walletConnectionPromise} />
      </PersistQueryClientProvider>
    </UiLanguageProvider>
  </StrictMode>,
);
