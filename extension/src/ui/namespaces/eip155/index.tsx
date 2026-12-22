import { chainRefFromChainId } from "@arx/core/wallet";
import { formatShortHex } from "@/ui/utils/units";

export function EvmNamespaceIcon({ compact = false }: { compact?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={compact ? "flex h-2 shrink-0 gap-0.75 [&>span]:size-2" : "grid size-8 shrink-0 grid-cols-2 gap-0.5"}
    >
      <span className="rounded-full bg-[#627eea]" />
      <span className="rounded-full bg-[#0052ff]" />
      <span className="rounded-full bg-[#12aaff]" />
      <span className="rounded-full bg-[#8247e5]" />
    </span>
  );
}

const addressGroupOffsets = Array.from({ length: 10 }, (_, index) => 2 + index * 4);

export function EvmGroupedAddress({ address }: { address: string }) {
  return (
    <p>
      <span className="sr-only">{address}</span>
      <span
        aria-hidden="true"
        className="grid w-fit grid-cols-5 gap-x-1.5 gap-y-px font-mono text-sm leading-normal text-muted-foreground"
      >
        {addressGroupOffsets.map((offset) => (
          <span key={offset} className={offset === 2 || offset === 38 ? "font-semibold text-foreground" : ""}>
            {address.slice(offset === 2 ? 0 : offset, offset + 4)}
          </span>
        ))}
      </span>
    </p>
  );
}

function EvmCompactAddress({ address }: { address: string }) {
  return <span dir="ltr">{`EVM · ${formatShortHex(address)}`}</span>;
}

export const eip155Ui = {
  labelKey: "common:evmNetworks",
  defaultChainRef: chainRefFromChainId(1n),
  supportsSiteNetworkSwitch: true,
  Icon: EvmNamespaceIcon,
  GroupedAddress: EvmGroupedAddress,
  CompactAddress: EvmCompactAddress,
  shortAddress: formatShortHex,
  privateKeyImport: {
    descriptionKey: "onboarding:importPrivateKeyDescription",
    formatHintKey: "onboarding:privateKeyFormat",
  },
} as const;
