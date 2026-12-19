import * as AbiFunction from "ox/AbiFunction";
import type { Address } from "ox/Address";
import * as Hex from "ox/Hex";
import { formatEip155DisplayAddress, parseAddress } from "./address.js";
import { erc20Approve, erc20Transfer, nftSetApprovalForAll } from "./erc20.js";
import type * as Eip155 from "./transactions/types.js";

export const UINT256_MAX = (1n << 256n) - 1n;
// Allowances >= 2^255 are conventionally treated as unlimited.
export const UINT256_UNLIMITED_THRESHOLD = 1n << 255n;

const ERC20_TRANSFER_SELECTOR = AbiFunction.getSelector(erc20Transfer);
const ERC20_APPROVE_SELECTOR = AbiFunction.getSelector(erc20Approve);
const NFT_SET_APPROVAL_FOR_ALL_SELECTOR = AbiFunction.getSelector(nftSetApprovalForAll);

export type Eip155TransactionIntent =
  | Readonly<{
      type: "nativeTransfer";
      to: Address;
      displayTo: string;
      /** Unsigned decimal base-unit integer. */
      value: string;
    }>
  | Readonly<{
      type: "erc20Transfer";
      tokenAddress: Address;
      displayTokenAddress: string;
      to: Address;
      displayTo: string;
      /** Unsigned decimal base-unit integer. */
      amount: string;
    }>
  | Readonly<{
      type: "erc20Approve";
      tokenAddress: Address;
      displayTokenAddress: string;
      spender: Address;
      displaySpender: string;
      /** Unsigned decimal base-unit integer. */
      amount: string;
      isUnlimited: boolean;
    }>
  | Readonly<{
      type: "nftSetApprovalForAll";
      collectionAddress: Address;
      displayCollectionAddress: string;
      operator: Address;
      displayOperator: string;
      approved: boolean;
    }>
  | Readonly<{
      type: "contractDeployment";
      /** Unsigned decimal base-unit integer. */
      value: string;
      data: Hex.Hex;
    }>
  | Readonly<{
      type: "contractCall";
      to: Address;
      displayTo: string;
      /** Unsigned decimal base-unit integer. */
      value: string;
      data: Hex.Hex;
      selector: Hex.Hex | null;
    }>;

type TransactionIntentInput = Readonly<{
  to?: Address | null | undefined;
  value?: Hex.Hex | undefined;
  data?: Hex.Hex | undefined;
}>;

/** Classifies an EIP-155 transaction into its domain-level intent for approval and activity display. */
export const parseEip155TransactionIntent = (
  transaction: Pick<Eip155.TransactionRequest, "to" | "value" | "data"> | TransactionIntentInput,
): Eip155TransactionIntent => {
  const value = BigInt(transaction.value ?? "0x0");
  const valueDecimal = value.toString();
  const data = (transaction.data ?? "0x").toLowerCase() as Hex.Hex;
  const to = transaction.to ?? null;

  if (to === null) {
    return {
      type: "contractDeployment",
      value: valueDecimal,
      data,
    };
  }

  const displayTo = formatEip155DisplayAddress(to);
  if (data === "0x") {
    return {
      type: "nativeTransfer",
      to,
      displayTo,
      value: valueDecimal,
    };
  }

  const selector = Hex.size(data) >= 4 ? Hex.slice(data, 0, 4) : null;

  if (value === 0n && selector === ERC20_TRANSFER_SELECTOR) {
    try {
      const [rawRecipient, amount] = AbiFunction.decodeData(erc20Transfer, data);
      const recipient = parseAddress(rawRecipient);
      if (recipient !== null) {
        return {
          type: "erc20Transfer",
          tokenAddress: to,
          displayTokenAddress: displayTo,
          to: recipient,
          displayTo: formatEip155DisplayAddress(recipient),
          amount: amount.toString(),
        };
      }
    } catch {
      // Malformed calldata falls through to generic contract call.
    }
  }

  if (value === 0n && selector === ERC20_APPROVE_SELECTOR) {
    try {
      const [rawSpender, amount] = AbiFunction.decodeData(erc20Approve, data);
      const spender = parseAddress(rawSpender);
      if (spender !== null) {
        return {
          type: "erc20Approve",
          tokenAddress: to,
          displayTokenAddress: displayTo,
          spender,
          displaySpender: formatEip155DisplayAddress(spender),
          amount: amount.toString(),
          isUnlimited: amount >= UINT256_UNLIMITED_THRESHOLD,
        };
      }
    } catch {
      // Malformed calldata falls through to generic contract call.
    }
  }

  if (value === 0n && selector === NFT_SET_APPROVAL_FOR_ALL_SELECTOR) {
    try {
      const [rawOperator, approved] = AbiFunction.decodeData(nftSetApprovalForAll, data);
      const operator = parseAddress(rawOperator);
      if (operator !== null) {
        return {
          type: "nftSetApprovalForAll",
          collectionAddress: to,
          displayCollectionAddress: displayTo,
          operator,
          displayOperator: formatEip155DisplayAddress(operator),
          approved,
        };
      }
    } catch {
      // Malformed calldata falls through to generic contract call.
    }
  }

  return {
    type: "contractCall",
    to,
    displayTo,
    value: valueDecimal,
    data,
    selector,
  };
};

/** Encodes ERC-20 `approve(spender, amount)` calldata from a canonical address and unsigned decimal base-unit integer. */
export const encodeErc20ApproveData = ({
  spender,
  amount,
}: Readonly<{
  spender: Address;
  amount: string;
}>): Hex.Hex => {
  const parsedAmount = BigInt(amount);
  if (parsedAmount < 0n || parsedAmount > UINT256_MAX) {
    throw new RangeError(`ERC-20 approve amount out of uint256 range: ${amount}`);
  }
  return AbiFunction.encodeData(erc20Approve, [spender, parsedAmount]);
};
