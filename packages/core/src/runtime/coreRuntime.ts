import type { CorePersistence } from "../persistence/corePersistence.js";
import type { DappConnectionsApi } from "./DappConnectionsApi.js";
import type { WalletApi } from "./WalletApi.js";

export type CreateCoreRuntimeInput = Readonly<{
  persistence: CorePersistence;
}>;

export type CoreRuntime = Readonly<{
  wallet: WalletApi;
  dappConnections: DappConnectionsApi;
}>;
