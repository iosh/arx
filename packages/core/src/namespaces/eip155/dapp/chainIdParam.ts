import { isSupportedEip155ChainId, MAX_EIP155_CHAIN_ID } from "../chainId.js";
import { canonicalHexQuantity, hexQuantity } from "./hexQuantity.js";

const CHAIN_ID_OUT_OF_RANGE_MESSAGE = `Expected a positive chain ID no greater than ${MAX_EIP155_CHAIN_ID}.`;

export const chainIdParam = canonicalHexQuantity
  .transform((value) => BigInt(value))
  .refine(isSupportedEip155ChainId, CHAIN_ID_OUT_OF_RANGE_MESSAGE);

export const transactionChainIdParam = hexQuantity
  .transform((value) => BigInt(value))
  .refine(isSupportedEip155ChainId, CHAIN_ID_OUT_OF_RANGE_MESSAGE);
