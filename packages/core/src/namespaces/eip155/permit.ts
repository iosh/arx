import { z } from "zod";
import { formatEip155DisplayAddress, parseAddress } from "./address.js";
import type { Eip155ChainRef } from "./chainId.js";
import type { Eip155TypedData, Eip155TypedDataField } from "./signingRequest.js";

// Unlimited allowance thresholds: >= 2^255 for uint256 (ERC-2612), >= 2^159 for uint160 (Permit2).
const UINT256_UNLIMITED_THRESHOLD = 1n << 255n;
const UINT160_UNLIMITED_THRESHOLD = 1n << 159n;
// Unix timestamps beyond year 9999 are treated as non-expiring.
const MAX_EXPIRATION_TIMESTAMP_SECONDS = 253_402_300_799n;

export type Eip155PermitAllowance = Readonly<{
  tokenAddress: string;
  displayTokenAddress: string;
  /** Raw integer base units as a decimal string. */
  amount: string;
  isUnlimited: boolean;
}>;

export type Eip155Permit = Readonly<{
  standard: "erc2612" | "permit2";
  chainRef?: Eip155ChainRef;
  spenderAddress: string;
  displaySpender: string;
  /** Earliest expiration unix timestamp in seconds, or null when non-expiring. */
  expiresAtSeconds: number | null;
  allowances: readonly [Eip155PermitAllowance, ...Eip155PermitAllowance[]];
}>;

const UNSIGNED_INTEGER_PATTERN = /^(?:[0-9]+|0x[0-9a-f]+)$/i;

const ERC2612_FIELDS: Readonly<Record<string, string>> = {
  owner: "address",
  spender: "address",
  value: "uint256",
  nonce: "uint256",
  deadline: "uint256",
};

const PERMIT2_DETAILS_FIELDS: Readonly<Record<string, string>> = {
  token: "address",
  amount: "uint160",
  expiration: "uint48",
  nonce: "uint48",
};

const PERMIT2_SINGLE_FIELDS: Readonly<Record<string, string>> = {
  details: "PermitDetails",
  spender: "address",
  sigDeadline: "uint256",
};

const PERMIT2_BATCH_FIELDS: Readonly<Record<string, string>> = {
  details: "PermitDetails[]",
  spender: "address",
  sigDeadline: "uint256",
};

const addressSchema = z.string().transform((value, ctx) => {
  const canonical = parseAddress(value);
  if (canonical === null) {
    ctx.addIssue({ code: "custom", message: "Invalid EIP-155 address" });
    return z.NEVER;
  }
  return { canonical, display: formatEip155DisplayAddress(canonical) };
});

const uintSchema = z
  .union([z.int().nonnegative(), z.string().regex(UNSIGNED_INTEGER_PATTERN)])
  .transform((value) => BigInt(value));

const erc2612MessageSchema = z.strictObject({
  owner: addressSchema,
  spender: addressSchema,
  value: uintSchema,
  nonce: uintSchema,
  deadline: uintSchema,
});

const permit2DetailsSchema = z.strictObject({
  token: addressSchema,
  amount: uintSchema,
  expiration: uintSchema,
  nonce: uintSchema,
});

const permit2SingleMessageSchema = z.strictObject({
  spender: addressSchema,
  sigDeadline: uintSchema,
  details: permit2DetailsSchema,
});

const permit2BatchMessageSchema = z.strictObject({
  spender: addressSchema,
  sigDeadline: uintSchema,
  details: z.array(permit2DetailsSchema).min(1),
});

const hasExactStructFields = (
  fields: readonly Eip155TypedDataField[] | undefined,
  expected: Readonly<Record<string, string>>,
): boolean => {
  const expectedNames = Object.keys(expected);
  if (!fields || fields.length !== expectedNames.length) return false;

  const seen = new Set<string>();
  for (const field of fields) {
    if (seen.has(field.name) || !Object.hasOwn(expected, field.name)) return false;
    if (field.type !== expected[field.name]) return false;
    seen.add(field.name);
  }
  return seen.size === expectedNames.length;
};

const parseExpirationSeconds = (seconds: bigint): number | null => {
  if (seconds === 0n || seconds > MAX_EXPIRATION_TIMESTAMP_SECONDS) return null;
  return Number(seconds);
};

const parsePermit2 = (typedData: Eip155TypedData, chainRef?: Eip155ChainRef): Eip155Permit | null => {
  const isBatch = typedData.primaryType === "PermitBatch";
  const expectedFields = isBatch ? PERMIT2_BATCH_FIELDS : PERMIT2_SINGLE_FIELDS;
  if (
    !hasExactStructFields(typedData.types[typedData.primaryType], expectedFields) ||
    !hasExactStructFields(typedData.types.PermitDetails, PERMIT2_DETAILS_FIELDS)
  ) {
    return null;
  }

  const parsed = isBatch
    ? permit2BatchMessageSchema.safeParse(typedData.message)
    : permit2SingleMessageSchema.safeParse(typedData.message);
  if (!parsed.success) return null;

  const { spender, sigDeadline } = parsed.data;
  const detailsList = Array.isArray(parsed.data.details) ? parsed.data.details : [parsed.data.details];
  const [first, ...rest] = detailsList.map(
    (entry): Eip155PermitAllowance => ({
      tokenAddress: entry.token.canonical,
      displayTokenAddress: entry.token.display,
      amount: entry.amount.toString(),
      isUnlimited: entry.amount >= UINT160_UNLIMITED_THRESHOLD,
    }),
  );
  if (!first) return null;

  const expirations = [...detailsList.map((entry) => entry.expiration), sigDeadline]
    .map(parseExpirationSeconds)
    .filter((value): value is number => value !== null);

  return {
    standard: "permit2",
    ...(chainRef !== undefined ? { chainRef } : {}),
    spenderAddress: spender.canonical,
    displaySpender: spender.display,
    expiresAtSeconds: expirations.length > 0 ? Math.min(...expirations) : null,
    allowances: [first, ...rest],
  };
};

/** Recognizes strict ERC-2612 Permit and Uniswap Permit2 (PermitSingle / PermitBatch) typed data. */
export const parseEip155Permit = (
  typedData: Eip155TypedData,
  options: Readonly<{ signerAddress: string; verifyingContract: string; chainRef?: Eip155ChainRef }>,
): Eip155Permit | null => {
  const { signerAddress, verifyingContract, chainRef } = options;

  if (typedData.primaryType === "Permit") {
    if (!hasExactStructFields(typedData.types.Permit, ERC2612_FIELDS)) return null;

    const parsed = erc2612MessageSchema.safeParse(typedData.message);
    if (!parsed.success) return null;

    const { owner, spender, value, deadline } = parsed.data;
    if (owner.canonical !== signerAddress.toLowerCase()) return null;

    return {
      standard: "erc2612",
      ...(chainRef !== undefined ? { chainRef } : {}),
      spenderAddress: spender.canonical,
      displaySpender: spender.display,
      expiresAtSeconds: parseExpirationSeconds(deadline),
      allowances: [
        {
          tokenAddress: verifyingContract,
          displayTokenAddress: formatEip155DisplayAddress(verifyingContract),
          amount: value.toString(),
          isUnlimited: value >= UINT256_UNLIMITED_THRESHOLD,
        },
      ],
    };
  }

  if (typedData.primaryType === "PermitSingle" || typedData.primaryType === "PermitBatch") {
    return parsePermit2(typedData, chainRef);
  }

  return null;
};
