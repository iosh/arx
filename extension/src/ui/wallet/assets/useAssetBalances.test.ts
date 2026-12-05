// @vitest-environment jsdom
import type { AssetBalance } from "@arx/core/wallet";
import type { WalletClient } from "@arx/wallet-api/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { assetBalanceKey, useAssetBalances } from "./useAssetBalances";

const target = { accountId: "eip155:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", chainRef: "eip155:1" } as const;

const native: AssetBalance = { assetId: "eip155:1/native", name: "Ether", symbol: "ETH", decimals: 18, balance: "1" };

const balance: AssetBalance = {
  assetId: "eip155:1/erc20:0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  name: "Token",
  symbol: "TKN",
  decimals: 6,
  balance: "1000000",
};

afterEach(() => {
  useAssetBalances.setState({ records: {} });
  localStorage.clear();
});

describe("token balance snapshots", () => {
  it("keeps the complete snapshot until the replacement read finishes and ignores an invalidated reply", async () => {
    const oldRead = Promise.withResolvers<readonly AssetBalance[]>();
    const currentRead = Promise.withResolvers<readonly AssetBalance[]>();
    const getBalances = vi
      .fn<WalletClient["assets"]["getBalances"]>()
      .mockReturnValueOnce(oldRead.promise)
      .mockReturnValueOnce(currentRead.promise);
    const wallet = { assets: { getBalances } } as unknown as WalletClient;
    const key = assetBalanceKey(target);

    useAssetBalances.setState({
      records: { [key]: { target, snapshot: { balances: [native, balance], updatedAt: 1 } } },
    });

    const beforeRemoval = useAssetBalances.getState().refresh(wallet, [target]);
    useAssetBalances.getState().invalidate({ chainRefs: [target.chainRef] });
    const afterRemoval = useAssetBalances.getState().refresh(wallet, [target]);

    oldRead.resolve([native, { ...balance, balance: "999999999" }]);
    await beforeRemoval;

    expect(useAssetBalances.getState().records[key]?.snapshot?.balances).toEqual([native, balance]);
    expect(useAssetBalances.getState().records[key]?.pending).toBeDefined();

    const updated = { ...native, balance: "2" };
    currentRead.resolve([updated]);
    await afterRemoval;

    expect(useAssetBalances.getState().records[key]?.snapshot?.balances).toEqual([updated]);
    expect(useAssetBalances.getState().records[key]?.pending).toBeUndefined();
  });
});
