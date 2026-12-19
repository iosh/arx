import { z } from "zod";
import {
  AccountHiddenSelectionError,
  AccountNamespaceMismatchError,
  AccountNotFoundError,
} from "../../../accounts/errors.js";
import type { DappConnections } from "../../../dappConnections/DappConnections.js";
import { decodeNoParams, defineDappMethod } from "../../../dappConnections/defineDappMethod.js";
import { RpcUnauthorizedError } from "../../../dappConnections/errors.js";
import type { DappRequestMethod } from "../../../dappConnections/requestTypes.js";
import type { DappAuthorization } from "../../../permissions/createDappAuthorization.js";
import { PermissionAccountAccessUnavailableError } from "../../../permissions/errors.js";
import type { DappScope } from "../../../permissions/scope.js";
import { WalletLockedError } from "../../../wallet/errors.js";
import { EIP155_NAMESPACE } from "../constants.js";
import { buildEip2255Permissions } from "./permissionResponse.js";

type CreateEip155DappAccountHandlersOptions = Readonly<{
  dappConnections: Pick<DappConnections, "getConnectionState">;
  dappAuthorization: Pick<DappAuthorization, "requestAccounts" | "requestAccountPermission"> &
    Readonly<{ permissions: Pick<DappAuthorization["permissions"], "revoke"> }>;
}>;

const EIP155_ACCOUNT_PERMISSION_PARAMS_SCHEMA = z.tuple([
  z.strictObject({
    eth_accounts: z.record(z.string(), z.unknown()),
  }),
]);

const decodeAccountPermissionRequest = (params: unknown): undefined => {
  EIP155_ACCOUNT_PERMISSION_PARAMS_SCHEMA.parse(params);
  return undefined;
};

const eip155ConnectionScope = (origin: string): DappScope => ({
  origin,
  namespace: EIP155_NAMESPACE,
});

const throwAccountRequestError = (error: unknown): never => {
  if (
    error instanceof PermissionAccountAccessUnavailableError ||
    error instanceof WalletLockedError ||
    error instanceof AccountNotFoundError ||
    error instanceof AccountNamespaceMismatchError ||
    error instanceof AccountHiddenSelectionError
  ) {
    throw new RpcUnauthorizedError();
  }
  throw error;
};

export const createEip155DappAccountHandlers = (
  options: CreateEip155DappAccountHandlersOptions,
): Readonly<{
  getAccounts: DappRequestMethod;
  requestAccounts: DappRequestMethod;
  getPermissions: DappRequestMethod;
  requestPermissions: DappRequestMethod;
  revokePermissions: DappRequestMethod;
}> => {
  const getAccounts = (origin: string): readonly string[] =>
    options.dappConnections.getConnectionState(eip155ConnectionScope(origin)).accounts;

  const getPermissions = (origin: string) =>
    buildEip2255Permissions({
      origin,
      accountAddresses: getAccounts(origin),
    });

  return {
    getAccounts: defineDappMethod({
      decode: decodeNoParams,
      execute: async ({ origin }) => getAccounts(origin),
    }),
    requestAccounts: defineDappMethod({
      decode: decodeNoParams,
      execute: ({ origin }) =>
        options.dappAuthorization.requestAccounts(eip155ConnectionScope(origin)).catch(throwAccountRequestError),
    }),
    getPermissions: defineDappMethod({
      decode: decodeNoParams,
      execute: async ({ origin }) => getPermissions(origin),
    }),
    requestPermissions: defineDappMethod({
      decode: decodeAccountPermissionRequest,
      execute: async ({ origin }) => {
        const accountAddresses = await options.dappAuthorization
          .requestAccountPermission(eip155ConnectionScope(origin))
          .catch(throwAccountRequestError);
        return buildEip2255Permissions({ origin, accountAddresses });
      },
    }),
    revokePermissions: defineDappMethod({
      decode: decodeAccountPermissionRequest,
      execute: async ({ origin }) => {
        await options.dappAuthorization.permissions.revoke(eip155ConnectionScope(origin));
        return null;
      },
    }),
  };
};
