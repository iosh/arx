import type { AccessList } from "ox/AccessList";
import type { Address } from "ox/Address";
import * as Hex from "ox/Hex";
import { toRpcType } from "ox/Transaction";
import type { Rpc as RpcTransactionReceipt } from "ox/TransactionReceipt";
import type { ChainJsonRpc } from "../../chainJsonRpc/ChainJsonRpc.js";
import type { JsonObject, JsonValue } from "../../errors.js";
import type { ChainRef } from "../../networks/chainRef.js";

export type Eip155Rpc = Readonly<{
  getBlockNumber(chainRef: ChainRef): Promise<bigint>;
  getBalance(input: AccountRead): Promise<bigint>;
  getCode(input: AccountRead): Promise<Hex.Hex>;
  getTransactionCount(input: AccountRead): Promise<bigint>;

  getBlockBaseFee(input: { chainRef: ChainRef; block?: Eip155BlockTag }): Promise<bigint | undefined>;
  getGasPrice(chainRef: ChainRef): Promise<bigint>;
  getMaxPriorityFeePerGas(chainRef: ChainRef): Promise<bigint>;
  getFeeHistory(input: {
    chainRef: ChainRef;
    blockCount: number;
    newestBlock?: Eip155BlockTag;
    rewardPercentiles: readonly number[];
  }): Promise<Eip155FeeHistory | undefined>;

  estimateGas(input: CallInput): Promise<bigint>;
  call(input: CallInput): Promise<Hex.Hex>;

  getTransactionReceipt(input: TransactionLookup): Promise<Eip155TransactionReceipt | undefined>;
  getTransactionByHash(input: TransactionLookup): Promise<object | undefined>;
}>;

export const createEip155Rpc = ({ chainJsonRpc }: { chainJsonRpc: ChainJsonRpc }): Eip155Rpc => {
  function request<T = unknown>(chainRef: ChainRef, method: string, params?: readonly JsonValue[]): Promise<T> {
    return chainJsonRpc.request<T>({ chainRef, method, ...(params === undefined ? {} : { params }) });
  }

  return {
    async getBlockNumber(chainRef) {
      return BigInt(await request<Hex.Hex>(chainRef, "eth_blockNumber"));
    },

    async getBalance({ chainRef, address, block }) {
      return BigInt(await request<Hex.Hex>(chainRef, "eth_getBalance", [address, formatBlockTag(block)]));
    },

    getCode({ chainRef, address, block }) {
      return request<Hex.Hex>(chainRef, "eth_getCode", [address, formatBlockTag(block)]);
    },

    async getTransactionCount({ chainRef, address, block }) {
      return BigInt(await request<Hex.Hex>(chainRef, "eth_getTransactionCount", [address, formatBlockTag(block)]));
    },

    async getBlockBaseFee({ chainRef, block }) {
      const blockTag = formatBlockTag(block);
      const raw = await request<{ baseFeePerGas?: Hex.Hex | null } | null>(chainRef, "eth_getBlockByNumber", [
        blockTag,
        false,
      ]);

      if (raw === null) throw new Error(`Block ${blockTag} is unavailable on ${chainRef}.`);
      return optionalBigInt(raw.baseFeePerGas);
    },

    async getGasPrice(chainRef) {
      return BigInt(await request<Hex.Hex>(chainRef, "eth_gasPrice"));
    },

    async getMaxPriorityFeePerGas(chainRef) {
      return BigInt(await request<Hex.Hex>(chainRef, "eth_maxPriorityFeePerGas"));
    },

    async getFeeHistory({ chainRef, blockCount, newestBlock, rewardPercentiles }) {
      const raw = await request<RpcFeeHistory | null>(chainRef, "eth_feeHistory", [
        Hex.fromNumber(blockCount),
        formatBlockTag(newestBlock),
        rewardPercentiles,
      ]);
      if (raw == null) return;

      return {
        baseFeePerGas: raw.baseFeePerGas?.map(BigInt),
        reward: raw.reward?.map((row) => row.map(BigInt)),
      };
    },

    async estimateGas({ chainRef, transaction, block }) {
      const encoded = encodeCall(transaction);
      const params = block === undefined ? [encoded] : [encoded, formatBlockTag(block)];

      return BigInt(await request<Hex.Hex>(chainRef, "eth_estimateGas", params));
    },

    async call({ chainRef, transaction, block }) {
      const result = await request(chainRef, "eth_call", [encodeCall(transaction), formatBlockTag(block)]);

      Hex.assert(result, { strict: true, even: true });
      return result;
    },

    async getTransactionReceipt({ chainRef, hash }) {
      const raw = await request<RpcReceipt | null>(chainRef, "eth_getTransactionReceipt", [hash]);
      if (raw == null) return;

      return {
        blockHash: raw.blockHash,
        blockNumber: BigInt(raw.blockNumber),
        transactionIndex: BigInt(raw.transactionIndex),
        gasUsed: BigInt(raw.gasUsed),
        status: raw.status === "0x1" ? "success" : raw.status === "0x0" ? "reverted" : undefined,
        effectiveGasPrice: optionalBigInt(raw.effectiveGasPrice),
        contractAddress: raw.contractAddress ?? undefined,
        l1Fee: optionalBigInt(raw.l1Fee),
        operatorFee: optionalBigInt(raw.operatorFee),
        gasFee: optionalBigInt(raw.gasFee),
      };
    },

    async getTransactionByHash({ chainRef, hash }) {
      return (await request<object | null>(chainRef, "eth_getTransactionByHash", [hash])) ?? undefined;
    },
  };
};

type Eip155BlockTag = "latest" | "pending" | bigint;
type AccountRead = { chainRef: ChainRef; address: Address; block?: Eip155BlockTag | undefined };
type TransactionLookup = { chainRef: ChainRef; hash: Hex.Hex };

function formatBlockTag(block: Eip155BlockTag = "latest"): Hex.Hex | "latest" | "pending" {
  return typeof block === "bigint" ? Hex.fromNumber(block) : block;
}

function optionalBigInt(value: Hex.Hex | null | undefined): bigint | undefined {
  return value == null ? undefined : BigInt(value);
}

type Eip155Call = {
  from?: Address | undefined;
  to?: Address | null | undefined;
  data?: Hex.Hex | undefined;
  accessList?: AccessList | undefined;
  gas?: bigint | undefined;
  gasPrice?: bigint | undefined;
  maxFeePerGas?: bigint | undefined;
  maxPriorityFeePerGas?: bigint | undefined;
  nonce?: bigint | undefined;
  type?: "legacy" | "eip2930" | "eip1559" | undefined;
  value?: bigint | undefined;
};

type CallInput = { chainRef: ChainRef; transaction: Eip155Call; block?: Eip155BlockTag | undefined };

function encodeCall(transaction: Eip155Call): JsonObject {
  const { from, to, data, accessList, gas, gasPrice, maxFeePerGas, maxPriorityFeePerGas, nonce, type, value } =
    transaction;
  const encoded: Record<string, JsonValue> = {};

  if (from !== undefined) encoded.from = from;
  if (to != null) encoded.to = to;
  if (data !== undefined) encoded.data = data;
  if (accessList !== undefined) encoded.accessList = accessList;

  if (gas !== undefined) encoded.gas = Hex.fromNumber(gas);
  if (gasPrice !== undefined) encoded.gasPrice = Hex.fromNumber(gasPrice);
  if (maxFeePerGas !== undefined) encoded.maxFeePerGas = Hex.fromNumber(maxFeePerGas);
  if (maxPriorityFeePerGas !== undefined) encoded.maxPriorityFeePerGas = Hex.fromNumber(maxPriorityFeePerGas);
  if (nonce !== undefined) encoded.nonce = Hex.fromNumber(nonce);
  if (type !== undefined && type !== "legacy") encoded.type = toRpcType[type];
  if (value !== undefined) encoded.value = Hex.fromNumber(value);

  return encoded;
}

type Eip155FeeHistory = Readonly<{
  baseFeePerGas?: readonly bigint[] | undefined;
  reward?: readonly (readonly bigint[])[] | undefined;
}>;

type RpcFeeHistory = {
  baseFeePerGas?: readonly Hex.Hex[] | null;
  reward?: readonly (readonly Hex.Hex[])[] | null;
};

export type Eip155TransactionReceipt = Readonly<{
  blockHash: Hex.Hex;
  blockNumber: bigint;
  transactionIndex: bigint;
  gasUsed: bigint;
  status?: "success" | "reverted" | undefined;
  effectiveGasPrice?: bigint | undefined;
  contractAddress?: Address | undefined;
  l1Fee?: bigint | undefined;
  operatorFee?: bigint | undefined;
  gasFee?: bigint | undefined;
}>;

type RpcReceipt = Pick<
  RpcTransactionReceipt,
  "blockHash" | "blockNumber" | "transactionIndex" | "gasUsed" | "contractAddress"
> & {
  status?: RpcTransactionReceipt["status"];
  effectiveGasPrice?: Hex.Hex | null;
  l1Fee?: Hex.Hex | null;
  operatorFee?: Hex.Hex | null;
  gasFee?: Hex.Hex | null;
};
