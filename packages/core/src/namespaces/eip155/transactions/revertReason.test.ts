import * as AbiError from "ox/AbiError";
import { describe, expect, it } from "vitest";
import { decodeEip155RevertReason } from "./revertReason.js";

describe("decodeEip155RevertReason", () => {
  it("decodes Solidity Error(string) payloads from rpcData and nested data.data", () => {
    const encoded = AbiError.encode(AbiError.solidityError, ["Too little received"]);
    expect(decodeEip155RevertReason({ message: "execution reverted", rpcData: encoded })).toBe("Too little received");
    expect(decodeEip155RevertReason({ message: "execution reverted", rpcData: { data: encoded } })).toBe(
      "Too little received",
    );
  });

  it("decodes Solidity Panic(uint256) payloads", () => {
    const overflowPanic = "0x4e487b710000000000000000000000000000000000000000000000000000000000000011";
    expect(decodeEip155RevertReason({ message: "execution reverted", rpcData: overflowPanic })).toBe(
      "Arithmetic operation resulted in underflow or overflow.",
    );
  });

  it("formats custom error selectors", () => {
    expect(
      decodeEip155RevertReason({
        message: "execution reverted",
        rpcData: "0xdeadbeef0000000000000000000000000000000000000000000000000000000000000001",
      }),
    ).toBe("Custom error: 0xdeadbeef");
  });

  it("falls back to cleaned RPC message and returns undefined for bare execution reverted", () => {
    expect(decodeEip155RevertReason({ message: "execution reverted: ERC20: transfer amount exceeds balance" })).toBe(
      "ERC20: transfer amount exceeds balance",
    );
    expect(decodeEip155RevertReason({ message: "execution reverted" })).toBeUndefined();
    expect(decodeEip155RevertReason({ message: "execution reverted", rpcData: "0x" })).toBeUndefined();
  });
});
