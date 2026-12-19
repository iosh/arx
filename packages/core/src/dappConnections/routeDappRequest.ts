import { isApprovalDecisionError } from "../approvals/errors.js";
import type { ChainJsonRpc } from "../chainJsonRpc/ChainJsonRpc.js";
import { ChainJsonRpcResponseError, ChainJsonRpcUnavailableError } from "../chainJsonRpc/errors.js";
import { NetworkNotFoundError } from "../networks/errors.js";
import {
  RpcChainUnavailableError,
  RpcJsonRpcResponseError,
  RpcUnsupportedMethodError,
  RpcUserRejectedRequestError,
} from "./errors.js";

import type { DappNamespace, DappRequest } from "./requestTypes.js";

export const routeDappRequest = async ({
  namespaceRequests,
  chainJsonRpc,
  request,
}: Readonly<{
  namespaceRequests: Pick<DappNamespace, "namespaceMethods" | "nodeReadMethods">;
  chainJsonRpc: ChainJsonRpc;
  request: DappRequest;
}>): Promise<unknown> => {
  const namespaceMethod = namespaceRequests.namespaceMethods.get(request.method);
  if (!namespaceMethod && !namespaceRequests.nodeReadMethods.has(request.method)) {
    throw new RpcUnsupportedMethodError({
      message: `Method "${request.method}" is not supported.`,
    });
  }

  try {
    if (namespaceMethod) return await namespaceMethod(request);

    return await chainJsonRpc.request({
      chainRef: request.chainRef,
      method: request.method,
      ...(request.params === undefined ? {} : { params: request.params }),
    });
  } catch (error) {
    if (isApprovalDecisionError(error)) {
      throw new RpcUserRejectedRequestError({ message: error.message });
    }

    if (error instanceof ChainJsonRpcResponseError) {
      throw new RpcJsonRpcResponseError({
        rpcCode: error.rpcCode,
        message: error.message,
        data: error.rpcData,
      });
    }

    if (error instanceof ChainJsonRpcUnavailableError || error instanceof NetworkNotFoundError) {
      throw new RpcChainUnavailableError();
    }

    throw error;
  }
};
