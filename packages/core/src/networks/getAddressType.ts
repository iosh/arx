import type { Address } from "ox/Address";
import { ArxBaseError } from "../errors.js";
import { parseAddress } from "../namespaces/address.js";
import { addressTypeFromCode, type Eip155AddressType } from "../namespaces/eip155/address.js";
import type { Eip155Rpc } from "../namespaces/eip155/rpc.js";
import type { ChainRef } from "./chainRef.js";

export type GetAddressTypeInput = Readonly<{
  namespace: "eip155";
  chainRef: ChainRef;
  address: string;
}>;

export type AddressTypeResult = Readonly<{
  namespace: "eip155";
  type: Eip155AddressType;
}>;

export class InvalidAddressError extends ArxBaseError {
  static readonly code = "network.address_invalid";

  constructor(input: { namespace: string; address: string }) {
    super(`Invalid ${input.namespace} address "${input.address}".`, {
      code: InvalidAddressError.code,
      details: input,
    });
  }
}

export const createGetAddressType = (deps: Readonly<{ eip155Rpc: Pick<Eip155Rpc, "getCode"> }>) => {
  return async (input: GetAddressTypeInput): Promise<AddressTypeResult> => {
    const parsed = parseAddress({ namespace: input.namespace, address: input.address });
    if (parsed === null) {
      throw new InvalidAddressError({ namespace: input.namespace, address: input.address });
    }

    switch (input.namespace) {
      case "eip155": {
        const code = await deps.eip155Rpc.getCode({
          chainRef: input.chainRef,
          address: parsed.canonicalAddress as Address,
        });
        return { namespace: "eip155", type: addressTypeFromCode(code) };
      }
    }
  };
};

export type GetAddressType = ReturnType<typeof createGetAddressType>;
