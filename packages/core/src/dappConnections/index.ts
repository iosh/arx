export type { JsonRpcParams } from "../chainJsonRpc/types.js";
export type { ArxErrorDetails, JsonObject, JsonValue } from "../errors.js";
export { ArxBaseError, isArxBaseError } from "../errors.js";
export type { Namespace } from "../namespaces/types.js";
export type { ChainRef } from "../networks/chainRef.js";
export { PermissionRequestPendingError } from "../permissions/errors.js";
export type { DappScope } from "../permissions/scope.js";
export type { DappConnectionScopeInput, DappConnectionsApi } from "../runtime/DappConnectionsApi.js";
export type { DappConnectionState, DappConnectionStateChanged } from "./DappConnections.js";
export {
  RpcChainUnavailableError,
  type RpcErrorInput,
  RpcInvalidParamsError,
  RpcJsonRpcResponseError,
  RpcMethodNotFoundError,
  RpcOutcomeUnknownError,
  RpcUnauthorizedError,
  RpcUnrecognizedChainError,
  RpcUnsupportedMethodError,
  RpcUserRejectedRequestError,
} from "./errors.js";
