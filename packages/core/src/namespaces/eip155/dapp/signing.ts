import { type Address, Hex, Signature } from "ox";
import type { DappConnections } from "../../../dappConnections/DappConnections.js";
import { defineDappMethod, invalidDappParams } from "../../../dappConnections/defineDappMethod.js";
import { RpcUnauthorizedError } from "../../../dappConnections/errors.js";
import type { DappRequestMethod } from "../../../dappConnections/requestTypes.js";
import type { ChainRef } from "../../../networks/chainRef.js";
import type { DappAuthorization } from "../../../permissions/createDappAuthorization.js";
import { isAccountSigningUnavailableError } from "../../../wallet/accountKeys.js";
import type { Eip155AccountSigning } from "../accountSigning.js";
import { accountIdFromAddress } from "../accounts.js";
import { chainIdFromChainRef } from "../chainId.js";
import { EIP155_NAMESPACE } from "../constants.js";
import { type Eip155SignPayload, type Eip155SignRequest, parseEip155SignIntent } from "../signingRequest.js";
import { type AuthorizedAccountDependencies, getAuthorizedAccount } from "./authorizedAccount.js";
import { decodePersonalSignParams, personalMessageDigest } from "./personalSign.js";
import { decodeSignTypedDataV4Params } from "./typedData.js";

type CreateEip155DappSigningHandlersOptions = AuthorizedAccountDependencies &
  Readonly<{
    dappConnections: Pick<DappConnections, "getConnectionState">;
    requestApproval: DappAuthorization["requestApproval"];
    accountSigning: Eip155AccountSigning;
  }>;

export const createEip155DappSigningHandlers = (
  options: CreateEip155DappSigningHandlersOptions,
): Readonly<{
  personalSign: DappRequestMethod;
  signTypedDataV4: DappRequestMethod;
}> => {
  const approveAndSign = async (input: {
    origin: string;
    chainRef: ChainRef;
    address: Address.Address;
    payload: Eip155SignPayload;
    digest: Hex.Hex;
    domainChainId?: bigint;
  }): Promise<Hex.Hex> => {
    const account = getAuthorizedAccount(options, input);
    const request: Eip155SignRequest = { account, ...input.payload };
    await options.requestApproval({
      type: "sign",
      namespace: EIP155_NAMESPACE,
      origin: input.origin,
      accountId: account.accountId,
      request,
    });

    const activeChainRef = options.dappConnections.getConnectionState({
      origin: input.origin,
      namespace: EIP155_NAMESPACE,
    }).chainRef;

    getAuthorizedAccount(options, { ...input, chainRef: activeChainRef });

    if (input.domainChainId !== undefined && input.domainChainId !== chainIdFromChainRef(activeChainRef)) {
      throw invalidDappParams("eth_signTypedData_v4", "domain.chainId must match the active chain.");
    }

    if (request.type === "personalMessage") {
      const intent = parseEip155SignIntent({ request, origin: input.origin });
      if (intent.type === "siwe" && !intent.domainMatches) {
        throw invalidDappParams("personal_sign", "SIWE domain does not match request origin.");
      }
    }

    try {
      const signature = await options.accountSigning.signDigest({
        accountId: account.accountId,
        digest: Hex.toBytes(input.digest),
      });
      return Signature.toHex({
        r: Hex.fromNumber(signature.r, { size: 32 }),
        s: Hex.fromNumber(signature.s, { size: 32 }),
        yParity: signature.yParity,
      });
    } catch (error) {
      if (isAccountSigningUnavailableError(error)) throw new RpcUnauthorizedError();
      throw error;
    }
  };

  return {
    personalSign: defineDappMethod({
      decode: decodePersonalSignParams,
      execute: ({ origin, chainRef, params }) =>
        approveAndSign({
          origin,
          chainRef,
          address: params.address,
          payload: { type: "personalMessage", message: params.message },
          digest: personalMessageDigest(params.message),
        }),
    }),
    signTypedDataV4: defineDappMethod({
      decode: decodeSignTypedDataV4Params,
      execute: ({ origin, chainRef, params }) => {
        if (params.domainChainId !== undefined && params.domainChainId !== chainIdFromChainRef(chainRef)) {
          throw invalidDappParams("eth_signTypedData_v4", "domain.chainId must match the active chain.");
        }

        if (
          params.verifyingContract !== undefined &&
          options.accounts.getAccount(accountIdFromAddress(params.verifyingContract)) !== null
        ) {
          throw invalidDappParams("eth_signTypedData_v4", "domain.verifyingContract cannot be an internal account.");
        }

        return approveAndSign({
          origin,
          chainRef,
          address: params.address,
          payload: { type: "typedData", typedData: params.typedData },
          digest: params.digest,
          ...(params.domainChainId !== undefined ? { domainChainId: params.domainChainId } : {}),
        });
      },
    }),
  };
};
