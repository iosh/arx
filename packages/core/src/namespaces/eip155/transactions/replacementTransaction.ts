import { fromNumber, type Hex } from "ox/Hex";
import { formatNativeAssetId } from "../../../assets/assetId.js";
import type { PreparedReplacementPayload, ReplacementCapabilities } from "../../../transactions/namespaceAdapter.js";
import type {
  Transaction,
  TransactionReplacementState,
  TransactionReplacementType,
} from "../../../transactions/types.js";
import { EIP155_NAMESPACE } from "../constants.js";
import type { Eip155Rpc } from "../rpc.js";
import { createEip155FeeEstimator, type Eip155FeeMarket, type Eip155FeeRate, readEip155FeeMarket } from "./fees.js";
import type * as Eip155 from "./types.js";

export const replacementFee = (previous: Hex, estimate: Hex): Hex => {
  const previousFee = BigInt(previous);
  // Round the 10% increase up to a whole wei.
  const increase = (previousFee + 9n) / 10n;
  const minimumFee = previousFee + (increase > 0n ? increase : 1n);
  const estimatedFee = BigInt(estimate);
  return fromNumber(estimatedFee > minimumFee ? estimatedFee : minimumFee);
};

export const createEip155ReplacementRequest = (input: {
  target: Eip155.SignableTransaction;
  type: TransactionReplacementType;
}): Eip155.TransactionRequest => {
  const target = input.target;
  const cancelling = input.type === "cancel";
  const fields = cancelling
    ? { to: target.from, value: "0x0" as const, data: "0x" as const }
    : { to: target.to, value: target.value, data: target.data, gas: target.gas };

  return target.type === "legacy"
    ? { ...fields, type: "legacy" }
    : { ...fields, type: target.type, accessList: cancelling ? [] : target.accessList };
};

export const getEip155ReplacementCapabilities = (input: {
  target: Transaction;
  state: TransactionReplacementState;
  pending: readonly Transaction[];
}): ReplacementCapabilities => {
  const targetNonce = BigInt(input.target.transaction.nonce);
  const sender = input.target.transaction.from.toLowerCase();
  const earlierNonces = new Set<bigint>();

  for (const candidate of input.pending) {
    if (candidate.chainRef !== input.target.chainRef) continue;
    if (candidate.transaction.from.toLowerCase() !== sender) continue;
    const candidateNonce = BigInt(candidate.transaction.nonce);
    if (candidateNonce < targetNonce) earlierNonces.add(candidateNonce);
  }

  const pendingAheadCount = earlierNonces.size;
  return {
    pendingAheadCount,
    canSpeedUp: pendingAheadCount === 0,
    canCancel: input.state !== "cancelling",
  };
};

export const prepareEip155Replacement = async (input: {
  eip155Rpc: Eip155Rpc;
  target: Transaction;
  type: TransactionReplacementType;
  pendingGroup: readonly Transaction[];
}): Promise<PreparedReplacementPayload> => {
  const { eip155Rpc, target, type, pendingGroup } = input;
  const { chainRef } = target;
  const from = target.transaction.from;

  const [market, balance] = await Promise.all([
    readEip155FeeMarket({ chainRef, eip155Rpc }),
    eip155Rpc.getBalance({ chainRef, address: from }),
  ]);

  const transaction = await buildReplacementTransaction({ eip155Rpc, target, type, pendingGroup, market });
  const gasLimit = BigInt(transaction.gas);
  const estimateFee = createEip155FeeEstimator({ chainRef, from, eip155Rpc });
  const fee = await estimateFee({
    transaction: {
      to: transaction.to ?? from,
      value: BigInt(transaction.value),
      data: transaction.data,
    },
    estimatedGasLimit: gasLimit,
    gasLimit,
    rate: toFeeRate(transaction, market),
  });

  const requiredNative = (type === "speed-up" ? BigInt(transaction.value) : 0n) + fee.feeReserve;
  if (balance < requiredNative) {
    return {
      status: "insufficient_balance",
      estimatedFee: fee.estimatedFee.toString(),
      feeReserve: fee.feeReserve.toString(),
      shortfall: {
        assetId: formatNativeAssetId(chainRef),
        available: balance.toString(),
        required: requiredNative.toString(),
        shortfall: (requiredNative - balance).toString(),
      },
    };
  }

  return {
    status: "ready",
    prepared: {
      namespace: EIP155_NAMESPACE,
      chainRef,
      accountId: target.accountId,
      transaction,
    },
    estimatedFee: fee.estimatedFee.toString(),
    feeReserve: fee.feeReserve.toString(),
  };
};

const maxHex = (a: Hex, b: Hex): Hex => (BigInt(a) >= BigInt(b) ? a : b);

const pickFastOption = (market: Eip155FeeMarket) =>
  market.options.find((option) => option.level === "fast") ??
  market.options.find((option) => option.level === market.recommendedLevel) ??
  market.options[0];

const highestGroupFees = (target: Eip155.SignableTransaction, group: readonly Transaction[]) => {
  const items = group.length > 0 ? group.map((item) => item.transaction) : [target];
  let gasPrice: Hex | undefined;
  let maxFeePerGas: Hex | undefined;
  let maxPriorityFeePerGas: Hex | undefined;

  for (const tx of items) {
    if (tx.type === "eip1559") {
      maxFeePerGas = maxFeePerGas ? maxHex(maxFeePerGas, tx.maxFeePerGas) : tx.maxFeePerGas;
      maxPriorityFeePerGas = maxPriorityFeePerGas
        ? maxHex(maxPriorityFeePerGas, tx.maxPriorityFeePerGas)
        : tx.maxPriorityFeePerGas;
    } else {
      gasPrice = gasPrice ? maxHex(gasPrice, tx.gasPrice) : tx.gasPrice;
    }
  }

  return { gasPrice, maxFeePerGas, maxPriorityFeePerGas };
};

const toFeeRate = (tx: Eip155.PreparedTransaction, market: Eip155FeeMarket): Eip155FeeRate =>
  tx.type === "eip1559"
    ? {
        feeMarket: "eip1559",
        baseFeePerGas: market.feeMarket === "eip1559" ? market.baseFeePerGas : BigInt(tx.maxFeePerGas),
        maxFeePerGas: BigInt(tx.maxFeePerGas),
        maxPriorityFeePerGas: BigInt(tx.maxPriorityFeePerGas),
      }
    : { feeMarket: "legacy", gasPrice: BigInt(tx.gasPrice) };

const buildReplacementTransaction = async (input: {
  eip155Rpc: Eip155Rpc;
  target: Transaction;
  type: TransactionReplacementType;
  pendingGroup: readonly Transaction[];
  market: Eip155FeeMarket;
}): Promise<Eip155.PreparedTransaction> => {
  const { eip155Rpc, target, type, pendingGroup, market } = input;
  const { chainRef } = target;
  const from = target.transaction.from;
  const request = createEip155ReplacementRequest({ target: target.transaction, type });
  const highest = highestGroupFees(target.transaction, pendingGroup);

  // Estimate cancellation gas without bumped fees or future nonce so low-balance / queued cancels still quote cleanly.
  const gas =
    request.gas ??
    fromNumber(
      await eip155Rpc.estimateGas({
        chainRef,
        transaction: {
          from,
          to: request.to ?? from,
          value: BigInt(request.value ?? "0x0"),
          data: request.data ?? "0x",
        },
      }),
    );

  const common = {
    from,
    to: request.to ?? null,
    value: request.value ?? ("0x0" as const),
    data: request.data ?? ("0x" as const),
    gas,
  };
  const fast = pickFastOption(market);

  if (request.type === "eip1559") {
    const marketMaxFee =
      fast && "maxFeePerGas" in fast
        ? fromNumber(fast.maxFeePerGas)
        : fromNumber(await eip155Rpc.getGasPrice(chainRef));
    const marketPriorityFee =
      fast && "maxPriorityFeePerGas" in fast
        ? fromNumber(fast.maxPriorityFeePerGas)
        : fromNumber(await eip155Rpc.getMaxPriorityFeePerGas(chainRef));

    const maxFeePerGas = replacementFee(highest.maxFeePerGas ?? highest.gasPrice ?? marketMaxFee, marketMaxFee);
    const maxPriorityFeePerGas = replacementFee(
      highest.maxPriorityFeePerGas ?? highest.gasPrice ?? marketPriorityFee,
      marketPriorityFee,
    );
    const normalizedMaxFee = BigInt(maxPriorityFeePerGas) > BigInt(maxFeePerGas) ? maxPriorityFeePerGas : maxFeePerGas;

    return {
      ...common,
      type: "eip1559",
      maxFeePerGas: normalizedMaxFee,
      maxPriorityFeePerGas,
      accessList: request.accessList ?? [],
    };
  }

  const marketGasPrice =
    fast && "gasPrice" in fast ? fromNumber(fast.gasPrice) : fromNumber(await eip155Rpc.getGasPrice(chainRef));
  const gasPrice = replacementFee(highest.gasPrice ?? highest.maxFeePerGas ?? marketGasPrice, marketGasPrice);

  return request.type === "eip2930"
    ? { ...common, type: "eip2930", gasPrice, accessList: request.accessList ?? [] }
    : { ...common, type: "legacy", gasPrice };
};
