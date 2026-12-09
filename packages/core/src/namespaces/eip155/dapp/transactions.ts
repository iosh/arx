import * as Hex from "ox/Hex";
import { z } from "zod";
import { AccountNotFoundError } from "../../../accounts/errors.js";
import { ChainJsonRpcHttpTransportError } from "../../../chainJsonRpc/JsonRpcHttpTransport.js";
import type { DappConnections } from "../../../dappConnections/DappConnections.js";
import { defineDappMethod, invalidDappParams } from "../../../dappConnections/defineDappMethod.js";
import {
  RpcInvalidParamsError,
  RpcJsonRpcResponseError,
  RpcOutcomeUnknownError,
  RpcUnauthorizedError,
} from "../../../dappConnections/errors.js";
import type { DappRequestMethod } from "../../../dappConnections/requestTypes.js";
import type { DappAuthorization } from "../../../permissions/createDappAuthorization.js";
import type { PreparedTransaction } from "../../../transactions/preparedTransaction.js";
import type { Transactions } from "../../../transactions/Transactions.js";
import type { TransactionSubmission } from "../../../transactions/types.js";
import type { BroadcastEip155RawTransaction } from "../broadcastRawTransaction.js";
import { chainIdFromChainRef } from "../chainId.js";
import { EIP155_NAMESPACE } from "../constants.js";
import {
  Eip155FeeModelUnsupportedError,
  Eip155PriorityFeeExceedsMaxFeeError,
  Eip155TransactionInvalidError,
  Eip155TransactionSigningUnavailableError,
} from "../transactions/errors.js";
import { type AuthorizedAccountDependencies, getAuthorizedAccount } from "./authorizedAccount.js";
import { decodeSendTransactionParams } from "./transactionParams.js";

type CreateEip155DappTransactionHandlersOptions = AuthorizedAccountDependencies &
  Readonly<{
    dappConnections: Pick<DappConnections, "requireOpenConnection">;
    requestApproval: DappAuthorization["requestApproval"];
    transactions: Pick<Transactions, "prepare" | "submit">;
  }>;

export const createEip155DappTransactionHandlers = (
  options: CreateEip155DappTransactionHandlersOptions,
): Readonly<{ sendTransaction: DappRequestMethod }> => ({
  sendTransaction: defineDappMethod({
    decode: decodeSendTransactionParams,
    execute: async ({ origin, chainRef, params }) => {
      if (params.requestedChainId !== undefined && params.requestedChainId !== chainIdFromChainRef(chainRef)) {
        throw invalidDappParams("eth_sendTransaction", "chainId must match the active chain.");
      }

      const authorization = {
        origin,
        chainRef,
        address: params.from,
      };
      const account = getAuthorizedAccount(options, authorization);
      const connectionSignal = options.dappConnections.requireOpenConnection({ origin, namespace: EIP155_NAMESPACE });

      let prepared: PreparedTransaction;
      try {
        prepared = await options.transactions.prepare({
          namespace: EIP155_NAMESPACE,
          chainRef,
          accountId: account.accountId,
          initiator: { type: "dapp", origin },
          transaction: params.transaction,
        });
      } catch (error) {
        if (error instanceof AccountNotFoundError) throw new RpcUnauthorizedError();
        if (
          error instanceof Eip155FeeModelUnsupportedError ||
          error instanceof Eip155PriorityFeeExceedsMaxFeeError ||
          error instanceof Eip155TransactionInvalidError
        ) {
          throw new RpcInvalidParamsError({ message: error.message });
        }
        throw error;
      }

      connectionSignal.throwIfAborted();
      getAuthorizedAccount(options, authorization);
      await options.requestApproval({
        type: "sendTransaction",
        namespace: EIP155_NAMESPACE,
        origin,
        accountId: prepared.accountId,
        request: prepared,
      });

      getAuthorizedAccount(options, authorization);
      let submission: TransactionSubmission;
      try {
        submission = await options.transactions.submit(prepared);
      } catch (error) {
        if (error instanceof AccountNotFoundError || error instanceof Eip155TransactionSigningUnavailableError) {
          throw new RpcUnauthorizedError();
        }
        throw error;
      }

      switch (submission.status) {
        case "accepted":
          return submission.transactionHash;
        case "rejected":
          throw new RpcJsonRpcResponseError({
            rpcCode: submission.failure.code,
            message: submission.failure.message,
            data: submission.failure.data,
          });
        case "unknown":
          throw new RpcOutcomeUnknownError({ message: "Transaction broadcast outcome is unknown." });
      }
    },
  }),
});

const sendRawTransactionParams = z.tuple([
  z
    .string()
    .toLowerCase()
    .refine(
      (value) => value !== "0x" && Hex.validate(value, { strict: true, even: true }),
      "Expected non-empty hexadecimal transaction bytes with a 0x prefix.",
    )
    .transform((value) => value as Hex.Hex),
]);

export const createEip155SendRawTransactionMethod = (
  broadcastRawTransaction: BroadcastEip155RawTransaction,
): DappRequestMethod =>
  defineDappMethod({
    decode: (params) => sendRawTransactionParams.parse(params)[0],
    execute: async ({ chainRef, params: rawTransaction }) => {
      try {
        return await broadcastRawTransaction({ chainRef, rawTransaction });
      } catch (error) {
        if (error instanceof ChainJsonRpcHttpTransportError) {
          throw new RpcOutcomeUnknownError({ message: "Transaction broadcast outcome is unknown." });
        }
        throw error;
      }
    },
  });
