import type { JsonRpcParams } from "../chainJsonRpc/types.js";
import type { Namespace } from "../namespaces/types.js";
import type { ChainRef } from "../networks/chainRef.js";

export type DappRequest = Readonly<{
  origin: string;
  chainRef: ChainRef;
  method: string;
  params?: JsonRpcParams;
}>;

export type DappRequestMethod = (input: DappRequest) => Promise<unknown>;

export type DappNamespace = Readonly<{
  namespaceMethods: ReadonlyMap<string, DappRequestMethod>;
  nodeReadMethods: ReadonlySet<string>;
}>;

export type DappNamespaces = Readonly<Record<Namespace, DappNamespace>>;
