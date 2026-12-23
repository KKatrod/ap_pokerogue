/** Display of a list of biomes to choose from (next biome with the Map, Teleport of Archipelakazam) */
import { settings } from "#app/global-settings-manager";
import { getTypeDamageMultiplierColor } from "#data/type";
import { TextStyle } from "#enums/text-style";
import { TypeHints } from "#enums/type-hints";
import { getTextColor } from "#ui/text";
import type { BiomeChoiceHint } from "./ap-tracker";

/**
 * Name of a biome in the biome choice. Green: never visited, red: all its checks are done, usual color: visited, with
 * checks left. In italics: offered only thanks to the Fly Ticket.
 */
export function formatBiomeChoice(name: string, hint: BiomeChoiceHint | undefined, flyOnly = false): string {
  const label = flyOnly ? `[i]${name}[/i]` : name;
  switch (hint) {
    case "new": {
      const highContrast = settings.display.typeHintsMode === TypeHints.HIGH_CONTRAST;
      return `[color=${getTypeDamageMultiplierColor(2, "offense", highContrast)}]${label}[/color]`;
    }
    case "done":
      return `[color=${getTextColor(TextStyle.MOVE_PP_EMPTY)}]${label}[/color]`;
    default:
      return label;
  }
}
