import { Address, Siwe } from "ox";
import { z } from "zod";
import { chainRefFromChainId, type Eip155ChainRef, isSupportedEip155ChainId } from "./chainId.js";

export type Eip155SiweMessage = Readonly<{
  scheme?: string;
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

const SIWE_HEADER_SUFFIX = " wants you to sign in with your Ethereum account:";
const ISO_DATE_TIME_SCHEMA = z.iso.datetime({ offset: true });

const parseIsoDate = (value: string): string | null => {
  const isoText = value.toUpperCase();
  return ISO_DATE_TIME_SCHEMA.safeParse(isoText).success ? new Date(isoText).toISOString() : null;
};

const parseStrictChainId = (text: string): bigint | null => {
  try {
    const chainId = BigInt(text);
    return chainId.toString() === text && isSupportedEip155ChainId(chainId) && Number.isSafeInteger(Number(chainId))
      ? chainId
      : null;
  } catch {
    return null;
  }
};

const hasExplicitPort = (authority: string): boolean => {
  const closingBracket = authority.lastIndexOf("]");
  const colonIndex = authority.lastIndexOf(":");
  return colonIndex > closingBracket;
};

const parseAuthorityUrl = (domain: string, protocol = "https:"): URL | null => {
  if (!domain || /[\s/?#\\@]/.test(domain)) return null;

  try {
    const url = new URL(`${protocol}//${domain}`);
    if (url.pathname !== "/" || url.search !== "" || url.hash !== "" || url.username !== "" || url.password !== "") {
      return null;
    }
    return url;
  } catch {
    return null;
  }
};

/**
 * Parses an EIP-4361 (SIWE) message line by line and requires full-text consumption
 * so hidden sandwiched lines or trailing text never pass as SIWE.
 */
export const parseSiweMessage = (text: string): Eip155SiweMessage | null => {
  if (text.includes("\r")) return null;

  const lines = text.split("\n");
  if (lines.length < 8) return null;

  const rawHeader = lines[0];
  const address = lines[1];
  if (
    !rawHeader?.endsWith(SIWE_HEADER_SUFFIX) ||
    !address ||
    !Address.validate(address, { strict: false }) ||
    lines[2] !== ""
  ) {
    return null;
  }

  const authority = rawHeader.slice(0, -SIWE_HEADER_SUFFIX.length);
  const schemeEnd = authority.indexOf("://");
  const scheme = schemeEnd === -1 ? undefined : authority.slice(0, schemeEnd);
  const domain = schemeEnd === -1 ? authority : authority.slice(schemeEnd + 3);
  if (scheme !== undefined && !Siwe.schemeRegex.test(scheme)) return null;
  if (!parseAuthorityUrl(domain)) return null;

  let index = 3;
  let statement: string | undefined;
  const lineAfterBlank = lines[index];
  if (lineAfterBlank === undefined) return null;

  if (lineAfterBlank === "") {
    // EIP-4361 ABNF permits an extra blank line when statement is omitted.
    index += 1;
  } else if (!lineAfterBlank.startsWith("URI: ")) {
    statement = lineAfterBlank;
    if (lines[index + 1] !== "") return null;
    index += 2;
  }

  const consumeField = (prefix: string): string | null => {
    const line = lines[index];
    if (line === undefined || !line.startsWith(prefix)) return null;
    index += 1;
    return line.slice(prefix.length);
  };

  const uri = consumeField("URI: ");
  const version = consumeField("Version: ");
  const chainIdText = consumeField("Chain ID: ");
  const nonce = consumeField("Nonce: ");
  const issuedAtText = consumeField("Issued At: ");
  if (!uri || !Siwe.isUri(uri) || version !== "1" || !chainIdText || !nonce || !Siwe.nonceRegex.test(nonce)) {
    return null;
  }

  const chainId = parseStrictChainId(chainIdText);
  const issuedAt = issuedAtText !== null ? parseIsoDate(issuedAtText) : null;
  if (chainId === null || issuedAt === null) return null;

  const expirationTimeText = consumeField("Expiration Time: ");
  const expirationTime = expirationTimeText !== null ? parseIsoDate(expirationTimeText) : undefined;
  if (expirationTime === null) return null;

  const notBeforeText = consumeField("Not Before: ");
  const notBefore = notBeforeText !== null ? parseIsoDate(notBeforeText) : undefined;
  if (notBefore === null) return null;

  const requestId = consumeField("Request ID: ") ?? undefined;

  let resources: string[] | undefined;
  if (lines[index] === "Resources:") {
    index += 1;
    resources = [];
    while (lines[index]?.startsWith("- ")) {
      const resource = lines[index]?.slice(2) ?? "";
      if (!Siwe.isUri(resource)) return null;
      resources.push(resource);
      index += 1;
    }
  }

  // Reject any leftover lines or trailing text.
  if (index !== lines.length) return null;

  return {
    ...(scheme !== undefined ? { scheme } : {}),
    domain,
    address: address.toLowerCase(),
    ...(statement !== undefined ? { statement } : {}),
    uri,
    version,
    chainId: Number(chainId),
    chainRef: chainRefFromChainId(chainId),
    nonce,
    issuedAt,
    ...(expirationTime !== undefined ? { expirationTime } : {}),
    ...(notBefore !== undefined ? { notBefore } : {}),
    ...(requestId !== undefined ? { requestId } : {}),
    ...(resources !== undefined ? { resources } : {}),
  };
};

/**
 * Matches a SIWE domain (and optional scheme) against the request origin using RFC 3986 rules:
 * hostnames must match (case-insensitive), explicit ports must match, and an explicit scheme must match origin protocol.
 */
export const isSiweDomainMatch = (siwe: Pick<Eip155SiweMessage, "domain" | "scheme">, origin: string): boolean => {
  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }

  if (siwe.scheme !== undefined && `${siwe.scheme.toLowerCase()}:` !== originUrl.protocol.toLowerCase()) {
    return false;
  }

  const domainUrl = parseAuthorityUrl(siwe.domain, originUrl.protocol);
  if (!domainUrl || domainUrl.hostname.toLowerCase() !== originUrl.hostname.toLowerCase()) {
    return false;
  }

  return hasExplicitPort(siwe.domain) ? domainUrl.port === originUrl.port : true;
};
