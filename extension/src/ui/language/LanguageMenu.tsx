import { ChevronDown, Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/ui/components/ui/dropdown-menu";
import { setUiLanguage } from "./i18n";
import { UI_LANGUAGE_NAMES, UI_LANGUAGES, type UiLanguage } from "./languages";

export function LanguageMenu() {
  const { t, i18n } = useTranslation();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-9 gap-1.5 rounded-md px-2.5 font-medium text-muted-foreground has-[>svg]:px-2.5"
          aria-label={t("language")}
        >
          <Globe aria-hidden="true" />
          {UI_LANGUAGE_NAMES[i18n.resolvedLanguage as UiLanguage]}
          <ChevronDown aria-hidden="true" className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-45">
        <DropdownMenuRadioGroup value={i18n.resolvedLanguage}>
          {UI_LANGUAGES.map((language) => (
            <DropdownMenuRadioItem
              key={language}
              value={language}
              onSelect={() => setUiLanguage(language)}
              lang={language}
            >
              {UI_LANGUAGE_NAMES[language]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
