import type { ChainRef, NetworkRpcConfiguration, WalletApi, WalletApiEvent } from "@arx/core/wallet";
import { ArxBaseError } from "@arx/core/wallet";
import { createInMemoryChannelPair, type InMemoryChannelPair } from "@arx/message-channel/testing";
import { assert, describe, expect, it, vi } from "vitest";
import { createWalletClient, WalletApiError, WalletChannelDisconnectedError } from "./client.js";
import { createWalletHost } from "./host.js";

type GetRpcConfiguration = WalletApi["networks"]["getRpcConfiguration"];
type ApiStub = Readonly<{
  networks: Pick<WalletApi["networks"], "getRpcConfiguration">;
  subscribe?: WalletApi["subscribe"];
}>;

const createTestWalletApi = (overrides: ApiStub): WalletApi =>
  ({
    subscribe: () => () => undefined,
    ...overrides,
  }) as WalletApi;

const firstChainRef = "eip155:1";
const laterChainRef = "eip155:10";
const secondChainRef = "eip155:8453";
const firstConfiguration = { source: "default", endpoints: ["https://first.example"] } as const;
const laterConfiguration = { source: "default", endpoints: ["https://later.example"] } as const;
const secondConfiguration = { source: "default", endpoints: ["https://second.example"] } as const;

const connect = (api: WalletApi): { client: WalletApi; pair: InMemoryChannelPair } => {
  const pair = createInMemoryChannelPair();
  const host = createWalletHost({ api });
  host.attach(pair.right);
  return { client: createWalletClient({ channel: pair.left }), pair };
};

class TestDomainError extends ArxBaseError {
  static readonly code = "test.domain_failure";

  constructor() {
    super("The domain operation failed.", {
      code: TestDomainError.code,
      details: { field: "chainRef" },
      cause: new Error("private cause"),
    });
  }
}

describe("WalletClient and WalletHost", () => {
  it("routes nested methods and matches out-of-order responses independently per channel", async () => {
    const firstResult = Promise.withResolvers<NetworkRpcConfiguration>();
    const results = new Map<ChainRef, NetworkRpcConfiguration>([
      [laterChainRef, laterConfiguration],
      [secondChainRef, secondConfiguration],
    ]);
    const getRpcConfiguration = vi.fn<GetRpcConfiguration>(async (chainRef) => {
      if (chainRef === firstChainRef) return firstResult.promise;
      const result = results.get(chainRef);
      assert(result !== undefined);
      return result;
    });
    const api = createTestWalletApi({ networks: { getRpcConfiguration } });
    const host = createWalletHost({ api });
    const firstPair = createInMemoryChannelPair();
    const secondPair = createInMemoryChannelPair();
    host.attach(firstPair.right);
    host.attach(secondPair.right);
    const first = createWalletClient({ channel: firstPair.left });
    const second = createWalletClient({ channel: secondPair.left });

    expect((first as unknown as { then?: unknown }).then).toBeUndefined();
    const pendingFirst = first.networks.getRpcConfiguration(firstChainRef);
    await expect(
      Promise.all([
        first.networks.getRpcConfiguration(laterChainRef),
        second.networks.getRpcConfiguration(secondChainRef),
      ]),
    ).resolves.toEqual([laterConfiguration, secondConfiguration]);
    firstResult.resolve(firstConfiguration);
    await expect(pendingFirst).resolves.toEqual(firstConfiguration);

    firstPair.disconnect();
    secondPair.disconnect();
  });

  it("serializes domain errors and hides unexpected error details", async () => {
    const getRpcConfiguration = vi.fn<GetRpcConfiguration>(async (chainRef) => {
      if (chainRef === firstChainRef) {
        throw new TestDomainError();
      }

      throw new Error("private unexpected detail");
    });
    const { client, pair } = connect(createTestWalletApi({ networks: { getRpcConfiguration } }));
    const sent = vi.spyOn(pair.right, "send");

    const domainFailure = await client.networks.getRpcConfiguration(firstChainRef).catch((error: unknown) => error);
    expect(domainFailure).toBeInstanceOf(WalletApiError);
    expect(domainFailure).toMatchObject({
      code: TestDomainError.code,
      message: "The domain operation failed.",
      details: { field: "chainRef" },
    });

    const unexpectedFailure = await client.networks.getRpcConfiguration(laterChainRef).catch((error: unknown) => error);
    expect(unexpectedFailure).toMatchObject({
      code: "wallet_api.internal_error",
      message: "Wallet operation failed.",
    });
    expect(sent.mock.calls).toEqual([
      [
        {
          type: "failure",
          id: expect.any(Number),
          error: {
            code: TestDomainError.code,
            message: "The domain operation failed.",
            details: { field: "chainRef" },
          },
        },
      ],
      [
        {
          type: "failure",
          id: expect.any(Number),
          error: {
            code: "wallet_api.internal_error",
            message: "Wallet operation failed.",
          },
        },
      ],
    ]);

    pair.disconnect();
  });

  it("keeps subscribe local, rejects unknown methods, and fans out events", async () => {
    let publishEvent: ((event: WalletApiEvent) => void) | undefined;
    const subscribe = vi.fn((listener: (event: WalletApiEvent) => void) => {
      publishEvent = listener;
      return () => undefined;
    });
    const api = createTestWalletApi({ subscribe, networks: { getRpcConfiguration: vi.fn<GetRpcConfiguration>() } });
    const host = createWalletHost({ api });
    const firstPair = createInMemoryChannelPair();
    const secondPair = createInMemoryChannelPair();
    host.attach(firstPair.right);
    host.attach(secondPair.right);
    const first = createWalletClient({ channel: firstPair.left });
    const second = createWalletClient({ channel: secondPair.left });
    const firstListener = vi.fn();
    const secondListener = vi.fn();

    first.subscribe(firstListener);
    second.subscribe(secondListener);
    expect(subscribe).toHaveBeenCalledOnce();

    const event = { type: "walletStatusChanged", status: "locked" } as const;
    publishEvent?.(event);
    expect(firstListener).toHaveBeenCalledWith(event);
    expect(secondListener).toHaveBeenCalledWith(event);

    const unknownMethod = (first as unknown as { missing(): Promise<unknown> }).missing();
    await expect(unknownMethod).rejects.toMatchObject({ code: "wallet_api.method_not_found" });

    firstPair.disconnect();
    firstListener.mockClear();
    secondListener.mockClear();
    publishEvent?.(event);
    expect(firstListener).not.toHaveBeenCalled();
    expect(secondListener).toHaveBeenCalledWith(event);
    secondPair.disconnect();
  });

  it("rejects pending and future calls on disconnect and drops late results", async () => {
    const command = Promise.withResolvers<NetworkRpcConfiguration>();
    const getRpcConfiguration = vi.fn<GetRpcConfiguration>(() => command.promise);
    const { client, pair } = connect(createTestWalletApi({ networks: { getRpcConfiguration } }));
    const sent = vi.spyOn(pair.right, "send");

    const pending = client.networks.getRpcConfiguration(firstChainRef);

    pair.disconnect();
    await expect(pending).rejects.toBeInstanceOf(WalletChannelDisconnectedError);
    await expect(client.networks.getRpcConfiguration(laterChainRef)).rejects.toBeInstanceOf(
      WalletChannelDisconnectedError,
    );

    command.resolve(firstConfiguration);
    await command.promise;
    expect(sent).not.toHaveBeenCalled();
  });

  it("rejects a failed send before the port disconnect notification rejects other pending requests", async () => {
    const firstResult = Promise.withResolvers<NetworkRpcConfiguration>();
    const getRpcConfiguration = vi.fn<GetRpcConfiguration>(() => firstResult.promise);
    const { client, pair } = connect(createTestWalletApi({ networks: { getRpcConfiguration } }));
    const first = client.networks.getRpcConfiguration(firstChainRef);
    const cancelledFirst = expect(first).rejects.toBeInstanceOf(WalletChannelDisconnectedError);
    const sendError = new Error("Attempting to use a disconnected port");
    vi.spyOn(pair.left, "send").mockImplementationOnce(() => {
      throw sendError;
    });

    await expect(client.networks.getRpcConfiguration(laterChainRef)).rejects.toBe(sendError);
    pair.disconnect();
    await cancelledFirst;
    await expect(client.networks.getRpcConfiguration(secondChainRef)).rejects.toBeInstanceOf(
      WalletChannelDisconnectedError,
    );
    firstResult.resolve(firstConfiguration);
    await firstResult.promise;
    expect(getRpcConfiguration).toHaveBeenCalledOnce();
  });
});
