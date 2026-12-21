import type { Eip155FeeLevel } from "@arx/core/wallet";

type FeeLevelT = (key: "feeLevelSlow" | "feeLevelStandard" | "feeLevelFast", options: { ns: "transactions" }) => string;

export function formatFeeLevelLabel(level: Eip155FeeLevel, t: FeeLevelT): string {
  switch (level) {
    case "slow":
      return t("feeLevelSlow", { ns: "transactions" });
    case "standard":
      return t("feeLevelStandard", { ns: "transactions" });
    case "fast":
      return t("feeLevelFast", { ns: "transactions" });
  }
}
