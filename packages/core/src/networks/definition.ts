import type { BlockExplorer, ChainDefinition, NativeCurrency } from "./types.js";

export const cloneChainDefinition = (definition: ChainDefinition): ChainDefinition => ({
  chainRef: definition.chainRef,
  name: definition.name,
  nativeCurrency: {
    name: definition.nativeCurrency.name,
    symbol: definition.nativeCurrency.symbol,
    decimals: definition.nativeCurrency.decimals,
  },
  ...(definition.isTestnet !== undefined ? { isTestnet: definition.isTestnet } : {}),
  ...(definition.blockExplorers
    ? {
        blockExplorers: definition.blockExplorers.map((explorer) => ({
          url: explorer.url,
          ...(explorer.name !== undefined ? { name: explorer.name } : {}),
        })),
      }
    : {}),
  ...(definition.iconUrl !== undefined ? { iconUrl: definition.iconUrl } : {}),
});

const isSameNativeCurrency = (previous: NativeCurrency, next: NativeCurrency): boolean =>
  previous.name === next.name && previous.symbol === next.symbol && previous.decimals === next.decimals;

const isSameBlockExplorer = (previous: BlockExplorer, next: BlockExplorer): boolean =>
  previous.url === next.url && previous.name === next.name;

export const isSameChainDefinition = (previous: ChainDefinition, next: ChainDefinition): boolean => {
  if (
    previous.chainRef !== next.chainRef ||
    previous.name !== next.name ||
    previous.isTestnet !== next.isTestnet ||
    previous.iconUrl !== next.iconUrl ||
    !isSameNativeCurrency(previous.nativeCurrency, next.nativeCurrency)
  ) {
    return false;
  }

  const previousExplorers = previous.blockExplorers;
  const nextExplorers = next.blockExplorers;
  if (!previousExplorers || !nextExplorers) return previousExplorers === nextExplorers;
  if (previousExplorers.length !== nextExplorers.length) return false;

  return previousExplorers.every((explorer, index) => {
    const nextExplorer = nextExplorers[index];
    return nextExplorer !== undefined && isSameBlockExplorer(explorer, nextExplorer);
  });
};
