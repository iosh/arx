import { Siwe } from "ox";
import { chainRefFromChainId, type Eip155ChainRef, isSupportedEip155ChainId } from "./chainId.js";

export type Eip155SiweMessage = Readonly<{
  domain: string;
  address: string;
  statement?: string;
  uri: string;
  version: string;
  chainId: number;
  chainRef: Eip155ChainRef;
  nonce: string;
  issuedAt: string;
  expirationTime?: string;
  notBefore?: string;
  requestId?: string;
  resources?: readonly string[];
}>;

const formatValidIsoDate = (date: Date | undefined): string | undefined =>
  date !== undefined && !Number.isNaN(date.getTime()) ? date.toISOString() : undefined;

const hasExplicitPort = (authority: string): boolean => {
  const closingBracket = authority.lastIndexOf("]");
  const colonIndex = authority.lastIndexOf(":");
  return colonIndex > closingBracket;
};

/** Parses an EIP-4361 (SIWE) message string into JSON-safe fields, or null if not a valid SIWE message. */
export const parseSiweMessage = (text: string): Eip155SiweMessage | null => {
  const parsed = Siwe.parseMessage(text);
  const issuedAt = formatValidIsoDate(parsed.issuedAt);
  if (
    !parsed.domain ||
    !parsed.address ||
    !parsed.uri ||
    !parsed.version ||
    !parsed.nonce ||
    !issuedAt ||
    parsed.chainId === undefined ||
    !Number.isSafeInteger(parsed.chainId) ||
    !isSupportedEip155ChainId(BigInt(parsed.chainId))
  ) {
    return null;
  }

  const expirationTime = formatValidIsoDate(parsed.expirationTime);
  const notBefore = formatValidIsoDate(parsed.notBefore);

  return {
    domain: parsed.domain,
    address: parsed.address,
    ...(parsed.statement !== undefined ? { statement: parsed.statement } : {}),
    uri: parsed.uri,
    version: parsed.version,
    chainId: parsed.chainId,
    chainRef: chainRefFromChainId(BigInt(parsed.chainId)),
    nonce: parsed.nonce,
    issuedAt,
    ...(expirationTime !== undefined ? { expirationTime } : {}),
    ...(notBefore !== undefined ? { notBefore } : {}),
    ...(parsed.requestId !== undefined ? { requestId: parsed.requestId } : {}),
    ...(parsed.resources !== undefined ? { resources: parsed.resources } : {}),
  };
};

/**
 * Matches a SIWE domain against the request origin using RFC 3986 authority rules:
 * hostnames must match (case-insensitive), and an explicit port in the SIWE domain must match the origin port.
 */
export const isSiweDomainMatch = (siweDomain: string, origin: string): boolean => {
  if (!siweDomain || /[\s/?#\\@]/.test(siweDomain)) return false;

  let originUrl: URL;
  let domainUrl: URL;
  try {
    originUrl = new URL(origin);
    domainUrl = new URL(`${originUrl.protocol}//${siweDomain}`);
  } catch {
    return false;
  }

  if (
    domainUrl.pathname !== "/" ||
    domainUrl.search !== "" ||
    domainUrl.hash !== "" ||
    domainUrl.username !== "" ||
    domainUrl.password !== ""
  ) {
    return false;
  }

  if (domainUrl.hostname.toLowerCase() !== originUrl.hostname.toLowerCase()) {
    return false;
  }

  return hasExplicitPort(siweDomain) ? domainUrl.port === originUrl.port : true;
};
