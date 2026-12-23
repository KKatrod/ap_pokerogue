/**
 * "See the Fate" mystery encounter of the Archipelago mode: once per run, Archipelakazam (a Mega Alakazam whose spoons
 * have the colours of the Archipelago logo) offers a hint about the multiworld (option `fate_encounter`, data prepared
 * at generation in the slot data), or to teleport the team: the player chooses the next biome among the unlocked ones.
 * The floor is chosen by `ArchipelagoManager.getFateWave`.
 */
import { globalScene } from "#app/global-scene";
import type { BiomeId } from "#enums/biome-id";
import { MysteryEncounterOptionMode } from "#enums/mystery-encounter-option-mode";
import { MysteryEncounterTier } from "#enums/mystery-encounter-tier";
import { MysteryEncounterType } from "#enums/mystery-encounter-type";
import { UiMode } from "#enums/ui-mode";
import { showEncounterText } from "#mystery-encounters/encounter-dialogue-utils";
import { leaveEncounterWithoutBattle } from "#mystery-encounters/encounter-phase-utils";
import type { MysteryEncounter } from "#mystery-encounters/mystery-encounter";
import { MysteryEncounterBuilder } from "#mystery-encounters/mystery-encounter";
import { MysteryEncounterOptionBuilder } from "#mystery-encounters/mystery-encounter-option";
import { EncounterSceneRequirement } from "#mystery-encounters/mystery-encounter-requirements";
import type { OptionSelectItem } from "#types/ui-types";
import { getBiomeName } from "#utils/common";
import i18next from "i18next";
import { formatBiomeChoice } from "./ap-biome-choice";
import { AP_FATE_SPRITE_KEY } from "./ap-fate-sprite";
import { getBiomeChoiceHints } from "./ap-tracker";
import { archipelago } from "./archipelago";

/** i18n namespace of the encounter (registered at runtime: the texts are not in the `locales` repository) */
const namespace = "mysteryEncounters/archipelagoFate";

const FATE_TEXTS = {
  en: {
    intro: "Archipelakazam floats above the ground, surrounded by spoons in the colours of the Archipelago.",
    speaker: "Archipelakazam",
    introDialogue: "I can see the threads of fate that bind every world together...\nDo you wish to see them?",
    title: "See the Fate",
    description:
      "Archipelakazam, with its multicoloured spoons, offers to lift the veil on the fate of the multiworld, or to teleport you. It will only grant one wish.",
    query: "What do you want?",
    option: {
      1: {
        label: "A pass",
        tooltip: "(+) Where one of your Floor or Biome Passes lies",
      },
      2: {
        label: "An important item",
        tooltip: "(+) Where your world hides an important item, and who it is for",
      },
      3: {
        label: "Find the way",
        tooltip: "(+) A region of another world where an important item awaits you",
      },
      4: {
        label: "Teleport",
        tooltip: "(+) Choose your next biome among all those you unlocked",
        disabledTooltip: "(-) You have not unlocked any other biome",
        prompt: "Where do you wish to go?",
        selected: "{{teleportBiome}}... Very well. Follow your path until the next crossroads: I will take you there.",
      },
    },
    outro: "Archipelakazam vanishes in a multicoloured flash.",
  },
  fr: {
    intro: "Archipelakazam flotte au-dessus du sol, entouré de cuillères aux couleurs de l'Archipel.",
    speaker: "Archipelakazam",
    introDialogue: "Je perçois les fils du destin qui relient tous les mondes...\nVeux-tu les voir ?",
    title: "Voir le destin",
    description:
      "Archipelakazam et ses cuillères multicolores proposent de lever le voile sur le destin du multiworld, ou de vous téléporter. Il n'exaucera qu'un seul vœu.",
    query: "Que veux-tu ?",
    option: {
      1: {
        label: "Un passe",
        tooltip: "(+) Où se trouve l'un de vos passes d'étage ou de biome",
      },
      2: {
        label: "Un objet important",
        tooltip: "(+) Où votre monde cache un objet important, et à qui il est destiné",
      },
      3: {
        label: "Trouver la voie",
        tooltip: "(+) Une région d'un autre monde où un objet important vous attend",
      },
      4: {
        label: "Téléportation",
        tooltip: "(+) Choisir votre prochain biome parmi tous ceux que vous avez débloqués",
        disabledTooltip: "(-) Vous n'avez débloqué aucun autre biome",
        prompt: "Où souhaites-tu aller ?",
        selected: "{{teleportBiome}}... Entendu. Suis ton chemin jusqu'au prochain croisement : je t'y emmènerai.",
      },
    },
    outro: "Archipelakazam disparaît dans un éclair multicolore.",
  },
};

/** Registers the texts of the encounter (French for French, English for the other languages) */
export function registerFateTexts(): void {
  i18next.addResourceBundle("en", namespace, FATE_TEXTS.en, true, true);
  i18next.addResourceBundle("fr", namespace, FATE_TEXTS.fr, true, true);
  const language = i18next.resolvedLanguage ?? i18next.language;
  if (language && !language.startsWith("en") && !language.startsWith("fr")) {
    i18next.addResourceBundle(language, namespace, FATE_TEXTS.en, true, true);
  }
}

/** Shows the hint of the chosen option, then the encounter ends without a battle */
async function showFate(text: string): Promise<void> {
  await showEncounterText(text);
  leaveEncounterWithoutBattle();
}

/** The Teleport needs an unlocked biome other than the current one */
class TeleportRequirement extends EncounterSceneRequirement {
  override meetsRequirement(): boolean {
    return archipelago.getTeleportBiomes(globalScene.arena.biomeId).length > 0;
  }

  override getDialogueToken(): [string, string] {
    return ["teleport", ""];
  }
}

/**
 * "Teleport": the player picks the next biome of the run
 * @returns `false` when the choice is cancelled (back to the choices of the encounter)
 */
async function chooseTeleportBiome(): Promise<boolean> {
  const { ui } = globalScene;
  const encounter = globalScene.currentBattle.mysteryEncounter!;
  const modeToSetOnExit = ui.mode;
  const biomes = archipelago.getTeleportBiomes(globalScene.arena.biomeId);
  const hints = getBiomeChoiceHints(biomes);
  await ui.setMode(UiMode.MESSAGE);
  await showEncounterText(`${namespace}:option.4.prompt`, null, 0, false);
  const { promise, resolve } = Promise.withResolvers<boolean>();
  const options: OptionSelectItem[] = biomes.map((biome: BiomeId) => ({
    label: formatBiomeChoice(getBiomeName(biome), hints.get(biome)),
    handler: () => {
      archipelago.setTeleportBiome(biome);
      encounter.setDialogueToken("teleportBiome", getBiomeName(biome));
      resolve(true);
      return true;
    },
  }));
  options.push({
    label: i18next.t("menu:cancel"),
    handler: () => {
      ui.clearText();
      ui.setMode(modeToSetOnExit);
      resolve(false);
      return true;
    },
  });
  ui.setModeWithoutClear(UiMode.OPTION_SELECT, { options, maxOptions: 7, yOffset: 48 });
  return promise;
}

export const ArchipelagoFateEncounter: MysteryEncounter = MysteryEncounterBuilder.withEncounterType(
  MysteryEncounterType.ARCHIPELAGO_FATE,
)
  .withEncounterTier(MysteryEncounterTier.ROGUE)
  .withIntroSpriteConfigs([
    {
      spriteKey: AP_FATE_SPRITE_KEY,
      fileRoot: "",
      hasShadow: true,
      x: 4,
      y: 4,
    },
  ])
  .withIntroDialogue([
    {
      text: `${namespace}:intro`,
    },
    {
      text: `${namespace}:introDialogue`,
      speaker: `${namespace}:speaker`,
    },
  ])
  .withOnInit(() => {
    registerFateTexts();
    return true;
  })
  .withAutoHideIntroVisuals(false)
  .setLocalizationKey(namespace)
  .withTitle(`${namespace}:title`)
  .withDescription(`${namespace}:description`)
  .withQuery(`${namespace}:query`)
  .withSimpleOption(
    {
      buttonLabel: `${namespace}:option.1.label`,
      buttonTooltip: `${namespace}:option.1.tooltip`,
    },
    () => showFate(archipelago.takeFatePassHint()),
  )
  .withSimpleOption(
    {
      buttonLabel: `${namespace}:option.2.label`,
      buttonTooltip: `${namespace}:option.2.tooltip`,
    },
    () => showFate(archipelago.takeFateLocalHint()),
  )
  .withSimpleOption(
    {
      buttonLabel: `${namespace}:option.3.label`,
      buttonTooltip: `${namespace}:option.3.tooltip`,
    },
    () => showFate(archipelago.takeFateRegionHint()),
  )
  .withOption(
    MysteryEncounterOptionBuilder.newOptionWithMode(MysteryEncounterOptionMode.DISABLED_OR_DEFAULT)
      .withSceneRequirement(new TeleportRequirement())
      .withDialogue({
        buttonLabel: `${namespace}:option.4.label`,
        buttonTooltip: `${namespace}:option.4.tooltip`,
        disabledButtonTooltip: `${namespace}:option.4.disabledTooltip`,
        selected: [{ speaker: `${namespace}:speaker`, text: `${namespace}:option.4.selected` }],
      })
      .withPreOptionPhase(chooseTeleportBiome)
      .withOptionPhase(async () => leaveEncounterWithoutBattle())
      .build(),
  )
  .withOutroDialogue([
    {
      text: `${namespace}:outro`,
    },
  ])
  .build();
