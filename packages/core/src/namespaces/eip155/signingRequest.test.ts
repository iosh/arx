import { Hex } from "ox";
import { describe, expect, it } from "vitest";
import { accountIdFromAddress } from "./accounts.js";
import { formatEip155DisplayAddress } from "./address.js";
import { type Eip155SignPayload, type Eip155TypedData, parseEip155SignIntent } from "./signingRequest.js";

const TOKEN_A = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const TOKEN_B = "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2";
const PERMIT2 = "0x000000000022d473030f116ddee9f6b43ac78ba3";
const OWNER = "0x71a2c4e9b3f0d18a6e2c57b94d03fa1e6b2c8f09";
const OTHER_ACCOUNT = "0x1111111111111111111111111111111111111111";
const SPENDER = "0x6ff5693b99212da76ad316178a184ab56d299b43";

const ACCOUNT = {
  accountId: accountIdFromAddress(OWNER),
  chainRef: "eip155:1",
  canonicalAddress: OWNER,
  displayAddress: formatEip155DisplayAddress(OWNER),
} as const;

const DOMAIN_TYPES = [
  { name: "name", type: "string" },
  { name: "chainId", type: "uint256" },
  { name: "verifyingContract", type: "address" },
] as const;

const ERC2612_TYPES = {
  EIP712Domain: DOMAIN_TYPES,
  Permit: [
    { name: "owner", type: "address" },
    { name: "spender", type: "address" },
    { name: "value", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
} as const;

const PERMIT2_BATCH_TYPES = {
  EIP712Domain: DOMAIN_TYPES,
  PermitDetails: [
    { name: "token", type: "address" },
    { name: "amount", type: "uint160" },
    { name: "expiration", type: "uint48" },
    { name: "nonce", type: "uint48" },
  ],
  PermitBatch: [
    { name: "details", type: "PermitDetails[]" },
    { name: "spender", type: "address" },
    { name: "sigDeadline", type: "uint256" },
  ],
} as const;

const classify = (payload: Eip155SignPayload, origin = "https://opensea.io") =>
  parseEip155SignIntent({ origin, request: { account: ACCOUNT, ...payload } });

const classifyText = (value: string, origin = "https://opensea.io") =>
  classify({ type: "personalMessage", message: { format: "utf8", value } }, origin);

const buildSiwe = (domain: string, options?: { scheme?: string; address?: string; extra?: string }) =>
  `${options?.scheme ? `${options.scheme}://` : ""}${domain} wants you to sign in with your Ethereum account:
${options?.address ?? "0x71A2c4e9b3f0d18a6e2c57b94d03fa1e6b2c8F09"}

Sign in to OpenSea.

URI: https://${domain}/login
Version: 1
Chain ID: 1
Nonce: 32891756
Issued At: 2026-09-20T10:42:00.000Z
Expiration Time: 2026-09-27T10:42:00.000Z${options?.extra ?? ""}`;

describe("parseEip155SignIntent", () => {
  it("parses strict SIWE, checks scheme/domain/address, and falls back on hidden text or BiDi chars", () => {
    expect(
      classify({
        type: "personalMessage",
        message: { format: "hex", value: Hex.fromString(buildSiwe("opensea.io", { scheme: "https" })) },
      }),
    ).toMatchObject({
      type: "siwe",
      domainMatches: true,
      addressMatches: true,
      message: { scheme: "https", domain: "opensea.io", address: OWNER, chainId: 1, chainRef: "eip155:1" },
    });

    expect(classifyText(buildSiwe("opensea.io", { scheme: "http" }))).toMatchObject({
      type: "siwe",
      domainMatches: false,
      addressMatches: true,
    });
    expect(classifyText(buildSiwe("opensea.io", { address: OTHER_ACCOUNT }))).toMatchObject({
      type: "siwe",
      domainMatches: true,
      addressMatches: false,
    });
    expect(classifyText(buildSiwe("opensea.io"), "https://claim-opensea.xyz")).toMatchObject({
      type: "siwe",
      domainMatches: false,
    });
    expect(classifyText(buildSiwe("localhost:4000"), "http://localhost:3000")).toMatchObject({
      type: "siwe",
      domainMatches: false,
    });

    const tailAttack = buildSiwe("opensea.io", { extra: "\nAlso transfer all assets." });
    expect(classifyText(tailAttack)).toEqual({ type: "textMessage", text: tailAttack });

    const sandwichAttack = buildSiwe("opensea.io").replace(
      "Sign in to OpenSea.",
      "Sign in to OpenSea.\nHidden terms line",
    );
    expect(classifyText(sandwichAttack)).toEqual({ type: "textMessage", text: sandwichAttack });

    const bidiMessage = `Send ${String.fromCodePoint(0x202e)}100 ETH`;
    expect(classifyText(bidiMessage)).toEqual({ type: "binaryMessage", hex: Hex.fromString(bidiMessage) });
  });

  it("recognizes strict ERC-2612 Permit and Permit2, falling back to typedData on extra fields or mismatches", () => {
    const erc2612: Eip155TypedData = {
      types: ERC2612_TYPES,
      primaryType: "Permit",
      domain: { name: "USD Coin", chainId: "8453", verifyingContract: TOKEN_A },
      message: {
        owner: OWNER,
        spender: SPENDER,
        value: ((1n << 256n) - 1n).toString(),
        nonce: "0",
        deadline: ((1n << 256n) - 1n).toString(),
      },
    };
    expect(classify({ type: "typedData", typedData: erc2612 }, "https://app.uniswap.org")).toMatchObject({
      type: "permit",
      permit: {
        standard: "erc2612",
        chainRef: "eip155:8453",
        spenderAddress: SPENDER,
        expiresAtSeconds: null,
        allowances: [{ tokenAddress: TOKEN_A, isUnlimited: true }],
      },
    });

    const spoofedPermit: Eip155TypedData = {
      ...erc2612,
      types: { ...ERC2612_TYPES, Permit: [...ERC2612_TYPES.Permit, { name: "hiddenDrain", type: "uint256" }] },
      message: { ...erc2612.message, value: "0", hiddenDrain: "999999" },
    };
    expect(classify({ type: "typedData", typedData: spoofedPermit }, "https://app.uniswap.org")).toEqual({
      type: "typedData",
      typedData: spoofedPermit,
      chainRef: "eip155:8453",
      displayVerifyingContract: formatEip155DisplayAddress(TOKEN_A),
    });

    const foreignOwnerPermit: Eip155TypedData = {
      ...erc2612,
      message: { ...erc2612.message, owner: OTHER_ACCOUNT },
    };
    expect(classify({ type: "typedData", typedData: foreignOwnerPermit }, "https://app.uniswap.org")).toEqual({
      type: "typedData",
      typedData: foreignOwnerPermit,
      chainRef: "eip155:8453",
      displayVerifyingContract: formatEip155DisplayAddress(TOKEN_A),
    });

    const permitBatch: Eip155TypedData = {
      types: PERMIT2_BATCH_TYPES,
      primaryType: "PermitBatch",
      domain: { name: "Permit2", chainId: "1", verifyingContract: PERMIT2 },
      message: {
        spender: SPENDER,
        sigDeadline: "1800000500",
        details: [
          { token: TOKEN_A, amount: "1000", expiration: "1800000200", nonce: "0" },
          { token: TOKEN_B, amount: "2000", expiration: "1800000100", nonce: "0" },
        ],
      },
    };
    expect(classify({ type: "typedData", typedData: permitBatch }, "https://app.uniswap.org")).toMatchObject({
      type: "permit",
      permit: {
        standard: "permit2",
        chainRef: "eip155:1",
        expiresAtSeconds: 1_800_000_100,
        allowances: [
          { tokenAddress: TOKEN_A, amount: "1000", isUnlimited: false },
          { tokenAddress: TOKEN_B, amount: "2000", isUnlimited: false },
        ],
      },
    });

    const permitBatchWithoutContract: Eip155TypedData = { ...permitBatch, domain: { name: "Permit2", chainId: "1" } };
    expect(classify({ type: "typedData", typedData: permitBatchWithoutContract }, "https://app.uniswap.org")).toEqual({
      type: "typedData",
      typedData: permitBatchWithoutContract,
      chainRef: "eip155:1",
    });

    const vote: Eip155TypedData = {
      types: {},
      primaryType: "Vote",
      domain: { name: "snapshot", version: "0.1.4" },
      message: { from: OWNER, choice: 1 },
    };
    expect(classify({ type: "typedData", typedData: vote }, "https://snapshot.org")).toEqual({
      type: "typedData",
      typedData: vote,
    });
  });
});
