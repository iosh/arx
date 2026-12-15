import { assert, describe, expect, it, vi } from "vitest";
import { Approvals } from "../../../approvals/Approvals.js";
import type { Assets } from "../../../assets/Assets.js";
import { TokenAlreadyAddedError } from "../../../assets/errors.js";
import type { Token } from "../../../assets/types.js";
import { systemTime } from "../../../time.js";
import { createEip155WatchAssetMethod } from "./watchAsset.js";

const CHAIN_REF = "eip155:1";
const ORIGIN = "https://dapp.example";
const TOKEN_ADDRESS = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const TOKEN: Token = {
  namespace: "eip155",
  assetId: `${CHAIN_REF}/erc20:${TOKEN_ADDRESS}`,
  chainRef: CHAIN_REF,
  address: TOKEN_ADDRESS,
  displayAddress: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  name: "USD Coin",
  symbol: "USDC",
  decimals: 6,
};

const createHarness = (existing: Token | null = null) => {
  const approvals = new Approvals({ time: systemTime, publishChanged: () => {} });
  const getToken = vi.fn<Assets["getToken"]>(() => existing);
  const previewToken = vi.fn<Assets["previewToken"]>(async () => TOKEN);
  const addToken = vi.fn<Assets["addToken"]>(async () => TOKEN);

  const method = createEip155WatchAssetMethod({
    assets: { getToken, previewToken, addToken },
    requestApproval: approvals.request.bind(approvals),
  });

  const call = (params: unknown) =>
    method({
      origin: ORIGIN,
      chainRef: CHAIN_REF,
      method: "wallet_watchAsset",
      params: params as never,
    });

  return { approvals, getToken, previewToken, addToken, call };
};

describe("wallet_watchAsset", () => {
  it("returns true immediately without prompting when the token is already added", async () => {
    const harness = createHarness(TOKEN);

    await expect(
      harness.call({ type: "ERC20", options: { address: TOKEN.displayAddress, symbol: "FAKE" } }),
    ).resolves.toBe(true);
    expect(harness.previewToken).not.toHaveBeenCalled();
    expect(harness.approvals.list()).toEqual([]);
  });

  it("reads on-chain token metadata, requests addToken approval, and saves on approve", async () => {
    const harness = createHarness();
    const pending = harness.call([{ type: "ERC20", options: { address: TOKEN.displayAddress, symbol: "FAKE" } }]);

    await vi.waitFor(() => expect(harness.approvals.list()).toHaveLength(1));
    const [approval] = harness.approvals.list();
    assert(approval?.type === "addToken");
    expect(approval.request).toEqual(TOKEN);

    harness.approvals.approve({ approvalId: approval.approvalId, type: approval.type });
    await expect(pending).resolves.toBe(true);
    expect(harness.addToken).toHaveBeenCalledWith({
      namespace: "eip155",
      chainRef: CHAIN_REF,
      address: TOKEN_ADDRESS,
    });
  });

  it("treats concurrent TokenAlreadyAddedError as success and rejects unsupported asset types", async () => {
    const harness = createHarness();
    harness.addToken.mockRejectedValueOnce(new TokenAlreadyAddedError(TOKEN.assetId));

    const pending = harness.call({ type: "ERC20", options: { address: TOKEN_ADDRESS } });
    await vi.waitFor(() => expect(harness.approvals.list()).toHaveLength(1));
    const [approval] = harness.approvals.list();
    assert(approval?.type === "addToken");
    harness.approvals.approve({ approvalId: approval.approvalId, type: approval.type });
    await expect(pending).resolves.toBe(true);

    await expect(harness.call({ type: "ERC721", options: { address: TOKEN_ADDRESS } })).rejects.toMatchObject({
      code: "global.rpc.unsupported_method",
    });
  });
});
