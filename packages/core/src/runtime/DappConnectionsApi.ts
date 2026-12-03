import type { JsonRpcParams } from "../chainJsonRpc/types.js";
import type { DappConnectionState, DappConnectionStateChanged } from "../dappConnections/DappConnections.js";

export type DappConnectionScopeInput = Readonly<{
  /** Supplied by the host's verified sender context. */
  origin: string;
  namespace: string;
}>;

export type DappConnectionsApi = Readonly<{
  /** Opens or reuses the namespace's connection state without granting account access. */
  openConnection(scope: DappConnectionScopeInput): DappConnectionState;
  closeConnection(scope: DappConnectionScopeInput): void;
  request(
    input: Readonly<{ scope: DappConnectionScopeInput; method: string; params?: JsonRpcParams }>,
  ): Promise<unknown>;
  /** Publishes complete visible state only after a real change; no secret material is included. */
  subscribeStateChanged(listener: (change: DappConnectionStateChanged) => void): () => void;
}>;
