import type { ArxErrorDetails } from "@arx/core/wallet";

export type SerializedWalletApiError = Readonly<{
  code: string;
  message: string;
  details?: ArxErrorDetails;
}>;

export class WalletApiError extends Error {
  readonly code: string;
  readonly details: ArxErrorDetails | undefined;

  constructor(input: SerializedWalletApiError) {
    super(input.message);
    this.name = new.target.name;
    this.code = input.code;
    this.details = input.details;
  }
}

/** Matches the definition's code; the received error remains a WalletApiError. */
export function isWalletApiError(error: unknown, expected: { readonly code: string }): error is WalletApiError {
  return error instanceof WalletApiError && error.code === expected.code;
}

export class WalletChannelDisconnectedError extends WalletApiError {
  static readonly code = "wallet_api.channel_disconnected";

  constructor() {
    super({
      code: WalletChannelDisconnectedError.code,
      message: "The wallet channel is disconnected.",
    });
  }
}
