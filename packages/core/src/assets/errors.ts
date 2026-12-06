import { ArxBaseError } from "../errors.js";

import type { AssetId } from "./assetId.js";

export class TokenAlreadyAddedError extends ArxBaseError {
  static readonly code = "assets.token_already_added";

  constructor(assetId: AssetId) {
    super("This token is already in the token list.", {
      code: TokenAlreadyAddedError.code,
      details: { assetId },
    });
  }
}
