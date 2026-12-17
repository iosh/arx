import { z } from "zod";
import { formatEip155DisplayAddress, parseAddress } from "./address.js";
import type { Eip155ChainRef } from "./chainId.js";
import type { Eip155TypedData } from "./signingRequest.js";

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

const addressSchema = z.string().transform((value, ctx) => {
  const canonical = parseAddress(value);
  if (canonical === null) {
    ctx.addIssue({ code: "custom", message: "Invalid EIP-155 address" });
    return z.NEVER;
  }
  return { canonical, display: formatEip155DisplayAddress(canonical) };
});

const uintSchema = z.union([z.number().int().nonnegative().safe(), z.string().min(1)]).transform((value, ctx) => {
  try {
    const parsed = BigInt(value);
    if (parsed >= 0n) return parsed;
  } catch {
    // Handled below via ctx.addIssue.
  }
  ctx.addIssue({ code: "custom", message: "Invalid unsigned integer" });
  return z.NEVER;
});

const erc2612PermitSchema = z.object({
  domain: z.object({ verifyingContract: addressSchema }),
  message: z.object({
    owner: addressSchema,
    spender: addressSchema,
    value: uintSchema,
    deadline: uintSchema.optional(),
  }),
});

const permit2DetailsSchema = z.object({
  token: addressSchema,
  amount: uintSchema,
  expiration: uintSchema,
});

const permit2SingleSchema = z.object({
  spender: addressSchema,
  sigDeadline: uintSchema.optional(),
  details: permit2DetailsSchema,
});

const permit2BatchSchema = z.object({
  spender: addressSchema,
  sigDeadline: uintSchema.optional(),
  details: z.array(permit2DetailsSchema).min(1),
});

const parseExpirationSeconds = (seconds: bigint | undefined): number | null => {
  if (seconds === undefined || seconds === 0n || seconds > MAX_EXPIRATION_TIMESTAMP_SECONDS) return null;
  return Number(seconds);
};

const getEarliestExpiration = (expirations: readonly (number | null)[], sigDeadline: number | null): number | null => {
  const validExpirations = [...expirations, sigDeadline].filter((value): value is number => value !== null);
  return validExpirations.length > 0 ? Math.min(...validExpirations) : null;
};

const buildPermit2Allowance = (details: z.output<typeof permit2DetailsSchema>): Eip155PermitAllowance => ({
  tokenAddress: details.token.canonical,
  displayTokenAddress: details.token.display,
  amount: details.amount.toString(),
  isUnlimited: details.amount >= UINT160_UNLIMITED_THRESHOLD,
});

/** Recognizes ERC-2612 Permit and Uniswap Permit2 (PermitSingle / PermitBatch) typed data. */
export const parseEip155Permit = (typedData: Eip155TypedData, chainRef?: Eip155ChainRef): Eip155Permit | null => {
  if (typedData.primaryType === "Permit") {
    const parsed = erc2612PermitSchema.safeParse(typedData);
    if (!parsed.success) return null;

    const { verifyingContract } = parsed.data.domain;
    const { spender, value, deadline } = parsed.data.message;
    return {
      standard: "erc2612",
      ...(chainRef !== undefined ? { chainRef } : {}),
      spenderAddress: spender.canonical,
      displaySpender: spender.display,
      expiresAtSeconds: parseExpirationSeconds(deadline),
      allowances: [
        {
          tokenAddress: verifyingContract.canonical,
          displayTokenAddress: verifyingContract.display,
          amount: value.toString(),
          isUnlimited: value >= UINT256_UNLIMITED_THRESHOLD,
        },
      ],
    };
  }

  if (typedData.primaryType === "PermitSingle") {
    const parsed = permit2SingleSchema.safeParse(typedData.message);
    if (!parsed.success) return null;

    const { spender, sigDeadline, details } = parsed.data;
    return {
      standard: "permit2",
      ...(chainRef !== undefined ? { chainRef } : {}),
      spenderAddress: spender.canonical,
      displaySpender: spender.display,
      expiresAtSeconds: getEarliestExpiration(
        [parseExpirationSeconds(details.expiration)],
        parseExpirationSeconds(sigDeadline),
      ),
      allowances: [buildPermit2Allowance(details)],
    };
  }

  if (typedData.primaryType === "PermitBatch") {
    const parsed = permit2BatchSchema.safeParse(typedData.message);
    if (!parsed.success) return null;

    const { spender, sigDeadline, details } = parsed.data;
    const [first, ...rest] = details.map(buildPermit2Allowance);
    if (!first) return null;

    return {
      standard: "permit2",
      ...(chainRef !== undefined ? { chainRef } : {}),
      spenderAddress: spender.canonical,
      displaySpender: spender.display,
      expiresAtSeconds: getEarliestExpiration(
        details.map((entry) => parseExpirationSeconds(entry.expiration)),
        parseExpirationSeconds(sigDeadline),
      ),
      allowances: [first, ...rest],
    };
  }

  return null;
};
