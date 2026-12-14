import type { Eip155FeeLevel } from "@arx/core/wallet";
import type { TFunction } from "i18next";

export function formatFeeLevelLabel(level: Eip155FeeLevel, t: TFunction<["wallet", "common"]>): string {
  switch (level) {
    case "slow":
      return t("feeLevelSlow");
    case "standard":
      return t("feeLevelStandard");
    case "fast":
      return t("feeLevelFast");
  }
}
