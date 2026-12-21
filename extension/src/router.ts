import { createHashHistory, createRouter } from "@tanstack/react-router";
import { createElement } from "react";
import { AppErrorScreen } from "@/ui/layout/AppErrorScreen";
import { AppLoadingScreen } from "@/ui/layout/AppLoadingScreen";
import type { UiRouterContext } from "./routes/__root";
import { routeTree } from "./routeTree.gen";

export function createUiRouter(surface: UiRouterContext["surface"]) {
  return createRouter({
    routeTree,
    history: createHashHistory(),
    context: { surface },
    defaultPendingComponent: () => createElement(AppLoadingScreen, { surface }),
    defaultErrorComponent: () => createElement(AppErrorScreen, { surface }),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createUiRouter>;
  }
}
