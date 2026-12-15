import * as AbiFunction from "ox/AbiFunction";

export const erc20Name = AbiFunction.from("function name() view returns (string)");
export const erc20Symbol = AbiFunction.from("function symbol() view returns (string)");
export const erc20Decimals = AbiFunction.from("function decimals() view returns (uint8)");
export const erc20BalanceOf = AbiFunction.from("function balanceOf(address) view returns (uint256)");
export const erc20Transfer = AbiFunction.from("function transfer(address,uint256) returns (bool)");
export const erc20Approve = AbiFunction.from("function approve(address,uint256) returns (bool)");
export const nftSetApprovalForAll = AbiFunction.from("function setApprovalForAll(address,bool)");
