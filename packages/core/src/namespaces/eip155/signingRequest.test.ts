import { Hex } from "ox";
import { describe, expect, it } from "vitest";
import { type Eip155TypedData, parseEip155SignIntent } from "./signingRequest.js";

const TOKEN_A = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const TOKEN_B = "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2";
const OWNER = "0x71a2c4e9b3f0d18a6e2c57b94d03fa1e6b2c8f09";
const SPENDER = "0x6ff5693b99212da76ad316178a184ab56d299b43";

const buildSiwe = (domain: string) =>
  `${domain} wants you to sign in with your Ethereum account:
0x71A2c4e9b3f0d18a6e2c57b94d03fa1e6b2c8F09

Sign in to OpenSea.

URI: https://${domain}/login
Version: 1
Chain ID: 1
Nonce: 32891756
Issued At: 2026-09-20T10:42:00.000Z
Expiration Time: 2026-09-27T10:42:00.000Z`;

describe("parseEip155SignIntent", () => {
  it("parses SIWE from utf8 and hex and enforces RFC 3986 domain matching", () => {
    expect(
      parseEip155SignIntent({
        origin: "https://opensea.io",
        request: {
          type: "personalMessage",
          message: { format: "hex", value: Hex.fromString(buildSiwe("opensea.io")) },
        },
      }),
    ).toMatchObject({
      type: "siwe",
      domainMatches: true,
      message: { domain: "opensea.io", chainId: 1, chainRef: "eip155:1", statement: "Sign in to OpenSea." },
    });

    expect(
      parseEip155SignIntent({
        origin: "https://claim-opensea.xyz",
        request: { type: "personalMessage", message: { format: "utf8", value: buildSiwe("opensea.io") } },
      }),
    ).toMatchObject({ type: "siwe", domainMatches: false });

    expect(
      parseEip155SignIntent({
        origin: "http://localhost:3000",
        request: { type: "personalMessage", message: { format: "utf8", value: buildSiwe("localhost:4000") } },
      }),
    ).toMatchObject({ type: "siwe", domainMatches: false });
  });

  it("recognizes ERC-2612 Permit and Permit2 Single/Batch, falling back to typedData otherwise", () => {
    const erc2612: Eip155TypedData = {
      types: {},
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
    expect(
      parseEip155SignIntent({
        origin: "https://app.uniswap.org",
        request: { type: "typedData", typedData: erc2612 },
      }),
    ).toMatchObject({
      type: "permit",
      permit: {
        standard: "erc2612",
        chainRef: "eip155:8453",
        spenderAddress: SPENDER,
        expiresAtSeconds: null,
        allowances: [{ tokenAddress: TOKEN_A, isUnlimited: true }],
      },
    });

    const permitBatch: Eip155TypedData = {
      types: {},
      primaryType: "PermitBatch",
      domain: { name: "Permit2", chainId: "1" },
      message: {
        spender: SPENDER,
        sigDeadline: "1800000500",
        details: [
          { token: TOKEN_A, amount: "1000", expiration: "1800000200", nonce: "0" },
          { token: TOKEN_B, amount: "2000", expiration: "1800000100", nonce: "0" },
        ],
      },
    };
    expect(
      parseEip155SignIntent({
        origin: "https://app.uniswap.org",
        request: { type: "typedData", typedData: permitBatch },
      }),
    ).toMatchObject({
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

    const vote: Eip155TypedData = {
      types: {},
      primaryType: "Vote",
      domain: { name: "snapshot", version: "0.1.4" },
      message: { from: OWNER, choice: 1 },
    };
    expect(
      parseEip155SignIntent({
        origin: "https://snapshot.org",
        request: { type: "typedData", typedData: vote },
      }),
    ).toEqual({ type: "typedData", typedData: vote });
  });
});
