import { ArxBaseError } from "../../../errors.js";
import type { ChainRef } from "../../../networks/chainRef.js";
import type { Eip155FeeLevel } from "./fees.js";

export class Eip155CancellationUnavailableError extends ArxBaseError {
  static readonly code = "eip155.transaction.cancellation_unavailable";

  constructor(chainRef: ChainRef, address: string, reason: "account_has_code" | "earlier_nonce_pending") {
    const message =
      reason === "account_has_code"
        ? "This account has code and cannot cancel a transaction with a self-transfer."
        : "An earlier nonce must be used on chain before cancelling this transaction.";
    super(message, {
      code: Eip155CancellationUnavailableError.code,
      details: { chainRef, address, reason },
    });
  }
}

const TRANSACTION_TYPE_LABELS = {
  legacy: "legacy",
  eip2930: "EIP-2930",
  eip1559: "EIP-1559",
} as const;

export class Eip155FeeModelUnsupportedError extends ArxBaseError {
  static readonly code = "eip155.transaction.fee_model_unsupported";

  constructor(chainRef: ChainRef, feeMarket: "eip1559" | "legacy" = "eip1559") {
    const message =
      feeMarket === "eip1559"
        ? "Network does not support EIP-1559 transaction fees."
        : "Legacy fees are unavailable for this network's transfer quote.";
    super(message, {
      code: Eip155FeeModelUnsupportedError.code,
      details: { chainRef, feeMarket },
    });
  }
}

export class Eip155TransferRecipientInvalidError extends ArxBaseError {
  static readonly code = "eip155.transaction.transfer_recipient_invalid";

  constructor(to: string) {
    super("Transfer recipient must be a valid EVM address.", {
      code: Eip155TransferRecipientInvalidError.code,
      details: { to },
    });
  }
}

export class Eip155FeeOptionUnavailableError extends ArxBaseError {
  static readonly code = "eip155.transaction.fee_option_unavailable";

  constructor(input: { chainRef: ChainRef; level: Eip155FeeLevel }) {
    super(`The "${input.level}" fee level is unavailable on this network.`, {
      code: Eip155FeeOptionUnavailableError.code,
      details: input,
    });
  }
}

export class Eip155TransferFeeInvalidError extends ArxBaseError {
  static readonly code = "eip155.transaction.transfer_fee_invalid";

  constructor(input: {
    field: "gasLimit" | "gasPrice" | "maxFeePerGas" | "maxPriorityFeePerGas";
    value: string;
  }) {
    const expected = input.field === "gasLimit" ? "a positive" : "an unsigned";
    super(`${input.field} must be ${expected} decimal integer.`, {
      code: Eip155TransferFeeInvalidError.code,
      details: input,
    });
  }
}

export class Eip155PriorityFeeExceedsMaxFeeError extends ArxBaseError {
  static readonly code = "eip155.transaction.priority_fee_exceeds_max_fee";

  constructor(input: { maxFeePerGas: string; maxPriorityFeePerGas: string }) {
    super("Max priority fee cannot exceed max fee.", {
      code: Eip155PriorityFeeExceedsMaxFeeError.code,
      details: input,
    });
  }
}

export class Eip155TransactionInvalidError extends ArxBaseError {
  static readonly code = "eip155.transaction.invalid";

  constructor(input: { chainRef: ChainRef; type: "legacy" | "eip2930" | "eip1559"; cause: unknown }) {
    super(`Invalid ${TRANSACTION_TYPE_LABELS[input.type]} transaction fields.`, {
      code: Eip155TransactionInvalidError.code,
      details: {
        chainRef: input.chainRef,
        type: input.type,
      },
      cause: input.cause,
    });
  }
}

export class Eip155TransactionSigningError extends ArxBaseError {
  static readonly code = "eip155.transaction.signing_failed";

  constructor(chainRef: ChainRef, cause: unknown) {
    super("Unable to sign the EIP-155 transaction.", {
      code: Eip155TransactionSigningError.code,
      details: { chainRef },
      cause,
    });
  }
}

export class Eip155TransactionSigningUnavailableError extends ArxBaseError {
  static readonly code = "eip155.transaction.signing_unavailable";

  constructor(chainRef: ChainRef, cause: unknown) {
    super("The EIP-155 transaction cannot be signed with the requested account.", {
      code: Eip155TransactionSigningUnavailableError.code,
      details: { chainRef },
      cause,
    });
  }
}
