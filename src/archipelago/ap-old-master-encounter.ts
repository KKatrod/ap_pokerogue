/**
 * "The Old Master" mystery encounter of the Archipelago mode: an old lady offers to reveal the potential of a Pokémon,
 * at the cost of a hard training.
 * - Improvise: any TM move the Pokémon can learn, but it falls asleep and the new move has no PP left
 * - Adapt (with the Tera Orb): any Tera Type but Stellar, then Tera Blast, for 20% of its current HP and a bad poison
 * - Surpass (with the Mega Bracelet or the Dynamax Band): a Mega Stone or the Max Mushrooms, but it falls to 10% of its
 *   HP, paralyzed
 * - Decline: a shop with a Memory Mushroom, a Rarer Candy, and vitamins
 */
import { globalScene } from "#app/global-scene";
import { speciesDataRegistry } from "#app/global-species-data-registry";
import { allMoves, modifierTypes } from "#data/data-lists";
import { SpeciesFormChangeItemTrigger } from "#data/form-change-triggers";
import { type SpeciesFormChange, SpeciesFormChangeCondition } from "#data/pokemon-forms";
import { FormChangeItem } from "#enums/form-change-item";
import { LearnMoveType } from "#enums/learn-move-type";
import { MoveCategory } from "#enums/move-category";
import { MoveId } from "#enums/move-id";
import { MysteryEncounterOptionMode } from "#enums/mystery-encounter-option-mode";
import { MysteryEncounterTier } from "#enums/mystery-encounter-tier";
import { MysteryEncounterType } from "#enums/mystery-encounter-type";
import { PokemonType } from "#enums/pokemon-type";
import { SpeciesFormKey } from "#enums/species-form-key";
import { SpeciesId } from "#enums/species-id";
import { PERMANENT_STATS } from "#enums/stat";
import { StatusEffect } from "#enums/status-effect";
import type { PlayerPokemon, Pokemon } from "#field/pokemon";
import {
  GigantamaxAccessModifier,
  MegaEvolutionAccessModifier,
  PokemonFormChangeItemModifier,
  TerastallizeAccessModifier,
} from "#modifiers/modifier";
import type { PokemonModifierType } from "#modifiers/modifier-type";
import { showEncounterText } from "#mystery-encounters/encounter-dialogue-utils";
import {
  generateModifierType,
  generateModifierTypeOption,
  leaveEncounterWithoutBattle,
  selectPokemonForOption,
  setEncounterRewards,
} from "#mystery-encounters/encounter-phase-utils";
import {
  applyDamageToPokemon,
  isPokemonValidForEncounterOptionSelection,
} from "#mystery-encounters/encounter-pokemon-utils";
import type { MysteryEncounter } from "#mystery-encounters/mystery-encounter";
import { MysteryEncounterBuilder } from "#mystery-encounters/mystery-encounter";
import { MysteryEncounterOptionBuilder } from "#mystery-encounters/mystery-encounter-option";
import { EncounterSceneRequirement } from "#mystery-encounters/mystery-encounter-requirements";
import type { OptionSelectItem } from "#types/ui-types";
import { randSeedShuffle } from "#utils/common";
import { getEnumValues } from "#utils/enums";
import { toCamelCase } from "#utils/strings";
import i18next from "i18next";
import { getRewardCount } from "./ap-katrod-encounter";
import { AP_OLD_MASTER_SPRITE_KEY } from "./ap-old-master-sprite";
import { ensureOldMasterSpriteTexture } from "./archipelago";

/** i18n namespace of the encounter (registered at runtime: the texts are not in the `locales` repository) */
const namespace = "mysteryEncounters/archipelagoOldMaster";

/** First and last floors of the encounter (Classic floors: half of them in a Blitz run) */
const OLD_MASTER_WAVES: [number, number] = [30, 180];

/** Part of the current HP lost with "Adapt" */
const ADAPT_HP_LOSS = 0.2;
/** Part of the max HP left with "Surpass" */
const SURPASS_HP_LEFT = 0.1;

/** Form change items under this value are the rare ones (see `FormChangeItemModifierTypeGenerator`) */
const RARE_FORM_CHANGE_ITEM_LIMIT = 150;

/** Pokémon whose Tera Type never changes (same list as the Tera Shards) */
const FIXED_TERA_SPECIES: readonly (SpeciesId | undefined)[] = [
  SpeciesId.TERAPAGOS,
  SpeciesId.OGERPON,
  SpeciesId.SHEDINJA,
];

const OLD_MASTER_TEXTS = {
  en: {
    intro: "An old lady is sitting in the middle of the path, fanning herself. She has been watching you for a while.",
    speaker: "Old Lady",
    introDialogue1: "Ho ho! Your Pokémon have fire in their eyes... but they have no idea of what sleeps within them.",
    introDialogue2:
      "I trained champions long before you were born. I can reveal their potential, but I warn you: my training is harsh!",
    title: "The Old Master",
    description:
      "The old lady offers to reveal the potential of one of your Pokémon. Her training is effective, but no Pokémon comes out of it unscathed.",
    query: "Which lesson do you choose?",
    invalidPokemon: "This Pokémon is in no condition to train.",
    noMove: "This Pokémon has no TM move left to learn.",
    fixedTera: "The Tera Type of this Pokémon cannot change.",
    noForm: "This Pokémon cannot surpass itself any further.",
    category: { physical: "Physical", special: "Special", status: "Status" },
    form: { mega: "Mega Evolution: {{form}}", dynamax: "Dynamax: {{form}}" },
    option: {
      1: {
        label: "Improvise",
        tooltip: "(+) A Pokémon learns any TM move it can\n(-) It falls asleep, and the move has 0 PP",
        disabledTooltip: "(-) None of your Pokémon can learn a TM move",
        prompt: "Which move will it improvise?",
        selected: "No plan, no rest! Let your instinct speak, {{selectedPokemon}}! Again! And again!",
        toll: "{{selectedPokemon}} gave everything it had... It collapses from exhaustion and falls asleep!",
        refused: "The old lady shrugs: {{selectedPokemon}} did not learn anything, and keeps its strength.",
      },
      2: {
        label: "Adapt",
        tooltip: "(+) Change a Pokémon's Tera Type, then Tera Blast\n(-) It loses 20% of its HP, badly poisoned",
        disabledTooltip: "(-) Requires the Tera Orb",
        prompt: "Which type will it become one with?",
        selected: "Forget what you are, {{selectedPokemon}}. Become what the fight asks you to be!",
        changed: "The Tera Type of {{selectedPokemon}} is now {{teraType}}!",
        toll: "The body of {{selectedPokemon}} struggles with this sudden change... It is hurt and badly poisoned!",
      },
      3: {
        label: "Surpass",
        tooltip: "(+) A Pokémon Mega Evolves or Dynamaxes\n(-) It falls to 10% of its HP, paralyzed",
        disabledTooltip: "(-) Requires the Mega Bracelet or the Dynamax Band, and a compatible Pokémon",
        prompt: "Which power will it awaken?",
        selected: "Your limits only exist in your head, {{selectedPokemon}}. Break them!",
        toll: "The backlash is terrible: {{selectedPokemon}} can barely stand, and its body is paralyzed!",
      },
      4: {
        label: "Move on",
        tooltip: "(+) A few useful trinkets",
        selected:
          "In a hurry, are you? Youth, these days... Wait, take one of these useful trinkets before you leave, at least!",
      },
    },
    outro: "The old lady goes back to fanning herself, a smile on her lips.",
  },
  fr: {
    intro:
      "Une vieille dame est assise au beau milieu du chemin, un éventail à la main. Elle vous observe depuis un moment.",
    speaker: "Vieille dame",
    introDialogue1: "Ho ho ! Tes Pokémon ont le feu dans le regard... mais ils ignorent tout de ce qui dort en eux.",
    introDialogue2:
      "J'ai formé des champions bien avant ta naissance. Je peux révéler leur potentiel, mais je te préviens : mon entraînement est rude !",
    title: "Le Vieux Maître",
    description:
      "La vieille dame propose de révéler le potentiel d'un de vos Pokémon. Son entraînement est efficace, mais aucun Pokémon n'en sort indemne.",
    query: "Quelle leçon choisissez-vous ?",
    invalidPokemon: "Ce Pokémon n'est pas en état de s'entraîner.",
    noMove: "Ce Pokémon n'a plus de capacité de CT à apprendre.",
    fixedTera: "Le type Téracristal de ce Pokémon ne peut pas changer.",
    noForm: "Ce Pokémon ne peut pas se dépasser davantage.",
    category: { physical: "Physique", special: "Spéciale", status: "Statut" },
    form: { mega: "Méga-Évolution : {{form}}", dynamax: "Dynamax : {{form}}" },
    option: {
      1: {
        label: "Improviser",
        tooltip: "(+) Un Pokémon apprend une capacité de CT au choix\n(-) Il s'endort, et la capacité a 0 PP",
        disabledTooltip: "(-) Aucun de vos Pokémon ne peut apprendre de CT",
        prompt: "Quelle capacité va-t-il improviser ?",
        selected: "Pas de plan, pas de repos ! Laisse parler ton instinct, {{selectedPokemon}} ! Encore ! Encore !",
        toll: "{{selectedPokemon}} a tout donné... Il tombe de fatigue et s'endort !",
        refused: "La vieille dame hausse les épaules : {{selectedPokemon}} n'a rien appris, et garde ses forces.",
      },
      2: {
        label: "S'adapter",
        tooltip: "(+) Changer le type Téracristal, puis Téra Explosion\n(-) Perd 20 % de ses PV, gravement empoisonné",
        disabledTooltip: "(-) Nécessite l'Orbe Téracristal",
        prompt: "Avec quel type ne fera-t-il plus qu'un ?",
        selected: "Oublie ce que tu es, {{selectedPokemon}}. Deviens ce que le combat exige de toi !",
        changed: "Le type Téracristal de {{selectedPokemon}} est désormais {{teraType}} !",
        toll: "Le corps de {{selectedPokemon}} encaisse mal ce changement brutal... Le voilà blessé et gravement empoisonné !",
      },
      3: {
        label: "Se dépasser",
        tooltip: "(+) Un Pokémon méga-évolue ou se dynamaxe\n(-) Il tombe à 10 % de ses PV, paralysé",
        disabledTooltip: "(-) Nécessite le Méga-Bracelet ou le Poignet Dynamax, et un Pokémon compatible",
        prompt: "Quelle puissance va-t-il éveiller ?",
        selected: "Tes limites n'existent que dans ta tête, {{selectedPokemon}}. Brise-les !",
        toll: "Le contrecoup est terrible : {{selectedPokemon}} tient à peine debout, le corps paralysé !",
      },
      4: {
        label: "Passer son chemin",
        tooltip: "(+) Quelques babioles utiles",
        selected:
          "On est pressé ? Ah, la jeunesse... Attends, prends au moins une de ces quelques babioles utiles avant de filer !",
      },
    },
    outro: "La vieille dame reprend son éventail, un sourire aux lèvres.",
  },
};

/** Registers the texts of the encounter (French for French, English for the other languages) */
function registerOldMasterTexts(): void {
  i18next.addResourceBundle("en", namespace, OLD_MASTER_TEXTS.en, true, true);
  i18next.addResourceBundle("fr", namespace, OLD_MASTER_TEXTS.fr, true, true);
  const language = i18next.resolvedLanguage ?? i18next.language;
  if (language && !language.startsWith("en") && !language.startsWith("fr")) {
    i18next.addResourceBundle(language, namespace, OLD_MASTER_TEXTS.en, true, true);
  }
}

const text = (key: string, params?: Record<string, string>) => i18next.t(`${namespace}:${key}`, params);

const typeName = (type: PokemonType) => i18next.t(`pokemonInfo:type.${toCamelCase(PokemonType[type])}`);

/* ----------------------------------------------------------- What a Pokémon can do */

/** The TM moves a Pokémon can still learn, in alphabetical order */
export function getImproviseMoves(pokemon: PlayerPokemon): MoveId[] {
  return pokemon
    .getCompatibleTms(true)
    .filter(id => !allMoves[id].isUnimplemented)
    .sort((a, b) => allMoves[a].name.localeCompare(allMoves[b].name));
}

function canChangeTeraType(pokemon: Pokemon): boolean {
  return ![pokemon.species.speciesId, pokemon.fusionSpecies?.speciesId].some(s => FIXED_TERA_SPECIES.includes(s));
}

/** The Tera Types offered: all of them, except Stellar and the current one */
export function getAdaptTypes(pokemon: Pokemon): PokemonType[] {
  return getEnumValues(PokemonType).filter(
    type => type !== PokemonType.UNKNOWN && type !== PokemonType.STELLAR && type !== pokemon.teraType,
  );
}

const isDynamaxForm = (formKey: string) =>
  formKey.includes(SpeciesFormKey.GIGANTAMAX) || formKey.includes(SpeciesFormKey.ETERNAMAX);
const isMegaForm = (formKey: string) =>
  formKey.includes(SpeciesFormKey.MEGA) || formKey.includes(SpeciesFormKey.PRIMAL);

/**
 * The Mega Evolutions (Primal Reversions included) and Dynamax forms a Pokémon can reach with an item it does not hold
 * yet, among those unlocked by the Mega Bracelet and the Dynamax Band
 */
export function getSurpassForms(pokemon: PlayerPokemon): { item: FormChangeItem; formKey: string }[] {
  const speciesId = pokemon.species.speciesId;
  if (!speciesDataRegistry.hasFormChanges(speciesId)) {
    return [];
  }
  const hasBracelet = globalScene.getModifiers(MegaEvolutionAccessModifier).length > 0;
  const hasBand = globalScene.getModifiers(GigantamaxAccessModifier).length > 0;
  const heldItems = globalScene
    .findModifiers(m => m instanceof PokemonFormChangeItemModifier && m.pokemonId === pokemon.id)
    .map(m => (m as PokemonFormChangeItemModifier).formChangeItem);
  const meetsConditions = (fc: SpeciesFormChange) =>
    fc.conditions.length === 0
    || fc.conditions.some(cond => cond instanceof SpeciesFormChangeCondition && cond.predicate(pokemon));
  return speciesDataRegistry
    .getFormChanges(speciesId)
    .filter(
      fc =>
        ((hasBracelet && isMegaForm(fc.formKey)) || (hasBand && isDynamaxForm(fc.formKey)))
        && fc.preFormKey === pokemon.getFormKey()
        && meetsConditions(fc),
    )
    .flatMap(fc => {
      const trigger = fc.findTrigger(SpeciesFormChangeItemTrigger) as SpeciesFormChangeItemTrigger | undefined;
      return trigger?.active && !heldItems.includes(trigger.item) ? [{ item: trigger.item, formKey: fc.formKey }] : [];
    });
}

/* ---------------------------------------------------------------------- Choices */

/** A choice is only available when at least one Pokémon of the team can be trained that way */
class TrainingRequirement extends EncounterSceneRequirement {
  private readonly canTrain: (pokemon: PlayerPokemon) => boolean;

  constructor(canTrain: (pokemon: PlayerPokemon) => boolean) {
    super();
    this.canTrain = canTrain;
  }

  override meetsRequirement(): boolean {
    return globalScene.getPlayerParty().some(p => p.isAllowedInBattle() && this.canTrain(p));
  }

  override getDialogueToken(): [string, string] {
    return ["training", ""];
  }
}

const canImprovise = (pokemon: PlayerPokemon) => getImproviseMoves(pokemon).length > 0;
const canAdapt = (pokemon: PlayerPokemon) =>
  globalScene.getModifiers(TerastallizeAccessModifier).length > 0 && canChangeTeraType(pokemon);
const canSurpass = (pokemon: PlayerPokemon) => getSurpassForms(pokemon).length > 0;

/** Filter of the party screen: the Pokémon able to fight that can be trained that way */
function trainingFilter(canTrain: (pokemon: PlayerPokemon) => boolean, refusal: string) {
  return (pokemon: Pokemon): string | null =>
    isPokemonValidForEncounterOptionSelection(pokemon, `${namespace}:invalidPokemon`)
    ?? (canTrain(pokemon as PlayerPokemon) ? null : text(refusal));
}

/** What was chosen before the training: the Pokémon, and the move, the Tera Type or the item */
interface TrainingChoice {
  pokemon: PlayerPokemon;
  value: number;
}

const getChoice = (): TrainingChoice => globalScene.currentBattle.mysteryEncounter!.misc;

/** One line of the second choice, described in the message box while the cursor is on it */
function trainingItem(pokemon: PlayerPokemon, value: number, label: string, description?: string): OptionSelectItem {
  return {
    label,
    handler: () => {
      globalScene.currentBattle.mysteryEncounter!.misc = { pokemon, value } satisfies TrainingChoice;
      return true;
    },
    onHover: () => {
      if (description) {
        showEncounterText(description, 0, 0, false);
      }
    },
  };
}

/** Type, category, power, accuracy and PP of a move */
function describeMove(moveId: MoveId): string {
  const move = allMoves[moveId];
  const value = (n: number) => (n > 0 ? n.toString() : "—");
  return [
    `${typeName(move.type)} · ${text(`category.${MoveCategory[move.category].toLowerCase()}`)}`,
    [
      `${i18next.t("fightUiHandler:power")} ${value(move.power)}`,
      `${i18next.t("fightUiHandler:accuracy")} ${value(move.accuracy)}`,
      `${i18next.t("fightUiHandler:pp")} ${move.pp}`,
    ].join(" · "),
  ].join("\n");
}

const chooseImprovise = () =>
  selectPokemonForOption(
    pokemon => getImproviseMoves(pokemon).map(id => trainingItem(pokemon, id, allMoves[id].name, describeMove(id))),
    undefined,
    trainingFilter(canImprovise, "noMove"),
  );

const chooseAdapt = () =>
  selectPokemonForOption(
    pokemon => getAdaptTypes(pokemon).map(type => trainingItem(pokemon, type, typeName(type))),
    undefined,
    trainingFilter(canAdapt, "fixedTera"),
  );

const chooseSurpass = () =>
  selectPokemonForOption(
    pokemon =>
      getSurpassForms(pokemon).map(({ item, formKey }) => {
        const formIndex = pokemon.species.forms.findIndex(f => f.formKey === formKey);
        const form = pokemon.species.getName(formIndex);
        return trainingItem(
          pokemon,
          item,
          i18next.t(`modifierType:FormChangeItem.${FormChangeItem[item]}`),
          text(isDynamaxForm(formKey) ? "form.dynamax" : "form.mega", { form }),
        );
      }),
    undefined,
    trainingFilter(canSurpass, "noForm"),
  );

/* --------------------------------------------------------------------- Trainings */

function learnMove(pokemon: PlayerPokemon, moveId: MoveId): void {
  const index = globalScene.getPlayerParty().indexOf(pokemon);
  globalScene.phaseManager.unshiftNew("LearnMovePhase", index, moveId, LearnMoveType.TM);
}

/** The move is learned first (the player may still give up), its cost comes in {@linkcode payImprovise} */
async function improvise(): Promise<void> {
  const { pokemon, value } = getChoice();
  learnMove(pokemon, value);
  leaveEncounterWithoutBattle();
}

async function payImprovise(): Promise<void> {
  const { pokemon, value } = getChoice();
  const move = pokemon.moveset.find(m => m.moveId === value);
  if (!move) {
    await showEncounterText(`${namespace}:option.1.refused`);
    return;
  }
  move.ppUsed = move.getMovePp();
  pokemon.doSetStatus(StatusEffect.SLEEP);
  await pokemon.updateInfo(true);
  await showEncounterText(`${namespace}:option.1.toll`);
}

async function adapt(): Promise<void> {
  const { pokemon, value } = getChoice();
  pokemon.teraType = value as PokemonType;
  globalScene.currentBattle.mysteryEncounter!.setDialogueToken("teraType", typeName(pokemon.teraType));
  await showEncounterText(`${namespace}:option.2.changed`);
  learnMove(pokemon, MoveId.TERA_BLAST);
  leaveEncounterWithoutBattle();
}

async function payAdapt(): Promise<void> {
  const { pokemon } = getChoice();
  pokemon.doSetStatus(StatusEffect.TOXIC);
  applyDamageToPokemon(pokemon, Math.max(1, Math.floor(pokemon.hp * ADAPT_HP_LOSS)));
  await showEncounterText(`${namespace}:option.2.toll`);
}

/** The item is given like any other one: the Pokémon changes form at once, and keeps it */
async function surpass(): Promise<void> {
  const { pokemon, value } = getChoice();
  const generator =
    value < RARE_FORM_CHANGE_ITEM_LIMIT ? modifierTypes.RARE_FORM_CHANGE_ITEM : modifierTypes.FORM_CHANGE_ITEM;
  const type = generateModifierType(generator, [value]) as PokemonModifierType;
  globalScene.addModifier(type.newModifier(pokemon), false, true);
  leaveEncounterWithoutBattle();
}

async function paySurpass(): Promise<void> {
  const { pokemon } = getChoice();
  pokemon.doSetStatus(StatusEffect.PARALYSIS);
  // Never a heal for a Pokémon already weaker than that
  const damage = pokemon.hp - Math.max(1, Math.floor(pokemon.getMaxHp() * SURPASS_HP_LEFT));
  if (damage > 0) {
    applyDamageToPokemon(pokemon, damage);
  } else {
    await pokemon.updateInfo(true);
  }
  await showEncounterText(`${namespace}:option.3.toll`);
}

/** A Memory Mushroom, a Rarer Candy, and different vitamins for the other rewards */
async function offerTrinkets(): Promise<void> {
  const vitamins = randSeedShuffle([...PERMANENT_STATS]).slice(0, Math.max(0, getRewardCount() - 2));
  setEncounterRewards({
    guaranteedModifierTypeOptions: [
      generateModifierTypeOption(modifierTypes.MEMORY_MUSHROOM)!,
      generateModifierTypeOption(modifierTypes.RARER_CANDY)!,
      ...vitamins.map(stat => generateModifierTypeOption(modifierTypes.BASE_STAT_BOOSTER, [stat])!),
    ],
    fillRemaining: false,
    // The same trinkets would come back
    rerollMultiplier: -1,
  });
  leaveEncounterWithoutBattle();
}

/* ---------------------------------------------------------------- The encounter */

class OldMasterRequirement extends EncounterSceneRequirement {
  override meetsRequirement(): boolean {
    return globalScene.gameMode.isArchipelago;
  }

  override getDialogueToken(): [string, string] {
    return ["oldMaster", ""];
  }
}

/** One of the three trainings: the choice of the Pokémon and its lesson, the training, then its cost */
function trainingOption(
  n: number,
  canTrain: (pokemon: PlayerPokemon) => boolean,
  choose: () => Promise<boolean>,
  train: () => Promise<void>,
  pay: () => Promise<void>,
) {
  return MysteryEncounterOptionBuilder.newOptionWithMode(MysteryEncounterOptionMode.DISABLED_OR_DEFAULT)
    .withSceneRequirement(new TrainingRequirement(canTrain))
    .withDialogue({
      buttonLabel: `${namespace}:option.${n}.label`,
      buttonTooltip: `${namespace}:option.${n}.tooltip`,
      disabledButtonTooltip: `${namespace}:option.${n}.disabledTooltip`,
      secondOptionPrompt: `${namespace}:option.${n}.prompt`,
      selected: [{ speaker: `${namespace}:speaker`, text: `${namespace}:option.${n}.selected` }],
    })
    .withPreOptionPhase(choose)
    .withOptionPhase(train)
    .withPostOptionPhase(pay)
    .build();
}

export const ArchipelagoOldMasterEncounter: MysteryEncounter = MysteryEncounterBuilder.withEncounterType(
  MysteryEncounterType.ARCHIPELAGO_OLD_MASTER,
)
  .withEncounterTier(MysteryEncounterTier.COMMON)
  .withSceneRequirement(new OldMasterRequirement())
  .withSceneWaveRangeRequirement(...OLD_MASTER_WAVES)
  .withIntroSpriteConfigs([
    {
      spriteKey: AP_OLD_MASTER_SPRITE_KEY,
      fileRoot: "",
      hasShadow: true,
    },
  ])
  .withIntroDialogue([
    { text: `${namespace}:intro` },
    { text: `${namespace}:introDialogue1`, speaker: `${namespace}:speaker` },
    { text: `${namespace}:introDialogue2`, speaker: `${namespace}:speaker` },
  ])
  .withOnInit(() => {
    registerOldMasterTexts();
    ensureOldMasterSpriteTexture();
    return true;
  })
  .withAutoHideIntroVisuals(false)
  .setLocalizationKey(namespace)
  .withTitle(`${namespace}:title`)
  .withDescription(`${namespace}:description`)
  .withQuery(`${namespace}:query`)
  .withOption(trainingOption(1, canImprovise, chooseImprovise, improvise, payImprovise))
  .withOption(trainingOption(2, canAdapt, chooseAdapt, adapt, payAdapt))
  .withOption(trainingOption(3, canSurpass, chooseSurpass, surpass, paySurpass))
  .withSimpleOption(
    {
      buttonLabel: `${namespace}:option.4.label`,
      buttonTooltip: `${namespace}:option.4.tooltip`,
      selected: [{ speaker: `${namespace}:speaker`, text: `${namespace}:option.4.selected` }],
    },
    offerTrinkets,
  )
  .withOutroDialogue([{ text: `${namespace}:outro` }])
  .build();
