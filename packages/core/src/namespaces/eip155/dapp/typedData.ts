import { type Address, Hex, Solidity, TypedData } from "ox";
import { z } from "zod";
import { invalidDappParams, invalidDappParamsFromZod } from "../../../dappConnections/defineDappMethod.js";
import { RpcInvalidParamsError } from "../../../dappConnections/errors.js";
import { parseAddress } from "../address.js";
import type { Eip155TypedData, Eip155TypedDataField, Eip155TypedDataValue } from "../signingRequest.js";
import { addHexPrefix } from "./hexPrefix.js";

const TYPED_DATA_FIELD_SCHEMA = z.strictObject({
  name: z.string().min(1),
  type: z.string().min(1),
});

const TYPED_DATA_SCHEMA: z.ZodType<Eip155TypedData> = z.strictObject({
  types: z.record(z.string(), z.array(TYPED_DATA_FIELD_SCHEMA)),
  primaryType: z.string().min(1),
  domain: z.record(z.string(), z.json()),
  message: z.record(z.string(), z.json()),
});

export const decodeSignTypedDataV4Params = (params: unknown, method: string) => {
  if (!Array.isArray(params) || params.length !== 2) {
    throw invalidDappParams(method, "expected exactly an address and typed data payload.");
  }

  const [inputAddress, data] = params;
  const address = typeof inputAddress === "string" ? parseAddress(addHexPrefix(inputAddress)) : null;
  if (address === null) {
    throw invalidDappParams(method, "expected a valid EIP-155 account address.");
  }

  return { address, ...decodeTypedData(data, method) };
};

function decodeTypedData(value: unknown, method: string) {
  const parsed = TYPED_DATA_SCHEMA.safeParse(parseTypedDataJson(value, method));
  if (!parsed.success) throw invalidDappParamsFromZod(method, parsed.error, "typedData");

  try {
    const projected = projectTypedDataForSigning(parsed.data, method);
    const domainFields = projected.types.EIP712Domain ?? [];
    const domainChainId = hasIntegerDomainField(domainFields, "chainId")
      ? decodeDomainChainId(projected.domain.chainId, method)
      : undefined;
    const verifyingContract = decodeDomainVerifyingContract(projected.domain.verifyingContract, domainFields);
    const signedData = normalizeDomainForSigning(projected, verifyingContract);

    const digest = TypedData.getSignPayload({
      ...signedData,
      domain: domainChainId === undefined ? signedData.domain : { ...signedData.domain, chainId: domainChainId },
    });

    // Approval data crosses a JSON channel; signing uses bigint, while display uses decimal text.
    const typedData = withDecimalChainId(signedData, domainChainId);
    return { typedData, domainChainId, verifyingContract, digest };
  } catch (error) {
    if (error instanceof RpcInvalidParamsError) throw error;
    throw invalidTypedData(method);
  }
}

function hasIntegerDomainField(domainFields: readonly Eip155TypedDataField[], name: string): boolean {
  const field = domainFields.find((entry) => entry.name === name);
  return field !== undefined && Solidity.integerRegex.test(field.type);
}

function decodeDomainVerifyingContract(
  value: Eip155TypedDataValue | undefined,
  domainFields: readonly Eip155TypedDataField[],
): Address.Address | undefined {
  const isAddressField = domainFields.some((entry) => entry.name === "verifyingContract" && entry.type === "address");
  if (!isAddressField || typeof value !== "string") return undefined;
  return parseAddress(value) ?? undefined;
}

function normalizeDomainForSigning(
  typedData: Eip155TypedData,
  verifyingContract: Address.Address | undefined,
): Eip155TypedData {
  const raw = typedData.domain.verifyingContract;
  if (verifyingContract === undefined || typeof raw !== "string" || !raw.startsWith("0X")) return typedData;

  return {
    ...typedData,
    domain: {
      ...typedData.domain,
      verifyingContract: `0x${raw.slice(2)}`,
    },
  };
}

function parseTypedDataJson(value: unknown, method: string): unknown {
  if (typeof value !== "string") return value;

  try {
    return JSON.parse(value) as unknown;
  } catch {
    throw invalidDappParams(method, "typed data must be valid JSON.");
  }
}

function decodeDomainChainId(value: Eip155TypedDataValue | undefined, method: string): bigint | undefined {
  if (value === undefined) return undefined;

  if (typeof value === "number") {
    if (Number.isSafeInteger(value) && value >= 0) return BigInt(value);
    throw invalidDappParams(method, "domain.chainId must be a non-negative safe integer or integer string.");
  }

  if (typeof value !== "string") {
    throw invalidDappParams(method, "domain.chainId must be a non-negative integer.");
  }

  const normalizedHex = value.startsWith("0X") ? `0x${value.slice(2)}` : value;
  if (normalizedHex !== "0x" && Hex.validate(normalizedHex, { strict: true })) return BigInt(normalizedHex);

  const decimalChainId = parseDecimalChainId(value);
  if (decimalChainId !== undefined) return decimalChainId;

  throw invalidDappParams(method, "domain.chainId must be a non-negative integer.");
}

function parseDecimalChainId(value: string): bigint | undefined {
  try {
    const chainId = BigInt(value);
    return chainId >= 0n && `${chainId}` === value ? chainId : undefined;
  } catch {
    return undefined;
  }
}

function withDecimalChainId(typedData: Eip155TypedData, chainId: bigint | undefined): Eip155TypedData {
  if (chainId === undefined) return typedData;

  return {
    ...typedData,
    domain: {
      ...typedData.domain,
      chainId: `${chainId}`,
    },
  };
}

const isTypedDataRecord = (value: Eip155TypedDataValue): value is Readonly<Record<string, Eip155TypedDataValue>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Properties outside the EIP-712 type graph are not signed, so omit them from the approval payload.
function projectTypedDataForSigning(typedData: Eip155TypedData, method: string): Eip155TypedData {
  const { types } = typedData;
  const fieldsFor = (type: string): readonly Eip155TypedDataField[] | undefined =>
    Object.hasOwn(types, type) ? types[type] : undefined;

  function projectValue(value: Eip155TypedDataValue, type: string): Eip155TypedDataValue {
    const arrayType = Solidity.arrayRegex.exec(type);
    if (arrayType) {
      const itemType = arrayType[1];
      const fixedLength = arrayType[2];
      if (!itemType || fixedLength === undefined || !Array.isArray(value)) throw invalidTypedData(method);
      if (fixedLength !== "" && BigInt(value.length) !== BigInt(fixedLength)) throw invalidTypedData(method);

      return value.map((item) => projectValue(item, itemType));
    }

    const fields = fieldsFor(type);
    if (!fields) return value;
    if (!isTypedDataRecord(value)) throw invalidTypedData(method);

    return projectFields(value, fields);
  }

  function projectFields(
    values: Readonly<Record<string, Eip155TypedDataValue>>,
    fields: readonly Eip155TypedDataField[],
  ): Readonly<Record<string, Eip155TypedDataValue>> {
    const seen = new Set<string>();
    return Object.fromEntries(
      fields.map((field) => {
        if (seen.has(field.name) || !Object.hasOwn(values, field.name)) throw invalidTypedData(method);
        seen.add(field.name);
        return [field.name, projectValue(values[field.name] as Eip155TypedDataValue, field.type)];
      }),
    );
  }

  const messageFields = fieldsFor(typedData.primaryType);
  if (!messageFields) throw invalidTypedData(method);

  const domainFields = fieldsFor("EIP712Domain");
  if (!domainFields) {
    throw invalidDappParams(method, "types.EIP712Domain must explicitly declare the signed domain fields.");
  }

  return {
    types,
    primaryType: typedData.primaryType,
    domain: projectFields(typedData.domain, domainFields),
    // Ox omits the message hash when the primary type is EIP712Domain.
    message: typedData.primaryType === "EIP712Domain" ? {} : projectFields(typedData.message, messageFields),
  };
}

function invalidTypedData(method: string): RpcInvalidParamsError {
  return invalidDappParams(method, "typed data does not conform to EIP-712.");
}
