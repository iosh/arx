import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { Approvals } from "../../../approvals/Approvals.js";
import type { JsonRpcParams } from "../../../chainJsonRpc/types.js";
import { createDappConnections } from "../../../dappConnections/__tests__/DappConnections.testSupport.js";
import { systemTime } from "../../../time.js";
import { createEip155DappNetworkHandlers } from "./networks.js";

const scope = { origin: "https://dapp.example", namespace: "eip155" } as const;
const BASE_REQUEST = {
  chainId: "0x2105",
  chainName: "Base",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: ["https://mainnet.base.org"],
};

const createHarness = () => {
  const { dappConnections, networks } = createDappConnections();
  const approvals = new Approvals({ time: systemTime, publishChanged: () => {} });
  const handlers = createEip155DappNetworkHandlers({
    networks,
    dappConnections,
    requestApproval: (request) => approvals.request(request),
  });
  dappConnections.openConnection(scope);
  const chain = () => dappConnections.getConnectionState(scope).chainRef;
  const request = (method: "wallet_switchEthereumChain" | "wallet_addEthereumChain", params: JsonRpcParams) =>
    handlers[method === "wallet_switchEthereumChain" ? "switchEthereumChain" : "addEthereumChain"]({
      origin: scope.origin,
      chainRef: chain(),
      method,
      params,
    });
  const switchApproval = () => {
    const [approval] = approvals.list();
    assert(approval?.type === "switchNetwork");
    return approval;
  };
  return { approvals, networks, chain, request, switchApproval };
};

afterEach(() => vi.unstubAllGlobals());

describe("EIP-155 dapp networks", () => {
  it("switches only known networks after approval", async () => {
    const harness = createHarness();

    await expect(harness.request("wallet_switchEthereumChain", [{ chainId: "0x1" }])).resolves.toBeNull();
    await expect(harness.request("wallet_switchEthereumChain", [{ chainId: "0x01" }])).rejects.toMatchObject({
      code: "global.rpc.invalid_params",
      message: expect.stringMatching(/params\[0\]\.chainId.*without leading zeros/),
    });
    await expect(harness.request("wallet_switchEthereumChain", [{ chainId: "0x0" }])).rejects.toMatchObject({
      code: "global.rpc.invalid_params",
    });
    await expect(harness.request("wallet_switchEthereumChain", [{ chainId: "0x99" }])).rejects.toMatchObject({
      code: "global.rpc.unrecognized_chain",
    });
    expect(harness.approvals.list()).toEqual([]);

    const pending = harness.request("wallet_switchEthereumChain", [{ chainId: "0xa" }]);
    const approval = harness.switchApproval();
    expect(approval.request).toEqual({
      currentNetwork: harness.networks.get("eip155:1"),
      targetNetwork: harness.networks.get("eip155:10"),
    });
    harness.approvals.approve({ approvalId: approval.approvalId, type: approval.type });
    await expect(pending).resolves.toBeNull();
    expect(harness.chain()).toBe("eip155:10");
  });

  it("uses the installed network for an add request even when the site omits or supplies invalid metadata", async () => {
    const harness = createHarness();
    await expect(harness.request("wallet_addEthereumChain", [{ chainId: "0x1" }])).resolves.toBeNull();
    expect(harness.approvals.list()).toEqual([]);

    const pending = harness.request("wallet_addEthereumChain", [
      {
        chainId: "0xa",
        chainName: "Site-provided name",
        rpcUrls: ["not a URL"],
        nativeCurrency: { decimals: 6 },
      },
    ]);
    const approval = harness.switchApproval();
    expect(approval.request).toEqual({
      currentNetwork: harness.networks.get("eip155:1"),
      targetNetwork: harness.networks.get("eip155:10"),
    });
    harness.approvals.approve({ approvalId: approval.approvalId, type: approval.type });
    await expect(pending).resolves.toBeNull();
    expect(harness.chain()).toBe("eip155:10");
  });

  it("selects the saved network when competing proposals are both approved", async () => {
    const delayed = Promise.withResolvers<void>();
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      if (url === "https://other.example") await delayed.promise;
      return Response.json({ jsonrpc: "2.0", id: JSON.parse(String(init.body)).id, result: "0x2105" });
    });
    const { approvals, networks, chain, request } = createHarness();
    const first = request("wallet_addEthereumChain", [BASE_REQUEST]);
    const second = request("wallet_addEthereumChain", [
      { ...BASE_REQUEST, chainName: "Other name", rpcUrls: ["https://other.example"] },
    ]);
    const [baseApproval, otherApproval] = approvals.list();
    assert(baseApproval?.type === "addNetwork" && otherApproval?.type === "addNetwork");
    approvals.approve({ approvalId: otherApproval.approvalId, type: otherApproval.type });
    approvals.approve({ approvalId: baseApproval.approvalId, type: baseApproval.type });
    try {
      await expect(first).resolves.toBeNull();
    } finally {
      delayed.resolve();
    }
    await expect(second).resolves.toBeNull();
    expect(chain()).toBe("eip155:8453");
    expect(networks.get("eip155:8453")?.name).toBe(BASE_REQUEST.chainName);
    expect(networks.getRpcEndpoints("eip155:8453")).toEqual(BASE_REQUEST.rpcUrls);
  });

  it("reports invalid new-network fields before creating an approval", async () => {
    const harness = createHarness();
    for (const [field, value] of [
      ["decimals", 6],
      ["symbol", ""],
      ["symbol", "TOOLONG"],
      ["name", ""],
    ] as const) {
      const nativeCurrency = { ...BASE_REQUEST.nativeCurrency, [field]: value };
      await expect(
        harness.request("wallet_addEthereumChain", [{ ...BASE_REQUEST, nativeCurrency }]),
      ).rejects.toMatchObject({
        code: "global.rpc.invalid_params",
        message: expect.stringContaining(`params[0].nativeCurrency.${field}`),
      });
    }
    await expect(
      harness.request("wallet_addEthereumChain", [{ ...BASE_REQUEST, rpcUrls: ["not a URL"] }]),
    ).rejects.toMatchObject({
      code: "global.rpc.invalid_params",
      message: expect.stringContaining("params[0].rpcUrls"),
    });
    expect(harness.approvals.list()).toEqual([]);
  });
});
