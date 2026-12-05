import { ArxBaseError } from "../../errors.js";
import type { ChainRef } from "../../networks/chainRef.js";

export class Eip155TokenAddressInvalidError extends ArxBaseError {
  static readonly code = "eip155.token_address_invalid";

  constructor(input: { chainRef: ChainRef; address: string }) {
    super("The token contract address is invalid.", {
      code: Eip155TokenAddressInvalidError.code,
      details: { chainRef: input.chainRef, address: input.address },
    });
  }
}

export class Eip155TokenMetadataUnavailableError extends ArxBaseError {
  static readonly code = "eip155.token_metadata_unavailable";

  constructor(input: { chainRef: ChainRef; address: string }) {
    super("The token symbol or decimals could not be read.", {
      code: Eip155TokenMetadataUnavailableError.code,
      details: { chainRef: input.chainRef, address: input.address },
    });
  }
}
