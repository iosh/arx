import type { ChainRef } from "@arx/core/wallet";
import { create } from "zustand";

export type HomeTab = "assets" | "activity";

type HomeViewState = {
  chainRef: ChainRef | null;
  tab: HomeTab;
  setChainRef(chainRef: ChainRef | null): void;
  setTab(tab: HomeTab): void;
  clearNetwork(chainRef: ChainRef): void;
  reset(): void;
};

export const useHomeView = create<HomeViewState>((set) => ({
  chainRef: null,
  tab: "assets",
  setChainRef: (chainRef) => set({ chainRef }),
  setTab: (tab) => set({ tab }),
  clearNetwork: (chainRef) => set((state) => (state.chainRef === chainRef ? { chainRef: null } : state)),
  reset: () => set({ chainRef: null, tab: "assets" }),
}));
