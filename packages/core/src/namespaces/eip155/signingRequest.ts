import { type Address, Hex, Solidity } from "ox";
import type { AccountAddress } from "../../accounts/types.js";
import { formatEip155DisplayAddress, parseAddress } from "./address.js";
import { chainRefFromChainId, type Eip155ChainRef, isSupportedEip155ChainId } from "./chainId.js";
import { type Eip155Permit, parseEip155Permit } from "./permit.js";
import { type Eip155SiweMessage, isSiweDomainMatch, parseSiweMessage } from "./siwe.js";

export type Eip155PersonalMessage =
  | Readonly<{ format: "hex"; value: Hex.Hex }>
  | Readonly<{ format: "utf8"; value: string }>;

export type Eip155TypedDataField = Readonly<{
  name: string;
  type: string;
}>;

export type Eip155TypedDataValue =
  | null
  | boolean
  | number
  | string
  | readonly Eip155TypedDataValue[]
  | Readonly<{ [key: string]: Eip155TypedDataValue }>;

export type Eip155TypedData = Readonly<{
  types: Readonly<Record<string, readonly Eip155TypedDataField[]>>;
  primaryType: string;
  domain: Readonly<Record<string, Eip155TypedDataValue>>;
  message: Readonly<Record<string, Eip155TypedDataValue>>;
}>;

export type Eip155SignPayload =
  | Readonly<{
      type: "personalMessage";
      message: Eip155PersonalMessage;
    }>
  | Readonly<{
      type: "typedData";
      typedData: Eip155TypedData;
    }>;

export type Eip155SignRequest = Eip155SignPayload & Readonly<{ account: AccountAddress }>;

export type Eip155SignIntent =
  | Readonly<{ type: "textMessage"; text: string }>
  | Readonly<{ type: "binaryMessage"; hex: Hex.Hex }>
  | Readonly<{
      type: "siwe";
      message: Eip155SiweMessage;
      domainMatches: boolean;
      addressMatches: boolean;
      rawMessage: string;
    }>
  | Readonly<{ type: "permit"; permit: Eip155Permit; typedData: Eip155TypedData }>
  | Readonly<{
      type: "typedData";
      typedData: Eip155TypedData;
      chainRef?: Eip155ChainRef;
      displayVerifyingContract?: string;
    }>;

// Reject C0 control characters (except tab, LF, CR), DEL, and Unicode BiDi control characters
// so binary payloads or visually reversed text are never shown as readable text.
// biome-ignore lint/suspicious/noControlCharactersInRegex: intentional check for unreadable ASCII control bytes
const DISALLOWED_CONTROL_CHAR = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;
const BIDI_CONTROL_CHAR = /[\u{061C}\u{200E}\u{200F}\u{202A}-\u{202E}\u{2066}-\u{2069}]/u;
const hasDisallowedDisplayChar = (text: string): boolean =>
  DISALLOWED_CONTROL_CHAR.test(text) || BIDI_CONTROL_CHAR.test(text);

const getSignedDomainFields = (typedData: Eip155TypedData): readonly Eip155TypedDataField[] =>
  Object.hasOwn(typedData.types, "EIP712Domain") ? (typedData.types.EIP712Domain ?? []) : [];

export const hasSignedIntegerDomainField = (typedData: Eip155TypedData, name: string): boolean => {
  const field = getSignedDomainFields(typedData).find((entry) => entry.name === name);
  return field !== undefined && Solidity.integerRegex.test(field.type);
};

export const getSignedDomainVerifyingContract = (typedData: Eip155TypedData): Address.Address | undefined => {
  const isAddressField = getSignedDomainFields(typedData).some(
    (entry) => entry.name === "verifyingContract" && entry.type === "address",
  );
  const raw = typedData.domain.verifyingContract;
  if (!isAddressField || typeof raw !== "string") return undefined;
  return parseAddress(raw) ?? undefined;
};

const decodeUtf8 = (message: Eip155PersonalMessage): string | null => {
  if (message.format === "utf8") return message.value;

  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Hex.toBytes(message.value));
  } catch {
    return null;
  }
};

const parseDomainChainRef = (value: Eip155TypedDataValue | undefined): Eip155ChainRef | undefined => {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  if (typeof value === "string" && value.trim() === "") return undefined;

  try {
    const chainId = BigInt(value);
    return isSupportedEip155ChainId(chainId) ? chainRefFromChainId(chainId) : undefined;
  } catch {
    return undefined;
  }
};

/** Classifies an EIP-155 signing payload into its domain-level intent for security checks and UI rendering. */
export const parseEip155SignIntent = ({
  request,
  origin,
}: Readonly<{
  request: Eip155SignRequest;
  origin: string;
}>): Eip155SignIntent => {
  if (request.type === "personalMessage") {
    const decoded = decodeUtf8(request.message);
    if (decoded !== null && !hasDisallowedDisplayChar(decoded)) {
      const siwe = parseSiweMessage(decoded);
      if (siwe !== null) {
        return {
          type: "siwe",
          message: siwe,
          domainMatches: isSiweDomainMatch(siwe, origin),
          addressMatches: siwe.address === request.account.canonicalAddress.toLowerCase(),
          rawMessage: decoded,
        };
      }

      return { type: "textMessage", text: decoded };
    }

    const hex = request.message.format === "hex" ? request.message.value : Hex.fromString(request.message.value);
    return { type: "binaryMessage", hex };
  }

  const chainRef = hasSignedIntegerDomainField(request.typedData, "chainId")
    ? parseDomainChainRef(request.typedData.domain.chainId)
    : undefined;
  const verifyingContract = getSignedDomainVerifyingContract(request.typedData);

  if (verifyingContract !== undefined) {
    const permit = parseEip155Permit(request.typedData, {
      signerAddress: request.account.canonicalAddress,
      verifyingContract,
      ...(chainRef !== undefined ? { chainRef } : {}),
    });
    if (permit !== null) {
      return { type: "permit", permit, typedData: request.typedData };
    }
  }

  const displayVerifyingContract =
    verifyingContract !== undefined ? formatEip155DisplayAddress(verifyingContract) : undefined;

  return {
    type: "typedData",
    typedData: request.typedData,
    ...(chainRef !== undefined ? { chainRef } : {}),
    ...(displayVerifyingContract !== undefined ? { displayVerifyingContract } : {}),
  };
};
