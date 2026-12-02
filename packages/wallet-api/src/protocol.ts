import type { WalletApiEvent } from "@arx/core/wallet";
import type { SerializedWalletApiError } from "./errors.js";

export type WalletRequestMessage = Readonly<{
  type: "request";
  id: number;
  method: string;
  args?: readonly unknown[];
}>;

export type WalletSuccessMessage = Readonly<{
  type: "success";
  id: number;
  result?: unknown;
}>;

export type WalletFailureMessage = Readonly<{
  type: "failure";
  id: number;
  error: SerializedWalletApiError;
}>;

export type WalletEventMessage = Readonly<{
  type: "event";
  event: WalletApiEvent;
}>;

export type WalletResponseMessage = WalletSuccessMessage | WalletFailureMessage;
export type WalletHostMessage = WalletResponseMessage | WalletEventMessage;

export const formatWalletMethodPath = (segments: readonly string[]): string => segments.join(".");

export type WalletMessage = WalletRequestMessage | WalletHostMessage;

/** The channel is authenticated first-party traffic; only its message category needs routing. */
export const readWalletMessage = (value: unknown): WalletMessage | null => {
  if (value === null || typeof value !== "object") return null;

  switch ((value as { type?: unknown }).type) {
    case "request":
    case "success":
    case "failure":
    case "event":
      return value as WalletMessage;
    default:
      return null;
  }
};
