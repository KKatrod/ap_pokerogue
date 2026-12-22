import { apText } from "#app/archipelago/ap-messages";
import { type BiomeChoiceHint, getBiomeChoiceHints } from "#app/archipelago/ap-tracker";
import { archipelago } from "#app/archipelago/archipelago";
import { timedEventManager } from "#app/global-event-manager";
import { globalScene } from "#app/global-scene";
import { settings } from "#app/global-settings-manager";
import { getDailyForcedBiomes } from "#data/daily-seed/daily-run";
import { allBiomes } from "#data/data-lists";
import { getTypeDamageMultiplierColor } from "#data/type";
import { BiomeId } from "#enums/biome-id";
import { ChallengeType } from "#enums/challenge-type";
import { TextStyle } from "#enums/text-style";
import { TypeHints } from "#enums/type-hints";
import { UiMode } from "#enums/ui-mode";
import { MapModifier, MoneyInterestModifier } from "#modifiers/modifier";
import { BattlePhase } from "#phases/battle-phase";
import type { BiomeLinks } from "#types/biomes";
import type { OptionSelectItem, OptionSelectModeConfig } from "#types/ui-types";
import { getTextColor } from "#ui/text";
import { applyChallenges } from "#utils/challenge-utils";
import { BooleanHolder, getBiomeName, randSeedInt, randSeedItem } from "#utils/common";
import { enumValueToKey } from "#utils/enums";

export class SelectBiomePhase extends BattlePhase {
  public readonly phaseName = "SelectBiomePhase";

  public override start(): void {
    super.start();

    globalScene.resetSeed();

    const gameMode = globalScene.gameMode;
    const currentBiome = globalScene.arena.biomeId;
    const currentWaveIndex = globalScene.currentBattle.waveIndex;
    const nextWaveIndex = currentWaveIndex + 1;

    if (
      (gameMode.isClassic && gameMode.isWaveFinal(nextWaveIndex + 9))
      || (gameMode.isDaily && gameMode.isWaveFinal(nextWaveIndex))
      || (gameMode.hasShortBiomes && !(nextWaveIndex % 50))
    ) {
      this.setNextBiomeAndEnd(BiomeId.END);
      return;
    }

    // TODO: remove filter once same biome transitions are properly implemented
    const forcedBiomes = getDailyForcedBiomes()?.filter(b => b !== currentBiome);
    if (forcedBiomes != null && forcedBiomes.length === 1) {
      this.setNextBiomeAndEnd(forcedBiomes[0]);
      return;
    }

    if (gameMode.hasRandomBiomes) {
      this.setNextBiomeAndEnd(this.generateNextBiome(nextWaveIndex));
      return;
    }

    // Archipelago Biome Sanity: the links of the place of the biome map holding the current biome, towards the
    // biomes placed at the linked places
    const place = gameMode.isArchipelago ? archipelago.getBiomePlace(currentBiome) : currentBiome;
    // Archipelago Endless: the End leads nowhere, the run goes on from the Town
    const biomeLinks: BiomeLinks =
      gameMode.isArchipelagoEndless && place === BiomeId.END ? [BiomeId.TOWN] : allBiomes.get(place).biomeLinks;
    const eventBiomeLinks = timedEventManager.getEventBiomeLinks(place);
    const allBiomeLinks: BiomeLinks = gameMode.isArchipelago
      ? archipelago.mapBiomeLinks([...biomeLinks, ...eventBiomeLinks])
      : [...biomeLinks, ...eventBiomeLinks];

    // Archipelago Fly Ticket: with the Map, the biomes already visited are added to the choices
    const hasMap = !!globalScene.findModifier(m => m instanceof MapModifier);
    const flyBiomes = gameMode.isArchipelago && hasMap ? archipelago.getFlyTicketBiomes(currentBiome) : [];

    // Archipelago with Biome Passes: only the unlocked biomes may be chosen, the Town otherwise
    if (gameMode.isArchipelago && archipelago.isBiomePassesEnabled()) {
      const links =
        allBiomeLinks.length === 1 ? allBiomeLinks : allBiomeLinks.filter(b => !Array.isArray(b) || !randSeedInt(b[1]));
      this.selectArchipelagoBiome(
        links.map(b => (Array.isArray(b) ? b[0] : b)),
        flyBiomes,
      );
      return;
    }
    if (flyBiomes.length > 0) {
      const links =
        allBiomeLinks.length === 1 ? allBiomeLinks : allBiomeLinks.filter(b => !Array.isArray(b) || !randSeedInt(b[1]));
      const biomes = links.map(b => (Array.isArray(b) ? b[0] : b));
      const flyOnly = flyBiomes.filter(b => !biomes.includes(b));
      this.showBiomeChoices([...biomes, ...flyOnly], flyOnly);
      return;
    }
    if (allBiomeLinks.length > 1 || (forcedBiomes != null && forcedBiomes.length > 1)) {
      const biomes: BiomeId[] =
        forcedBiomes != null && forcedBiomes.length > 1
          ? forcedBiomes
          : allBiomeLinks.filter(b => !Array.isArray(b) || !randSeedInt(b[1])).map(b => (Array.isArray(b) ? b[0] : b));

      if (biomes.length > 1 && gameMode.isArchipelago && globalScene.findModifier(m => m instanceof MapModifier)) {
        // Archipelago: the biome names tell what is left to find there
        this.showBiomeChoices(biomes);
      } else if (biomes.length > 1 && globalScene.findModifier(m => m instanceof MapModifier)) {
        const biomeSelectItems = biomes.map(b => {
          return {
            label: getBiomeName(b),
            handler: () => {
              globalScene.ui.setMode(UiMode.MESSAGE);
              this.setNextBiomeAndEnd(b);
              return true;
            },
          } satisfies OptionSelectItem as OptionSelectItem;
        });
        const optionSelectConfig: OptionSelectModeConfig = {
          options: biomeSelectItems,
          blockCancelButton: true,
          inputDelay: 1000,
          yOffset: 48,
        };
        globalScene.ui.setMode(UiMode.OPTION_SELECT, optionSelectConfig);
      } else {
        this.setNextBiomeAndEnd(randSeedItem(biomes));
      }
      return;
    }

    if (allBiomeLinks.length === 1) {
      if (Array.isArray(allBiomeLinks[0])) {
        console.warn(
          "Biomes with a link to a single other biome should not have a weight assigned to the link.\n",
          "Biome:",
          enumValueToKey(BiomeId, allBiomes.get(currentBiome).biomeId),
          "| Links:",
          allBiomeLinks,
        );
        // @ts-expect-error: failsafe for invalid biome links structure
        allBiomeLinks[0] = allBiomeLinks[0][0];
      }
      this.setNextBiomeAndEnd(allBiomeLinks[0] as BiomeId);
      return;
    }

    this.setNextBiomeAndEnd(this.generateNextBiome(nextWaveIndex));
  }

  /**
   * Archipelago with Biome Passes: picks the next biome among the unlocked ones. Without any, the player goes back
   * to the Town; with a Map, the Town is always one of the choices.
   */
  private selectArchipelagoBiome(links: BiomeId[], flyBiomes: BiomeId[] = []): void {
    const unlocked = links.filter(b => archipelago.hasBiomePass(b));
    const hasMap = !!globalScene.findModifier(m => m instanceof MapModifier);
    const choices = hasMap && !unlocked.includes(BiomeId.TOWN) ? [...unlocked, BiomeId.TOWN] : unlocked;
    // Fly Ticket (with the Map): the biomes already visited
    const flyOnly = flyBiomes.filter(b => !choices.includes(b));
    choices.push(...flyOnly);

    if (unlocked.length === 0 && flyBiomes.length === 0) {
      globalScene.ui.showText(apText("biomeFallback"), null, () => this.setNextBiomeAndEnd(BiomeId.TOWN), null, true);
      return;
    }
    if (choices.length === 1) {
      this.setNextBiomeAndEnd(choices[0]);
      return;
    }
    if (!hasMap) {
      this.setNextBiomeAndEnd(randSeedItem(choices));
      return;
    }
    this.showBiomeChoices(choices, flyOnly);
  }

  /**
   * Lets the player choose the next biome (Map)
   * @param flyOnly - The choices offered only thanks to the Fly Ticket
   */
  private showBiomeChoices(choices: BiomeId[], flyOnly: BiomeId[] = []): void {
    const hints = getBiomeChoiceHints(choices);
    globalScene.ui.setMode(UiMode.OPTION_SELECT, {
      options: choices.map(
        b =>
          ({
            label: formatBiomeChoice(getBiomeName(b), hints.get(b), flyOnly.includes(b)),
            handler: () => {
              globalScene.ui.setMode(UiMode.MESSAGE);
              this.setNextBiomeAndEnd(b);
              return true;
            },
          }) satisfies OptionSelectItem as OptionSelectItem,
      ),
      blockCancelButton: true,
      inputDelay: 1000,
      yOffset: 48,
      // Above the message box, with a scroll bar when there are more choices (Fly Ticket)
      maxOptions: 7,
    } satisfies OptionSelectModeConfig);
  }

  private generateNextBiome(waveIndex: number): BiomeId {
    return waveIndex % 50 === 0 ? BiomeId.END : globalScene.generateRandomBiome(waveIndex);
  }

  private setNextBiomeAndEnd(nextBiome: BiomeId): void {
    const gameMode = globalScene.gameMode;
    const currentWaveIndex = globalScene.currentBattle.waveIndex;
    const nextWaveIndex = currentWaveIndex + 1;

    if (nextWaveIndex % 10 === 1) {
      globalScene.applyModifiers(MoneyInterestModifier, true);
      const healStatus = new BooleanHolder(true);
      applyChallenges(ChallengeType.PARTY_HEAL, healStatus);
      if (healStatus.value) {
        globalScene.phaseManager.unshiftNew("PartyHealPhase", false);
      } else {
        globalScene.phaseManager.unshiftNew(
          "SelectModifierPhase",
          undefined,
          undefined,
          gameMode.isFixedBattle(currentWaveIndex)
            ? gameMode.getFixedBattle(currentWaveIndex)?.customModifierRewardSettings
            : undefined,
        );
      }
    }
    globalScene.phaseManager.unshiftNew("SwitchBiomePhase", nextBiome);
    this.end();
  }
}

/**
 * Archipelago: name of a biome in the biome choice. Green: never visited, red: all its checks are done, usual color:
 * visited, with checks left. In italics: offered only thanks to the Fly Ticket.
 */
function formatBiomeChoice(name: string, hint: BiomeChoiceHint | undefined, flyOnly: boolean): string {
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
