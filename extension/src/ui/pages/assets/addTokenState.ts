import {
  ChainJsonRpcResponseError,
  ChainJsonRpcUnavailableError,
  Eip155TokenMetadataUnavailableError,
  type Network,
  NetworkNotFoundError,
  type Token,
  TokenAlreadyAddedError,
} from "@arx/core/wallet";
import { isWalletApiError } from "@arx/wallet-api/client";

export type AddTokenAddressFeedback =
  | Readonly<{ kind: "error"; message: string; canRetry: false }>
  | Readonly<{ kind: "info"; message: string; canRetry: boolean }>;

type AddTokenFeedbackT = (
  key:
    | "tokenNetworkRemoved"
    | "tokenNetworkRequired"
    | "tokenAddressInvalid"
    | "tokenAlreadyAdded"
    | "tokenMetadataUnavailable"
    | "tokenReadUnavailable",
) => string;

export function getAddTokenNetworkError(
  {
    network,
    networkRemoved,
    networkRequired,
    previewError,
  }: Readonly<{
    network: Network | undefined;
    networkRemoved: boolean;
    networkRequired: boolean;
    previewError: unknown;
  }>,
  t: AddTokenFeedbackT,
): { unavailable: boolean; message: string | undefined } {
  const unavailable = networkRemoved || isWalletApiError(previewError, NetworkNotFoundError);
  const message = unavailable
    ? t("tokenNetworkRemoved")
    : networkRequired && !network
      ? t("tokenNetworkRequired")
      : undefined;

  return { unavailable, message };
}

export function getAddTokenAddressFeedback(
  {
    validAddress,
    addressTouched,
    existing,
    networkUnavailable,
    previewIsError,
    previewError,
    savingError,
  }: Readonly<{
    validAddress: boolean;
    addressTouched: boolean;
    existing: Token | undefined;
    networkUnavailable: boolean;
    previewIsError: boolean;
    previewError: unknown;
    savingError: unknown;
  }>,
  t: AddTokenFeedbackT,
): AddTokenAddressFeedback | null {
  if (!validAddress) {
    return addressTouched ? { kind: "error", message: t("tokenAddressInvalid"), canRetry: false } : null;
  }

  if (existing !== undefined || isWalletApiError(savingError, TokenAlreadyAddedError)) {
    return { kind: "error", message: t("tokenAlreadyAdded"), canRetry: false };
  }

  if (
    isWalletApiError(previewError, Eip155TokenMetadataUnavailableError) ||
    isWalletApiError(savingError, Eip155TokenMetadataUnavailableError)
  ) {
    return { kind: "error", message: t("tokenMetadataUnavailable"), canRetry: false };
  }

  if (networkUnavailable || !previewIsError) return null;

  const canRetry =
    isWalletApiError(previewError, ChainJsonRpcUnavailableError) ||
    isWalletApiError(previewError, ChainJsonRpcResponseError);

  return { kind: "info", message: t("tokenReadUnavailable"), canRetry };
}
