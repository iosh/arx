import * as AbiFunction from "ox/AbiFunction";
import { describe, expect, it } from "vitest";
import { erc20Approve, erc20Transfer, nftSetApprovalForAll } from "./erc20.js";
import {
  encodeErc20ApproveData,
  parseEip155TransactionIntent,
  UINT256_MAX,
  UINT256_UNLIMITED_THRESHOLD,
} from "./transactionIntent.js";

const TOKEN = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const SPENDER = "0x000000000022d473030f116ddee9f6b43ac78ba3";
const RECIPIENT = "0x71c7656ec7ab88b098defb751b7401b5f6d8976f";

describe("parseEip155TransactionIntent", () => {
  it("decodes ERC-20 approve and applies the 2^255 unlimited threshold", () => {
    const finiteData = encodeErc20ApproveData({ spender: SPENDER, amount: "100000000" });
    expect(parseEip155TransactionIntent({ to: TOKEN, value: "0x0", data: finiteData })).toMatchObject({
      type: "erc20Approve",
      spender: SPENDER,
      amount: "100000000",
      isUnlimited: false,
    });

    const thresholdData = AbiFunction.encodeData(erc20Approve, [SPENDER, UINT256_UNLIMITED_THRESHOLD]);
    expect(parseEip155TransactionIntent({ to: TOKEN, data: thresholdData })).toMatchObject({
      type: "erc20Approve",
      isUnlimited: true,
    });

    const maxData = encodeErc20ApproveData({ spender: SPENDER, amount: UINT256_MAX.toString() });
    expect(parseEip155TransactionIntent({ to: TOKEN, data: maxData })).toMatchObject({
      type: "erc20Approve",
      amount: UINT256_MAX.toString(),
      isUnlimited: true,
    });
  });

  it("falls back to contractCall when token calldata attaches native value or is malformed", () => {
    const transferData = AbiFunction.encodeData(erc20Transfer, [RECIPIENT, 250n]);
    expect(parseEip155TransactionIntent({ to: TOKEN, value: "0x0", data: transferData })).toMatchObject({
      type: "erc20Transfer",
      to: RECIPIENT,
      amount: "250",
    });
    expect(parseEip155TransactionIntent({ to: TOKEN, value: "0x1", data: transferData })).toMatchObject({
      type: "contractCall",
      value: "1",
      selector: "0xa9059cbb",
    });

    const approveData = encodeErc20ApproveData({ spender: SPENDER, amount: "1" });
    expect(parseEip155TransactionIntent({ to: TOKEN, value: "0x1", data: approveData })).toMatchObject({
      type: "contractCall",
      selector: "0x095ea7b3",
    });
    expect(parseEip155TransactionIntent({ to: TOKEN, data: "0x095ea7b31234" })).toMatchObject({
      type: "contractCall",
      selector: "0x095ea7b3",
    });

    const nftData = AbiFunction.encodeData(nftSetApprovalForAll, [SPENDER, true]);
    expect(parseEip155TransactionIntent({ to: TOKEN, data: nftData })).toMatchObject({
      type: "nftSetApprovalForAll",
      operator: SPENDER,
      approved: true,
    });
  });

  it("rejects out-of-range uint256 amounts when encoding approve data", () => {
    expect(() => encodeErc20ApproveData({ spender: SPENDER, amount: "-1" })).toThrow(RangeError);
    expect(() => encodeErc20ApproveData({ spender: SPENDER, amount: (UINT256_MAX + 1n).toString() })).toThrow(
      RangeError,
    );
  });
});
