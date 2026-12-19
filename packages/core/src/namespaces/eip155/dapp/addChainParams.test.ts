import { describe, expect, it } from "vitest";
import { decodeNewEthereumChain } from "./addChainParams.js";

const baseRequest = {
  chainName: "Base",
  nativeCurrency: {
    name: "Ether",
    symbol: "ETH",
    decimals: 18,
  },
  rpcUrls: ["https://mainnet.base.org", "https://mainnet.base.org"],
};

describe("EIP-3085 chain import", () => {
  it("projects wallet_addEthereumChain params to a custom network input", () => {
    const approvedName = "A".repeat(99);
    const input = decodeNewEthereumChain("eip155:8453", [
      {
        ...baseRequest,
        chainName: `${approvedName} more`,
        rpcUrls: ["http://base.example", ...baseRequest.rpcUrls, "https://backup.example"],
        blockExplorerUrls: ["ipfs://ignored", "https://basescan.org", "https://basescan.org", "https://scan.example"],
        iconUrls: ["ipfs://ignored"],
      },
    ]);

    expect(input.definition).toEqual({
      chainRef: "eip155:8453",
      name: approvedName,
      nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
      blockExplorers: [{ url: "https://basescan.org" }, { url: "https://scan.example" }],
    });
    expect(input.defaultRpcEndpoints).toEqual(["https://mainnet.base.org"]);
  });

  it("omits block explorers when the dapp supplies no eligible URL", () => {
    for (const metadata of [{}, { blockExplorerUrls: null }, { blockExplorerUrls: ["ipfs://base-explorer"] }]) {
      const input = decodeNewEthereumChain("eip155:8453", [{ ...baseRequest, ...metadata }]);

      expect(input.definition).not.toHaveProperty("blockExplorers");
    }
  });

  it("allows only HTTPS or loopback HTTP RPC endpoints without credentials", () => {
    for (const rpcUrl of [
      "http://mainnet.base.org",
      "wss://mainnet.base.org",
      "https://user:pass@mainnet.base.org",
      "https://evil.example\\@mainnet.base.org",
    ]) {
      expect(() => decodeNewEthereumChain("eip155:8453", [{ ...baseRequest, rpcUrls: [rpcUrl] }])).toThrow();
    }

    const input = decodeNewEthereumChain("eip155:8453", [{ ...baseRequest, rpcUrls: ["http://localhost:8545"] }]);

    expect(input.defaultRpcEndpoints).toEqual(["http://localhost:8545"]);
  });
});
