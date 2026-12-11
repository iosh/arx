import type { Address } from "ox/Address";
import { TransactionReplacementUnavailableError } from "../../../transactions/errors.js";
import type { TransactionsNamespaceAdapter } from "../../../transactions/namespaceAdapter.js";
import type { TransactionsReader } from "../../../transactions/persistence.js";
import type { Transaction, TransactionReplacementType } from "../../../transactions/types.js";
import type { Eip155AccountSigning } from "../accountSigning.js";
import type { BroadcastEip155RawTransaction } from "../broadcastRawTransaction.js";
import { EIP155_NAMESPACE } from "../constants.js";
import type { Eip155Rpc } from "../rpc.js";
import { Eip155CancellationUnavailableError } from "./errors.js";
import { createEip155NonceCoordinator } from "./nonceCoordinator.js";
import { createEip155TransactionPreparer } from "./prepareTransaction.js";
import { createEip155ReplacementRequest } from "./replacementTransaction.js";
import { createEip155TransactionSubmitter } from "./submitTransaction.js";

export const createEip155TransactionsAdapter = (params: {
  eip155Rpc: Eip155Rpc;
  broadcastRawTransaction: BroadcastEip155RawTransaction;
  signing: Eip155AccountSigning;
  pendingTransactionsReader: Pick<TransactionsReader, "listPending">;
}): TransactionsNamespaceAdapter => {
  const { eip155Rpc } = params;
  const prepareTransaction = createEip155TransactionPreparer({ eip155Rpc });
  const submitTransaction = createEip155TransactionSubmitter({
    broadcastRawTransaction: params.broadcastRawTransaction,
    signing: params.signing,
  });
  const nonceCoordinator = createEip155NonceCoordinator({
    eip155Rpc,
    listPending: () => params.pendingTransactionsReader.listPending(),
  });

  const checkReplacementOnChain = async (target: Transaction, type: TransactionReplacementType) => {
    const { chainRef, transaction, transactionId } = target;
    const { from } = transaction;
    const targetNonce = BigInt(transaction.nonce);
    const isCancellation = type === "cancel";
    const block = isCancellation ? await eip155Rpc.getBlockNumber(chainRef) : undefined;
    const nextNonce = await eip155Rpc.getTransactionCount({ chainRef, address: from, block });

    if (nextNonce > targetNonce) {
      throw new TransactionReplacementUnavailableError({
        transactionId,
        status: target.state.status,
        reason: "nonce_consumed",
      });
    }
    if (!isCancellation) return;

    // An authorization at an earlier nonce can add code before a queued self-transfer executes.
    if (nextNonce < targetNonce) {
      throw new Eip155CancellationUnavailableError(chainRef, from, "earlier_nonce_pending");
    }

    const code = await eip155Rpc.getCode({ chainRef, address: from, block });
    if (code !== "0x") throw new Eip155CancellationUnavailableError(chainRef, from, "account_has_code");
  };

  return {
    namespace: EIP155_NAMESPACE,
    async prepare({ request, from }) {
      const transaction = await prepareTransaction({
        chainRef: request.chainRef,
        // Accounts supplies the canonical address for this namespace.
        from: from as Address,
        transaction: request.transaction,
      });

      return { ...request, transaction };
    },
    async prepareReplacement({ target, type }) {
      await checkReplacementOnChain(target, type);
      const request = createEip155ReplacementRequest({ target: target.transaction, type });
      const transaction = await prepareTransaction({
        chainRef: target.chainRef,
        from: target.transaction.from,
        transaction: request,
        replacement: target.transaction,
      });

      return {
        namespace: EIP155_NAMESPACE,
        chainRef: target.chainRef,
        accountId: target.accountId,
        transaction,
      };
    },
    async withSigningInput(prepared, use, replacement) {
      if (replacement) await checkReplacementOnChain(replacement.target, replacement.type);
      return nonceCoordinator.withTransactionNonce(
        {
          chainRef: prepared.chainRef,
          transaction: prepared.transaction,
          ...(replacement ? { replacementNonce: replacement.target.transaction.nonce } : {}),
        },
        (transaction) =>
          use({
            chainRef: prepared.chainRef,
            accountId: prepared.accountId,
            transaction,
          }),
      );
    },
    sign: submitTransaction.sign,
    broadcast: submitTransaction.broadcast,
    createSubmission: ({ transaction, broadcast, signed }) => {
      const { namespace, transactionId, state } = transaction;
      if (state.status === "confirmed" || (state.status === "failed" && state.failure.type === "execution")) {
        return { namespace, transactionId, status: "accepted", transactionHash: signed.hash };
      }
      return { namespace, transactionId, ...broadcast };
    },
  };
};
