import type { Address } from "ox/Address";
import * as Hex from "ox/Hex";
import { z } from "zod";
import { AccountNotFoundError } from "../../../accounts/errors.js";
import { ChainJsonRpcHttpTransportError } from "../../../chainJsonRpc/JsonRpcHttpTransport.js";
import { defineDappMethod, invalidDappParams } from "../../../dappConnections/defineDappMethod.js";
import {
  RpcJsonRpcResponseError,
  RpcOutcomeUnknownError,
  RpcUnauthorizedError,
} from "../../../dappConnections/errors.js";
import type { DappRequestMethod } from "../../../dappConnections/requestTypes.js";
import type { DappAuthorization } from "../../../permissions/createDappAuthorization.js";
import type { Transactions } from "../../../transactions/Transactions.js";
import type { TransactionSubmission } from "../../../transactions/types.js";
import { accountIdFromAddress } from "../accounts.js";
import type { BroadcastEip155RawTransaction } from "../broadcastRawTransaction.js";
import { chainIdFromChainRef } from "../chainId.js";
import { EIP155_NAMESPACE } from "../constants.js";
import { Eip155TransactionSigningUnavailableError } from "../transactions/errors.js";
import { type AuthorizedAccountDependencies, getAuthorizedAccount } from "./authorizedAccount.js";
import { decodeSendTransactionParams } from "./transactionParams.js";

type CreateEip155DappTransactionHandlersOptions = AuthorizedAccountDependencies &
  Readonly<{
    requestApproval: DappAuthorization["requestApproval"];
    transactions: Pick<Transactions, "submit">;
  }>;

export const createEip155DappTransactionHandlers = ({
  accounts,
  permissions,
  requestApproval,
  transactions,
}: CreateEip155DappTransactionHandlersOptions): Readonly<{ sendTransaction: DappRequestMethod }> => ({
  sendTransaction: defineDappMethod({
    decode: decodeSendTransactionParams,
    execute: async ({ origin, chainRef, params }) => {
      if (params.requestedChainId !== undefined && params.requestedChainId !== chainIdFromChainRef(chainRef)) {
        throw invalidDappParams("eth_sendTransaction", "chainId must match the active chain.");
      }

      const authorization = { origin, chainRef, address: params.from };
      const account = getAuthorizedAccount({ accounts, permissions }, authorization);

      const { to, data } = params.transaction;
      if (to && data && data !== "0x" && accounts.getAccount(accountIdFromAddress(to)) !== null) {
        throw invalidDappParams(
          "eth_sendTransaction",
          "External transactions to internal accounts cannot include data.",
        );
      }

      const preparedTransaction = await requestApproval({
        type: "sendTransaction",
        namespace: EIP155_NAMESPACE,
        origin,
        accountId: account.accountId,
        request: {
          chainRef,
          from: account.canonicalAddress as Address,
          transaction: params.transaction,
        },
      });

      getAuthorizedAccount({ accounts, permissions }, authorization);

      let submission: TransactionSubmission;
      try {
        submission = await transactions.submit({
          namespace: EIP155_NAMESPACE,
          chainRef,
          accountId: account.accountId,
          initiator: { type: "dapp", origin },
          transaction: preparedTransaction,
        });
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
