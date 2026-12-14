import { Link } from "@tanstack/react-router";

import { AssetRowContent } from "@/ui/components/assets/AssetRowContent";
import type { AccountAssetRow } from "@/ui/wallet/assets/useAccountAssets";

export function AssetRow({ row }: Readonly<{ row: AccountAssetRow }>) {
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        to="/wallet/assets/$assetId"
        params={{ assetId: row.assetId }}
        className="grid min-h-14 grid-cols-[2rem_minmax(5rem,1fr)_minmax(0,max-content)] items-center gap-3 px-3.5 py-2 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <AssetRowContent row={row} />
      </Link>
    </li>
  );
}
